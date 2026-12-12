import { supabase } from '../../lib/supabase'
import { probBest, rataEstimata } from '../feed/bandit'
import type { Emotion, Variant, Zone } from '../feed/types'

// Citește view-urile clip_scores și ad_scores (supabase/migrations/20261212_1300_alex_scores_views.sql).

export interface ScoreRow {
  id: string
  kind: 'clip' | 'ad'
  title: string
  subtitle: string
  thumb_url: string | null
  video_url: string | null
  pinned: boolean
  is_test: boolean
  votes_festival: number
  votes_home: number
  views: number
  v: number
  e: number | null // reclamele nu au E
  r: number
  scor: number
  emotion: Emotion | null // doar la reclame: hook_emotion, pentru culoare
}

// Etichetele afișate sunt în engleză; valorile din baza de date rămân cele din contract.
const ZONE_LABEL: Record<Zone, string> = {
  main_stage: 'Main stage', cafenea: 'Café', distractie: 'Fun zone', plaja: 'Beach', camping: 'Camping',
}
export const EMOTION_LABEL: Record<Emotion, string> = {
  explozie: 'explosion', energie: 'energy', atmosfera: 'atmosphere',
}

interface ClipScore {
  id: string
  handle: string | null
  zone: Zone | null
  proxy_url: string | null
  thumb_url: string | null
  pinned: boolean
  approved: boolean
  hidden: boolean
  status: string
  is_test: boolean
  votes_festival: number
  votes_home: number
  views: number
  v: number
  e: number
  r: number
  scor: number
}

interface AdScore {
  id: string
  job_id: string | null
  variant: Variant | null
  hook_emotion: Emotion | null
  file_url: string | null
  thumb_url: string | null
  is_test: boolean
  votes_festival: number
  votes_home: number
  views: number
  hooked_views: number
  v: number
  r: number
  scor: number
}

export async function getClipRanking(): Promise<ScoreRow[]> {
  const { data, error } = await supabase
    .from('clip_scores')
    .select('*')
    .eq('approved', true)
    .eq('hidden', false)
    .eq('status', 'ready')
  if (error) throw error
  return ((data ?? []) as ClipScore[])
    .map((c) => ({
      id: c.id,
      kind: 'clip' as const,
      title: c.handle ?? 'anonymous',
      subtitle: c.zone ? ZONE_LABEL[c.zone] : '',
      thumb_url: c.thumb_url,
      video_url: c.proxy_url,
      pinned: c.pinned,
      is_test: c.is_test,
      votes_festival: Number(c.votes_festival),
      votes_home: Number(c.votes_home),
      views: Number(c.views),
      v: Number(c.v),
      e: Number(c.e),
      r: Number(c.r),
      scor: Number(c.scor),
      emotion: null,
    }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.scor - a.scor) // fixatele din /admin stau primele
}

export async function getAdRanking(): Promise<ScoreRow[]> {
  const { data, error } = await supabase.from('ad_scores').select('*')
  if (error) throw error
  return ((data ?? []) as AdScore[])
    .map((a) => ({
      id: a.id,
      kind: 'ad' as const,
      title: `Variant ${a.variant ?? '?'}`,
      subtitle: a.hook_emotion ? `opens with ${EMOTION_LABEL[a.hook_emotion]}` : '',
      thumb_url: a.thumb_url,
      video_url: a.file_url,
      pinned: false,
      is_test: a.is_test,
      votes_festival: Number(a.votes_festival),
      votes_home: Number(a.votes_home),
      views: Number(a.views),
      v: 0, // reclamele nu se votează
      e: null,
      r: Number(a.r),
      scor: Number(a.r), // scorul reclamei = atenția (privită cel puțin 3 s), nu scor-ul din view, care include voturi
      emotion: a.hook_emotion,
    }))
    .sort((a, b) => b.scor - a.scor)
}

// A8: testul A/B/C. Un job = o campanie cu 3 variante; pentru fiecare, P(e cea mai bună) din Thompson sampling.

export interface Arm {
  id: string
  variant: Variant | null
  emotion: Emotion | null
  label: string
  thumb_url: string | null
  video_url: string | null
  views: number
  hooked_views: number
  votes_festival: number
  votes_home: number
  rata: number // cât de des ține omul, estimat (media Beta)
  p_best: number // 0..1
}

export interface Campaign {
  job_id: string
  created_at: string
  is_test: boolean
  arms: Arm[] // în ordinea A, B, C
  leader: Arm
}

export async function getCampaigns(): Promise<Campaign[]> {
  const [scores, ads] = await Promise.all([
    supabase.from('ad_scores').select('*'),
    supabase.from('ads').select('id, job_id, created_at, approved'),
  ])
  if (scores.error) throw scores.error
  type AdRow = { id: string; created_at: string; approved?: boolean | null }
  const rows = (ads.data ?? []) as AdRow[]
  const createdOf = new Map(rows.map((a) => [a.id, a.created_at]))
  // Doar reclamele din feed (ads.approved): pe celelalte nu le vede nimeni, deci nu au ce rezultate să arate.
  // Fără coloana approved (baza veche), toate.
  const inFeed = ads.error ? null : new Set(rows.filter((a) => a.approved).map((a) => a.id))
  const jobs = new Map<string, AdScore[]>()
  for (const a of (scores.data ?? []) as AdScore[]) {
    if (inFeed && !inFeed.has(a.id)) continue
    const j = a.job_id ?? a.id
    jobs.set(j, [...(jobs.get(j) ?? []), a])
  }
  const out: Campaign[] = []
  for (const [job_id, group] of jobs) {
    group.sort((x, y) => (x.variant ?? 'Z').localeCompare(y.variant ?? 'Z'))
    const stats = group.map((a) => ({
      views: Number(a.views),
      hooked_views: Number(a.hooked_views),
      votes_festival: Number(a.votes_festival),
      votes_home: Number(a.votes_home),
    }))
    const p = probBest(stats)
    const arms: Arm[] = group.map((a, i) => ({
      id: a.id,
      variant: a.variant,
      emotion: a.hook_emotion,
      label: a.hook_emotion ? EMOTION_LABEL[a.hook_emotion] : '',
      thumb_url: a.thumb_url,
      video_url: a.file_url,
      ...stats[i],
      rata: rataEstimata(stats[i]),
      p_best: p[i],
    }))
    const leader = arms.reduce((b, a) => (a.p_best > b.p_best ? a : b), arms[0])
    const created = group.map((a) => createdOf.get(a.id) ?? '').sort().at(-1) ?? ''
    out.push({ job_id, created_at: created, is_test: group.some((a) => a.is_test), arms, leader })
  }
  return out.sort((a, b) => b.created_at.localeCompare(a.created_at))
}
