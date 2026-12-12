import { supabase } from '../../lib/supabase'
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
}

const ZONE_LABEL: Record<Zone, string> = {
  main_stage: 'Main stage', cafenea: 'Cafenea', distractie: 'Distracție', plaja: 'Plajă', camping: 'Camping',
}
const EMOTION_LABEL: Record<Emotion, string> = {
  explozie: 'începe cu explozie', energie: 'începe cu energie', atmosfera: 'începe cu atmosferă',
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
  variant: Variant | null
  hook_emotion: Emotion | null
  file_url: string | null
  thumb_url: string | null
  is_test: boolean
  votes_festival: number
  votes_home: number
  views: number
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
      title: c.handle ?? 'anonim',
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
      title: `Varianta ${a.variant ?? '?'}`,
      subtitle: a.hook_emotion ? EMOTION_LABEL[a.hook_emotion] : '',
      thumb_url: a.thumb_url,
      video_url: a.file_url,
      pinned: false,
      is_test: a.is_test,
      votes_festival: Number(a.votes_festival),
      votes_home: Number(a.votes_home),
      views: Number(a.views),
      v: Number(a.v),
      e: null,
      r: Number(a.r),
      scor: Number(a.scor),
    }))
    .sort((a, b) => b.scor - a.scor)
}
