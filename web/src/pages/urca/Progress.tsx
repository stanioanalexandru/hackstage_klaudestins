import { useEffect, useState } from 'react'
import { Icon } from '../feed/ui'
import { getProgress, type ClipProgress } from './api'

const EMOTION: Record<string, { label: string; icon: 'burst' | 'bolt' | 'wave'; text: string }> = {
  explozie: { label: 'explozie', icon: 'burst', text: 'Sunetul și mișcarea cresc brusc împreună: material de început de reclamă.' },
  energie: { label: 'energie', icon: 'bolt', text: 'Mișcare și sunet puternice, constante: merge în mijlocul reclamei.' },
  atmosfera: { label: 'atmosferă', icon: 'wave', text: 'Imagine bună și liniștită: respirația dintre vârfuri.' },
}

const POLL_MS = 3000
const SLOW_AFTER_MS = 90 * 1000 // după asta: mesaj de coadă, verificăm la 10 s
const SLOW_POLL_MS = 10000
const GIVE_UP_MS = 15 * 60 * 1000

// După upload: așteaptă analiza și arată energia și momentul ales.
export default function Progress({ clipId }: { clipId: string }) {
  const [p, setP] = useState<ClipProgress | null>(null)
  const [timedOut, setTimedOut] = useState(false)

  useEffect(() => {
    let stop = false
    const started = Date.now()
    async function tick() {
      if (stop) return
      const res = await getProgress(clipId)
      if (stop) return
      if (res) setP(res)
      if (res && (res.status === 'ready' || res.status === 'failed')) return
      const elapsed = Date.now() - started
      if (elapsed > GIVE_UP_MS) return
      if (elapsed > SLOW_AFTER_MS) setTimedOut(true)
      setTimeout(tick, elapsed > SLOW_AFTER_MS ? SLOW_POLL_MS : POLL_MS)
    }
    void tick()
    return () => {
      stop = true
    }
  }, [clipId])

  if (p?.status === 'failed') {
    return <div className="pu-progress"><p>Nu am putut analiza clipul. Încearcă altul, de preferat filmat vertical.</p></div>
  }

  if (!p || p.status === 'uploaded' || p.status === 'processing') {
    return (
      <div className="pu-progress">
        <div className="pu-scan" aria-hidden><i /><i /><i /><i /><i /></div>
        <p>{timedOut ? 'Sunt multe clipuri la rând. Clipul tău e salvat; rezultatul apare aici imediat ce e gata.' : 'Algoritmul îți măsoară energia clipului…'}</p>
      </div>
    )
  }

  const energy = Math.round((p.e_score ?? 0) * 100)
  const top = p.moments[0]
  const emo = top ? EMOTION[top.emotion] : null

  return (
    <div className="pu-progress is-ready">
      <div className="pu-energy">
        <span className="pu-energy-num">{energy}</span>
        <span className="pu-energy-lbl">energie</span>
      </div>
      <div className="pu-energy-bar"><span style={{ width: `${energy}%` }} /></div>
      {top && emo && (
        <div className="pu-moment">
          <div className="pu-moment-head">
            <Icon name={emo.icon} size={18} /> Momentul tău: <strong>{emo.label}</strong>, secunda {top.start_s.toFixed(0)}–{top.end_s.toFixed(0)}
          </div>
          <p>{emo.text}</p>
        </div>
      )}
      <p className="pu-wait">{p.approved ? 'Clipul e aprobat și apare în feed.' : 'Așteaptă aprobarea organizatorilor ca să apară în feed.'}</p>
    </div>
  )
}
