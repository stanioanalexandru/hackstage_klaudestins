import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../feed/ui'
import { getJourney, getProgress, type ClipProgress, type Journey } from './api'

const EMOTION: Record<string, { label: string; icon: 'burst' | 'bolt' | 'wave'; text: string }> = {
  explozie: { label: 'explozie', icon: 'burst', text: 'Sunetul și mișcarea cresc brusc împreună: material de început de reclamă.' },
  energie: { label: 'energie', icon: 'bolt', text: 'Mișcare și sunet puternice, constante: merge în mijlocul reclamei.' },
  atmosfera: { label: 'atmosferă', icon: 'wave', text: 'Imagine bună și liniștită: respirația dintre vârfuri.' },
}

const POLL_MS = 3000
const SLOW_AFTER_MS = 90 * 1000 // după asta: mesaj de coadă, verificăm la 10 s
const SLOW_POLL_MS = 10000
const GIVE_UP_MS = 15 * 60 * 1000
const AFTER_READY_MS = 10000 // după analiză: verificăm aprobarea, clasamentul și reclamele

const pct = (x: number) => `${Math.round(x * 100)}%`
const s = (x: number) => x.toFixed(0)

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
      <video ref={ref} src={src} muted playsInline autoPlay preload="auto" />
      <span className="pu-moment-time">
        <i /> secunda {s(start)}–{s(end)}
      </span>
    </div>
  )
}

function Step({ done, now, title, detail, children }: { done: boolean; now: boolean; title: string; detail?: string; children?: ReactNode }) {
  return (
    <li className={`pu-step ${done ? 'is-done' : ''} ${now ? 'is-now' : ''}`}>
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
  const videoSrc = localUrl ?? journey?.video_url ?? null

  const inRanking = journey?.place != null
  const ad = journey?.ads[0] ?? null
  const votes = (journey?.votes_festival ?? 0) + (journey?.votes_home ?? 0)
  const steps = [true, true, p.approved, inRanking, Boolean(ad)]
  const nowIdx = steps.indexOf(false)

  return (
    <div className="pu-progress is-ready">
      <div className="pu-energy">
        <span className="pu-energy-num">{energy}</span>
        <span className="pu-energy-lbl">energie</span>
      </div>
      <div className="pu-energy-bar"><span style={{ width: `${energy}%` }} /></div>
      {top && emo && (
        <div className="pu-moment">
          {videoSrc && <MomentPreview src={videoSrc} start={top.start_s} end={top.end_s} />}
          <div className="pu-moment-head">
            <Icon name={emo.icon} size={18} />
            <span>Momentul tău: <strong>{emo.label}</strong>, secunda {s(top.start_s)}–{s(top.end_s)}</span>
          </div>
          <p>{emo.text}</p>
        </div>
      )}

      <ol className="pu-steps" aria-label="Drumul clipului tău">
        <Step done now={false} title="Urcat" />
        <Step done now={false} title="Analizat" detail={`energie ${energy} din 100`} />
        <Step
          done={p.approved}
          now={nowIdx === 2}
          title="Aprobat de festival"
          detail={p.approved ? 'Apare în feed, unde publicul îl votează.' : 'Așteaptă organizatorii. Pagina se actualizează singură.'}
        />
        <Step
          done={inRanking}
          now={nowIdx === 3}
          title="În clasament"
          detail={
            inRanking
              ? `Locul ${journey!.place} din ${journey!.total} · ${votes} ${votes === 1 ? 'vot' : 'voturi'} · ${journey!.views} afișări`
              : 'După aprobare vezi aici locul tău.'
          }
        />
        <Step
          done={Boolean(ad)}
          now={nowIdx === 4}
          title={ad ? `În reclamă: varianta ${ad.variant ?? '?'}` : 'În reclamă'}
          detail={
            ad
              ? [ad.label, ad.p_best != null ? `${pct(ad.p_best)} șanse să câștige testul${ad.leader && ad.p_best >= 0.5 ? ', conduce acum' : ''}` : null]
                  .filter(Boolean)
                  .join(' · ') + (journey!.ads.length > 1 ? ` · și în alte ${journey!.ads.length - 1} ${journey!.ads.length - 1 === 1 ? 'reclamă' : 'reclame'}` : '')
              : 'Când festivalul generează reclamele, aici vezi dacă momentul tău a intrat.'
          }
        >
          {ad && (
            <Link className="pu-step-link" to="/clasament">
              Vezi testul A/B/C <Icon name="arrow-up-right" size={13} />
            </Link>
          )}
        </Step>
      </ol>
    </div>
  )
}
