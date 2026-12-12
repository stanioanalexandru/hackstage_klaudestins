import { MOCK_FEED } from './mock'
import type { FeedItem, ItemType, VoteResult } from './types'

// Stratul de date al feed-ului. Acum e pe date inventate (A1);
// în A2 funcțiile de aici trec pe Supabase (`clips`, `ads`, `cast_vote`), iar pagina rămâne la fel.

const DEVICE_KEY = 'pulse.device_id'
const CODE_KEY = 'pulse.festival_code'
const VOTES_KEY = 'pulse.votes.mock'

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

export async function getFeed(): Promise<FeedItem[]> {
  // Fixate primele, apoi ordinea din listă.
  return [...MOCK_FEED].sort((a, b) => Number(b.pinned) - Number(a.pinned))
}

function readVotes(): Record<string, true> {
  try {
    return JSON.parse(localStorage.getItem(VOTES_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export function hasVoted(itemId: string, itemType: ItemType): boolean {
  return Boolean(readVotes()[`${itemType}:${itemId}`])
}

// Un vot pe dispozitiv pentru fiecare video. Cu cod valid = vot de festival; fără cod = vot de acasă.
export async function castVote(itemId: string, itemType: ItemType, code: string | null): Promise<VoteResult> {
  const votes = readVotes()
  const key = `${itemType}:${itemId}`
  if (votes[key]) return { ok: false, is_festival: false, error: 'already_voted' }
  if (code && !looksLikeCode(code)) return { ok: false, is_festival: false, error: 'invalid_code' }
  votes[key] = true
  localStorage.setItem(VOTES_KEY, JSON.stringify(votes))
  return { ok: true, is_festival: Boolean(code) }
}
