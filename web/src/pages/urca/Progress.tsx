import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../feed/ui'
import { getJourney, getProgress, type ClipProgress, type Journey } from './api'

const EMOTION: Record<string, { label: string; title: string; icon: 'burst' | 'bolt' | 'wave'; text: string }> = {
  explozie: { label: 'explosion', title: 'You caught an explosion', icon: 'burst', text: 'Sound and movement rise suddenly together: material for the opening of an ad.' },
  energie: { label: 'energy', title: 'You caught the energy', icon: 'bolt', text: 'Strong, steady movement and sound: it fits the middle of the ad.' },
  atmosfera: { label: 'atmosphere', title: 'You caught the atmosphere', icon: 'wave', text: 'A good, calm image: the breather between the peaks.' },
}

const POLL_MS = 3000
const SLOW_AFTER_MS = 90 * 1000 // după asta: mesaj de coadă, verificăm la 10 s
const SLOW_POLL_MS = 10000
const GIVE_UP_MS = 15 * 60 * 1000
const AFTER_READY_MS = 10000 // după analiză: verificăm aprobarea, clasamentul și reclamele

const RING_R = 56
const RING_C = 2 * Math.PI * RING_R

function clock(s: number): string {
  const t = Math.round(s)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

const pct = (x: number) => `${Math.round(x * 100)}%`

/** Momentul ales, redat în buclă din clipul omului (fișierul local imediat după upload, clipul convertit după aprobare). */
function MomentPreview({ src, start, end }: { src: string; start: number; end: number }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const toStart = () => {
      v.currentTime = start
      void v.play().catch(() => {})
    }
    const onTime = () => {
      if (v.currentTime >= end || v.currentTime < start - 0.5) v.currentTime = start
    }
    v.addEventListener('loadedmetadata', toStart)
    v.addEventListener('timeupdate', onTime)
    v.addEventListener('ended', toStart)
    if (v.readyState >= 1) toStart()
    return () => {
      v.removeEventListener('loadedmetadata', toStart)
      v.removeEventListener('timeupdate', onTime)
      v.removeEventListener('ended', toStart)
    }
  }, [src, start, end])
  return (
    <div className="pu-moment-video">
      <video ref={ref} src={src} muted playsInline autoPlay preload="auto" aria-label="Your chosen moment, playing in a loop" />
      <span className="pu-moment-time">
        <i aria-hidden /> {clock(start)}–{clock(end)}
      </span>
    </div>
  )
}

function Step({ done, now, title, detail, children }: { done: boolean; now: boolean; title: string; detail?: string; children?: ReactNode }) {
  return (
    <li className={`pu-step ${done ? 'is-done' : ''} ${now ? 'is-now' : ''}`} aria-current={now ? 'step' : undefined}>
      <span className="pu-step-dot">{done ? <Icon name="check" size={13} /> : null}</span>
      <span className="pu-step-body">
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
        {children}
      </span>
    </li>
  )
}

// După upload: așteaptă analiza, arată energia și momentul ales, apoi drumul clipului până în reclamă.
export default function Progress({ clipId, file }: { clipId: string; file?: File | null }) {
  const [p, setP] = useState<ClipProgress | null>(null)
  const [journey, setJourney] = useState<Journey | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  const isTest = clipId.startsWith('test-')

  const localUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => {
    if (localUrl) URL.revokeObjectURL(localUrl)
  }, [localUrl])

  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const started = Date.now()
    async function tick() {
      if (stop) return
      const res = await getProgress(clipId)
      if (stop) return
      if (res) setP(res)
      if (res?.status === 'failed') return
      if (res?.status === 'ready') {
        if (res.approved) {
          const j = await getJourney(clipId).catch(() => null)
          if (stop) return
          if (j) setJourney(j)
        }
        timer = setTimeout(tick, AFTER_READY_MS)
        return
      }
      const elapsed = Date.now() - started
      if (elapsed > GIVE_UP_MS) return
      if (elapsed > SLOW_AFTER_MS) setTimedOut(true)
      timer = setTimeout(tick, elapsed > SLOW_AFTER_MS ? SLOW_POLL_MS : POLL_MS)
    }
    void tick()
    return () => {
      stop = true
      clearTimeout(timer)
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
  const videoSrc = localUrl ?? journey?.video_url ?? null

  const inRanking = journey?.place != null
  const ad = journey?.ads[0] ?? null
  const votes = (journey?.votes_festival ?? 0) + (journey?.votes_home ?? 0)
  const steps = [true, true, p.approved, inRanking, Boolean(ad)]
  const nowIdx = steps.indexOf(false)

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
          {top && emo && (
            <span className={`pl-emo pl-emo-${top.emotion}`}>
              <Icon name={emo.icon} size={13} /> {emo.label}
            </span>
          )}
        </div>
      </div>

      {top && emo && (
        <div className={`pu-moment pl-glass pu-moment-${top.emotion}`}>
          {videoSrc && <MomentPreview src={videoSrc} start={top.start_s} end={top.end_s} />}
          <div className="pu-moment-head">
            <Icon name={emo.icon} size={18} />
            <span>Your moment: <strong>{emo.label}</strong>, {clock(top.start_s)}–{clock(top.end_s)}</span>
          </div>
          <p>{emo.text}</p>
        </div>
      )}

      <p className="pu-privacy">
        <Icon name="shield" size={16} /> Crowd movement and sound only. We never analyse faces.
      </p>

      <ol className="pu-journey pl-glass" aria-label="Your clip’s journey">
        <Step done now={false} title="Uploaded" />
        <Step done now={false} title="Analysed" detail={`energy ${energy} of 100`} />
        <Step
          done={p.approved}
          now={nowIdx === 2}
          title="Approved by the festival"
          detail={p.approved ? 'Shows in the feed, where the audience votes on it.' : 'Waiting for the organisers. This page updates by itself.'}
        />
        <Step
          done={inRanking}
          now={nowIdx === 3}
          title="In the ranking"
          detail={
            inRanking
              ? `Place ${journey!.place} of ${journey!.total} · ${votes} ${votes === 1 ? 'vote' : 'votes'} · ${journey!.views} views`
              : 'Once approved, your place shows here.'
          }
        />
        <Step
          done={Boolean(ad)}
          now={nowIdx === 4}
          title={ad ? `In the ad: variant ${ad.variant ?? '?'}` : 'In the ad'}
          detail={
            ad
              ? [ad.label, ad.p_best != null ? `${pct(ad.p_best)} chance to win the test${ad.leader && ad.p_best >= 0.5 ? ', leading now' : ''}` : null]
                  .filter(Boolean)
                  .join(' · ') + (journey!.ads.length > 1 ? ` · and in ${journey!.ads.length - 1} other ${journey!.ads.length - 1 === 1 ? 'ad' : 'ads'}` : '')
              : 'When the festival generates the ads, you will see here whether your moment made it.'
          }
        >
          {ad && (
            <Link className="pu-step-link" to="/clasament">
              See the A/B/C test <Icon name="arrow-up-right" size={13} />
            </Link>
          )}
        </Step>
      </ol>
    </div>
  )
}
