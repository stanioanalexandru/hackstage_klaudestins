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

interface AdRow {
  id: string
  job_id: string | null
  file_url: string | null
  thumb_url: string | null
  variant: FeedItem['variant']
  hook_emotion: FeedItem['hook_emotion']
  is_test: boolean | null
  created_at: string
}

export async function getFeed(): Promise<FeedItem[]> {
  // RLS lasă publicul să vadă doar clipurile aprobate, neascunse și `ready`.
  // Reclamele din loturile /admin/ads intră în feed doar aprobate de echipă (ads.approved). Fără migrarea
  // 20261212_1735 coloana nu există: atunci ca înainte.
  const reclame = (cuAprobare: boolean) => {
    let q = supabase
      .from('ads')
      .select('id, job_id, file_url, thumb_url, variant, hook_emotion, is_test, created_at')
      .not('file_url', 'is', null)
    if (cuAprobare) q = q.eq('approved', true)
    return q.order('created_at', { ascending: false }).limit(30)
  }
  const reclameAprobate = async () => {
    const r = await reclame(true)
    return r.error && r.error.message.includes('approved') ? reclame(false) : r
  }
  const [clips, ads, stats] = await Promise.all([
    supabase
      .from('clips')
      .select('id, proxy_url, thumb_url, handle, zone, e_score, pinned, is_test, created_at')
      .eq('approved', true)
      .eq('hidden', false)
      .eq('status', 'ready')
      .not('proxy_url', 'is', null)
      .order('created_at', { ascending: false })
      .limit(100),
    reclameAprobate(),
    // Afișările și voturile fiecărei reclame, pentru Thompson sampling. Dacă nu vin, ordinea rămâne la întâmplare.
    supabase.from('ad_scores').select('id, views, hooked_views, votes_festival, votes_home'),
  ])

  if (clips.error && ads.error) return MOCK_FEED

  const items: (FeedItem & { created_at: string })[] = [
    ...((clips.data ?? []) as ClipRow[]).map((c) => ({
      id: c.id, item_type: 'clip' as const, video_url: c.proxy_url!, thumb_url: c.thumb_url,
      handle: c.handle, zone: c.zone, e_score: c.e_score, variant: null, hook_emotion: null,
      pinned: c.pinned, is_test: c.is_test, created_at: c.created_at,
    })),
    ...((ads.data ?? []) as AdRow[]).map((a) => ({
      id: a.id, item_type: 'ad' as const, video_url: a.file_url!, thumb_url: a.thumb_url,
      handle: null, zone: null, e_score: null, variant: a.variant, hook_emotion: a.hook_emotion,
      pinned: false, is_test: Boolean(a.is_test), created_at: a.created_at,
    })),
  ]

  if (items.length === 0) return MOCK_FEED

  // Fixatele primele; apoi clipurile cele mai noi, cu o reclamă după fiecare 2 clipuri.
  const newest = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at)
  const pinned = items.filter((i) => i.pinned).sort(newest)
  const clipList = items.filter((i) => !i.pinned && i.item_type === 'clip').sort(newest)
  const jobOf = new Map(((ads.data ?? []) as AdRow[]).map((a) => [a.id, a.job_id ?? a.id]))
  const statsOf = new Map(((stats.data ?? []) as ({ id: string } & ArmStats)[]).map((r) => [r.id, r]))
  const adList = orderAds(
    items.filter((i) => !i.pinned && i.item_type === 'ad').sort(newest),
    (id) => jobOf.get(id) ?? id,
    (id) => statsOf.get(id),
  )
  const mixed: FeedItem[] = [...pinned]
  while (clipList.length || adList.length) {
    mixed.push(...clipList.splice(0, 2))
    const ad = adList.shift()
    if (ad) mixed.push(ad)
  }
  return mixed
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
