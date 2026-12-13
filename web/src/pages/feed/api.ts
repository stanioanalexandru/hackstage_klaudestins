import { supabase } from '../../lib/supabase'
import { thompsonOrder, type ArmStats } from './bandit'
import { MOCK_FEED } from './mock'
import type { FeedItem, ItemType, VoteResult } from './types'

// Stratul de date al feed-ului: `clips` și `ads` din Supabase, vot prin `cast_vote`, vizionări în `feed_views`.
// Dacă baza e goală sau nu răspunde, feed-ul arată datele de test (marcate „date de test”).

const DEVICE_KEY = 'pulse.device_id'
const CODE_KEY = 'pulse.festival_code'
const VOTES_KEY = 'pulse.votes'

export function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, id)
  }
  return id
}

// Codurile au 8 caractere din alfabetul din schema M2: fără 0, O, 1, I, L.
const CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/
export function looksLikeCode(code: string): boolean {
  return CODE_RE.test(code.trim().toUpperCase())
}

export function getSavedCode(): string | null {
  return localStorage.getItem(CODE_KEY)
}

export function saveCode(code: string | null): void {
  if (code) localStorage.setItem(CODE_KEY, code.trim().toUpperCase())
  else localStorage.removeItem(CODE_KEY)
}

const isMock = (id: string) => id.includes('-test')

interface ClipRow {
  id: string
  proxy_url: string | null
  thumb_url: string | null
  handle: string | null
  zone: FeedItem['zone']
  e_score: number | null
  pinned: boolean
  is_test: boolean
  created_at: string
}

export async function getFeed(): Promise<FeedItem[]> {
  // Feed-ul public are doar filmări. Reclamele sunt numai pentru echipă (/admin/ads), nu intră în feed.
  // RLS lasă publicul să vadă doar clipurile aprobate, neascunse și `ready`.
  const clips = await supabase
    .from('clips')
    .select('id, proxy_url, thumb_url, handle, zone, e_score, pinned, is_test, created_at')
    .eq('approved', true)
    .eq('hidden', false)
    .eq('status', 'ready')
    .not('proxy_url', 'is', null)
    .order('created_at', { ascending: false })
    .limit(100)

  const mock = MOCK_FEED.filter((i) => i.item_type === 'clip') // fără reclame, ca feed-ul real
  if (clips.error) return mock
  const items = ((clips.data ?? []) as ClipRow[]).map((c) => ({
    id: c.id, item_type: 'clip' as const, video_url: c.proxy_url!, thumb_url: c.thumb_url,
    handle: c.handle, zone: c.zone, e_score: c.e_score, variant: null, hook_emotion: null,
    pinned: c.pinned, is_test: c.is_test, created_at: c.created_at,
  }))
  if (items.length === 0) return mock

  // Fixatele primele, apoi cele mai noi.
  const newest = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at)
  return [...items.filter((i) => i.pinned).sort(newest), ...items.filter((i) => !i.pinned).sort(newest)]
}

const NO_STATS: ArmStats = { views: 0, hooked_views: 0, votes_festival: 0, votes_home: 0 }
const num = (x: unknown) => Number(x) || 0

/** A8: variantele aceluiași job sunt puse în ordinea dată de o tragere Thompson. Cea care iese prima ajunge
 *  în primul loc de reclamă, unde o văd cei mai mulți; celelalte vin mai jos în feed, deci primesc și ele afișări.
 *  Job-urile cele mai noi primele; din fiecare job, întâi câștigătoarele tragerii, apoi locurile 2, apoi 3. */
export function orderAds<T extends { id: string }>(
  adsNewestFirst: T[],
  jobOf: (id: string) => string,
  statsOf: (id: string) => Partial<ArmStats> | undefined,
): T[] {
  const jobs = new Map<string, T[]>()
  for (const ad of adsNewestFirst) {
    const j = jobOf(ad.id)
    jobs.set(j, [...(jobs.get(j) ?? []), ad])
  }
  const ranked = [...jobs.values()].map((group) => {
    const arms = group.map((ad) => {
      const s = statsOf(ad.id) ?? NO_STATS
      return { views: num(s.views), hooked_views: num(s.hooked_views), votes_festival: num(s.votes_festival), votes_home: num(s.votes_home) }
    })
    return thompsonOrder(arms).map((i) => group[i])
  })
  const out: T[] = []
  for (let rank = 0; ranked.some((g) => g.length > rank); rank++) {
    for (const g of ranked) if (g[rank]) out.push(g[rank])
  }
  return out
}

function readVotes(): Record<string, true> {
  try {
    return JSON.parse(localStorage.getItem(VOTES_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function rememberVote(key: string) {
  const votes = readVotes()
  votes[key] = true
  localStorage.setItem(VOTES_KEY, JSON.stringify(votes))
}

export function hasVoted(itemId: string, itemType: ItemType): boolean {
  return Boolean(readVotes()[`${itemType}:${itemId}`])
}

// Un vot pe dispozitiv pentru fiecare video. Cu cod valid = vot de festival; fără cod = vot de acasă.
// Serverul decide dacă votul e de festival (verifică codul în `codes`).
export async function castVote(itemId: string, itemType: ItemType, code: string | null): Promise<VoteResult> {
  const key = `${itemType}:${itemId}`
  if (readVotes()[key]) return { ok: false, is_festival: false, error: 'already_voted' }
  if (code && !looksLikeCode(code)) return { ok: false, is_festival: false, error: 'invalid_code' }

  if (isMock(itemId)) {
    rememberVote(key)
    return { ok: true, is_festival: Boolean(code) }
  }

  const { data, error } = await supabase.rpc('cast_vote', {
    item_id: itemId,
    item_type: itemType,
    device_id: getDeviceId(),
    code: code ?? null,
  })
  if (error) return { ok: false, is_festival: false, error: 'network' }
  rememberVote(key)
  if (data === false) return { ok: false, is_festival: false, error: 'already_voted' }
  return { ok: true, is_festival: Boolean(code) }
}

// O vizionare: cât a stat clipul pe ecran. hooked = cel puțin 3 s (formula R din clasament).
export function logView(itemId: string, itemType: ItemType, watchMs: number): void {
  if (isMock(itemId) || watchMs < 300) return
  void supabase
    .from('feed_views')
    .insert({
      item_id: itemId,
      item_type: itemType,
      device_id: getDeviceId(),
      watch_ms: Math.round(watchMs),
      hooked: watchMs >= 3000,
    })
    .then(() => {})
}
