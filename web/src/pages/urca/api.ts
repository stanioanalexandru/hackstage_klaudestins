import { supabase } from '../../lib/supabase'
import { getCampaigns, getClipRanking } from '../clasament/api'
import type { Zone } from '../feed/types'

// Upload real: bucket `uploads` + register_clip (schema M2). Pune LIVE = false ca să testezi fără bază.

const LIVE = true

export const MAX_BYTES = 50 * 1024 * 1024
export const MAX_SECONDS = 30

export const ZONES: { value: Zone; label: string }[] = [
  { value: 'main_stage', label: 'Main stage' },
  { value: 'cafenea', label: 'Cafenea' },
  { value: 'distractie', label: 'Distracție' },
  { value: 'plaja', label: 'Plajă' },
  { value: 'camping', label: 'Camping' },
]

export interface UploadInput {
  code: string
  zone: Zone
  handle: string
  consent: boolean
  file: File
}

export type UploadError = 'invalid_code' | 'no_consent' | 'upload_failed' | 'register_failed'

export interface UploadResult {
  ok: boolean
  clipId?: string
  error?: UploadError
}

// Durata din metadate. null dacă browserul nu poate citi fișierul (de ex. HEVC pe desktop);
// atunci lăsăm analiza să verifice.
export function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'
    let settled = false
    const done = (d: number | null) => {
      if (settled) return
      settled = true
      URL.revokeObjectURL(url)
      resolve(d)
    }
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null)
    v.onerror = () => done(null)
    setTimeout(() => done(null), 5000)
    v.src = url
  })
}

export function normalizeHandle(h: string): string {
  const clean = h.trim().replace(/^@+/, '').replace(/\s+/g, '')
  return clean ? `@${clean}` : ''
}

function extOf(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase()
  if (fromName && fromName.length <= 4) return fromName
  return file.type.split('/')[1] || 'mp4'
}

export async function uploadClip(input: UploadInput): Promise<UploadResult> {
  if (!input.consent) return { ok: false, error: 'no_consent' }
  const code = input.code.trim().toUpperCase()

  if (!LIVE) {
    await new Promise((r) => setTimeout(r, 1200))
    return { ok: true, clipId: `test-${crypto.randomUUID()}` }
  }

  // 1. Originalul în bucket-ul privat `uploads`.
  const rawPath = `${crypto.randomUUID()}.${extOf(input.file)}`
  const up = await supabase.storage
    .from('uploads')
    .upload(rawPath, input.file, { contentType: input.file.type || 'video/mp4', upsert: false })
  if (up.error) return { ok: false, error: 'upload_failed' }

  // 2. register_clip verifică codul și creează rândul în `clips` cu status `uploaded`.
  const { data, error } = await supabase.rpc('register_clip', {
    code,
    raw_path: rawPath,
    zone: input.zone,
    handle: input.handle,
    consent: true,
  })
  if (error) {
    return { ok: false, error: /cod invalid/i.test(error.message) ? 'invalid_code' : 'register_failed' }
  }
  return { ok: true, clipId: data as string }
}

export interface Moment {
  start_s: number
  end_s: number
  score: number
  emotion: 'explozie' | 'energie' | 'atmosfera'
}

export interface ClipProgress {
  status: 'uploaded' | 'processing' | 'ready' | 'failed'
  e_score: number | null
  moments: Moment[]
  approved: boolean
}

// Starea analizei pentru clipul tocmai urcat (funcția clip_progress, migrarea 20261212_1219).
export async function getProgress(clipId: string): Promise<ClipProgress | null> {
  if (clipId.startsWith('test-')) {
    return { status: 'ready', e_score: 0.74, approved: false, moments: [{ start_s: 3, end_s: 6.5, score: 0.81, emotion: 'explozie' }] }
  }
  const { data, error } = await supabase.rpc('clip_progress', { clip_id: clipId })
  if (error || !data || (data as ClipProgress[]).length === 0) return null
  return (data as ClipProgress[])[0]
}

// ---------- Clipurile tale: ce s-a întâmplat cu un clip după upload ----------

const MY_CLIPS_KEY = 'pulse.my_clips'

export interface MyClip {
  id: string
  handle: string
  zone: Zone
  at: string // ISO, când a fost urcat
}

/** Clipurile urcate de pe acest telefon, cele mai noi primele. Doar în browser, nu pleacă nicăieri. */
export function myClips(): MyClip[] {
  try {
    const list = JSON.parse(localStorage.getItem(MY_CLIPS_KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function rememberClip(c: MyClip): void {
  try {
    const list = [c, ...myClips().filter((x) => x.id !== c.id)].slice(0, 12)
    localStorage.setItem(MY_CLIPS_KEY, JSON.stringify(list))
  } catch {
    // fără localStorage (navigare privată): ecranul de după upload merge oricum
  }
}

export interface JourneyAd {
  id: string
  variant: 'A' | 'B' | 'C' | null
  label: string
  p_best: number | null // din testul A/B/C (A8)
  leader: boolean
  created_at: string
}

export interface Journey {
  place: number | null // locul în clasamentul clipurilor
  total: number
  votes_festival: number
  votes_home: number
  views: number
  video_url: string | null // clipul convertit, după aprobare
  ads: JourneyAd[] // reclamele în care a intrat clipul, cele mai noi primele
}

/** Doar pentru clipuri aprobate: RLS ascunde restul, iar montajul folosește doar clipuri aprobate. */
export async function getJourney(clipId: string): Promise<Journey | null> {
  if (clipId.startsWith('test-')) return null
  const [ranking, ads, campaigns] = await Promise.all([
    getClipRanking().catch(() => []),
    supabase.from('ads').select('id, created_at').contains('clip_ids', [clipId]).order('created_at', { ascending: false }),
    getCampaigns().catch(() => []),
  ])
  const idx = ranking.findIndex((r) => r.id === clipId)
  const me = idx >= 0 ? ranking[idx] : null
  const arms = new Map(campaigns.flatMap((c) => c.arms.map((a) => [a.id, { arm: a, leader: c.leader.id === a.id }] as const)))
  const myAds: JourneyAd[] = ((ads.data ?? []) as { id: string; created_at: string }[]).map((a) => {
    const hit = arms.get(a.id)
    return {
      id: a.id,
      variant: hit?.arm.variant ?? null,
      label: hit?.arm.label ?? '',
      p_best: hit ? hit.arm.p_best : null,
      leader: Boolean(hit?.leader),
      created_at: a.created_at,
    }
  })
  return {
    place: me ? idx + 1 : null,
    total: ranking.length,
    votes_festival: me?.votes_festival ?? 0,
    votes_home: me?.votes_home ?? 0,
    views: me?.views ?? 0,
    video_url: me?.video_url ?? null,
    ads: myAds,
  }
}
