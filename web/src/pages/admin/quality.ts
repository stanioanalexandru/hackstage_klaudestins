// The quality gate's result (clips.quality, written by analiza/worker.py) as English labels.
// Codes are fixed in analiza/analyze.py `gate()`.

export type Reason = { code: string; s?: number; of?: number; n?: number }
export type Quality = { ok: boolean; reasons: Reason[]; warnings: Reason[]; usable_s?: number; of_s?: number }

export function reasonText(r: Reason) {
  const part = r.s != null && r.of != null ? ` (${r.s} of ${r.of} s)` : ''
  switch (r.code) {
    case 'dark': return 'Too dark' + part
    case 'overexposed': return 'Blown out' + part
    case 'blurry': return 'Out of focus' + part
    case 'shaky': return 'Too shaky' + part
    case 'frozen': return 'Still image, nothing moves'
    case 'too_short': return `Too short (${r.s ?? '?'} s)`
    case 'no_moment': return 'No 3 s stretch good enough'
    case 'no_sound': return 'No sound (the ad uses the track anyway)'
    case 'split': return `Long footage, split into ${r.n} parts`
    default: return r.code
  }
}
