import { useEffect, useState } from 'react'
import { Icon } from '../feed/ui'
import { getProgress, type ClipProgress } from './api'

const EMOTION: Record<string, { label: string; title: string; icon: 'burst' | 'bolt' | 'wave'; text: string }> = {
  explozie: { label: 'explosion', title: 'You caught an explosion', icon: 'burst', text: 'Sound and movement rise suddenly together: material for the opening of an ad.' },
  energie: { label: 'energy', title: 'You caught the energy', icon: 'bolt', text: 'Strong, steady movement and sound: it fits the middle of the ad.' },
  atmosfera: { label: 'atmosphere', title: 'You caught the atmosphere', icon: 'wave', text: 'A good, calm image: the breather between the peaks.' },
}

const POLL_MS = 3000
const SLOW_AFTER_MS = 90 * 1000 // după asta: mesaj de coadă, verificăm la 10 s
const SLOW_POLL_MS = 10000
const GIVE_UP_MS = 15 * 60 * 1000

const RING_R = 56
const RING_C = 2 * Math.PI * RING_R

function clock(s: number): string {
  const t = Math.round(s)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

// După upload: așteaptă analiza și arată energia și momentul ales.
export default function Progress({ clipId }: { clipId: string }) {
  const [p, setP] = useState<ClipProgress | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  const isTest = clipId.startsWith('test-')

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
    return (
      <div className="pu-progress pl-glass" role="status">
        <p>We could not analyse this clip. Try another one, ideally filmed vertically.</p>
      </div>
    )
  }

  if (!p || p.status === 'uploaded' || p.status === 'processing') {
    return (
      <div className="pu-progress pl-glass" role="status">
        <div className="pu-scan" aria-hidden><i /><i /><i /><i /><i /></div>
        <p>
          {timedOut
            ? 'There are a lot of clips in the queue. Your clip is saved; the result shows up here as soon as it is ready.'
            : 'The algorithm is measuring your clip’s energy…'}
        </p>
      </div>
    )
  }

  const energy = Math.round((p.e_score ?? 0) * 100)
  const top = p.moments[0]
  const emo = top ? EMOTION[top.emotion] : null

  return (
    <div className="pu-result">
      {isTest && <span className="pl-test pu-test">Test data</span>}
      <div className="pu-score">
        <div className="pu-ring" role="img" aria-label={`Energy ${energy} out of 100`}>
          <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden>
            <circle className="pu-ring-track" cx="64" cy="64" r={RING_R} />
            <circle
              className="pu-ring-fill"
              cx="64"
              cy="64"
              r={RING_R}
              strokeDasharray={`${(RING_C * Math.min(Math.max(energy, 0), 100)) / 100} ${RING_C}`}
              transform="rotate(-90 64 64)"
            />
          </svg>
          <span className="pu-ring-txt" aria-hidden>
            <b>{energy}</b>
            <small>Energy</small>
          </span>
        </div>
        <div className="pu-score-txt">
          <h2>{emo ? emo.title : 'Your energy score'}</h2>
          {top && <span>Best moment: {clock(top.start_s)}–{clock(top.end_s)}</span>}
          {top && emo && (
            <span className={`pl-emo pl-emo-${top.emotion}`}>
              <Icon name={emo.icon} size={13} /> {emo.label}
            </span>
          )}
        </div>
      </div>

      {top && emo && <p className={`pu-why pu-why-${top.emotion}`}>{emo.text}</p>}

      <p className="pu-privacy">
        <Icon name="shield" size={16} /> Crowd movement and sound only. We never analyse faces.
      </p>
      <p className="pu-wait">
        {p.approved ? 'Your clip is approved and shows in the feed.' : 'It shows in the feed once the organisers approve it.'}
      </p>
    </div>
  )
}
