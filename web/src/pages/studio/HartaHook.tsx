import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

type Row = { song_offset_s: number | null; duration_s: number | null }

/** D7 · câte clipuri filmează fiecare secundă a piesei: unde ridică publicul telefonul. */
export default function HartaHook({ songId, chorus }: { songId: string; chorus: number | null }) {
  const [rows, setRows] = useState<Row[] | null>(null)

  useEffect(() => {
    if (!songId) return
    setRows(null)
    supabase.from('clips').select('song_offset_s, duration_s').eq('song_id', songId)
      .not('song_offset_s', 'is', null)
      .then(({ data }) => setRows((data as Row[]) ?? []))
  }, [songId])

  if (rows === null) return null
  if (!rows.length) {
    return (
      <section className="pl-glass ps-card ps-harta" aria-labelledby="ps-harta-title">
        <h3 id="ps-harta-title" className="ps-h3">Hook map, second by second</h3>
        <p className="ps-muted">No clip matched to this track yet (<code>sincron.py recunoaste --supabase</code>).</p>
      </section>
    )
  }

  const durata = Math.max(30, Math.ceil(Math.max(...rows.map((r) => (r.song_offset_s ?? 0) + (r.duration_s ?? 0)))))
  const pe = Array.from({ length: durata }, (_, s) =>
    rows.filter((r) => r.song_offset_s! <= s + 0.5 && s + 0.5 < r.song_offset_s! + (r.duration_s ?? 0)).length,
  )
  const max = Math.max(1, ...pe)
  const varf = pe.indexOf(max)
  const W = 600, H = 140, bw = W / durata

  return (
    <section className="pl-glass ps-card ps-harta" aria-labelledby="ps-harta-title">
      <h3 id="ps-harta-title" className="ps-h3">Hook map, second by second</h3>
      <p className="ps-muted">
        <strong>{rows.length}</strong> clips on this track. Most phones ({max}) are filming at second{' '}
        <strong>{varf}</strong>{chorus != null && Math.abs(varf - chorus) <= 4 ? ', right at the chorus' : ''}.
      </p>
      <svg viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label={`Clips per second of the track; peak of ${max} at second ${varf}${chorus != null ? `, chorus at second ${Math.round(chorus)}` : ''}`}>
        {chorus != null && chorus < durata && (
          <g>
            <line x1={chorus * bw} x2={chorus * bw} y1={0} y2={H} className="ps-h-refren" />
            <text x={chorus * bw + 4} y={12} className="ps-h-eticheta">chorus</text>
          </g>
        )}
        {pe.map((n, s) => (
          <rect key={s} x={s * bw + 0.5} width={Math.max(1, bw - 1)} y={H - (n / max) * (H - 18)} height={(n / max) * (H - 18)}
            className={s === varf ? 'ps-h-varf' : 'ps-h-bara'}>
            <title>{`second ${s}: ${n} clips`}</title>
          </rect>
        ))}
        <line x1={0} x2={W} y1={H} y2={H} className="ps-h-axa" />
        {Array.from({ length: Math.floor(durata / 10) + 1 }, (_, i) => i * 10).map((s) => (
          <text key={s} x={s * bw} y={H + 16} className="ps-h-eticheta">{s}s</text>
        ))}
      </svg>
    </section>
  )
}
