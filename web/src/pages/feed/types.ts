// Ce afișează feed-ul. Câmpurile vin din `clips` și `ads` (vezi PLAN.md, Contractul de date).

export type ItemType = 'clip' | 'ad'
export type Zone = 'main_stage' | 'cafenea' | 'distractie' | 'plaja' | 'camping'
export type Emotion = 'explozie' | 'energie' | 'atmosfera'
export type Variant = 'A' | 'B' | 'C'

export interface FeedItem {
  id: string
  item_type: ItemType
  video_url: string // clips.proxy_url sau ads.file_url (bucket-ul `media`)
  thumb_url: string | null
  handle: string | null // doar la clipuri
  zone: Zone | null // doar la clipuri
  e_score: number | null // doar la clipuri, 0..1
  variant: Variant | null // doar la reclame
  hook_emotion: Emotion | null // doar la reclame
  pinned: boolean
  is_test: boolean
}

export interface VoteResult {
  ok: boolean
  is_festival: boolean
  error?: 'already_voted' | 'invalid_code' | 'network'
}
