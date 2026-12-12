import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { castVote, hasVoted, logView } from './api'
import type { FeedItem } from './types'

const ZONE_LABEL: Record<string, string> = {
  main_stage: 'Main stage', cafenea: 'Cafenea', distractie: 'Distracție', plaja: 'Plajă', camping: 'Camping',
}
const EMOTION_LABEL: Record<string, string> = {
  explozie: 'începe cu explozie', energie: 'începe cu energie', atmosfera: 'începe cu atmosferă',
}

interface Props {
  item: FeedItem
  active: boolean
  muted: boolean
  code: string | null
  onToggleMute: () => void
  onNeedCode: () => void
}

export default function FeedCard({ item, active, muted, code, onToggleMute, onNeedCode }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [voted, setVoted] = useState(() => hasVoted(item.id, item.item_type))
  const [toast, setToast] = useState<string | null>(null)

  // Rulează doar clipul vizibil.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (active) v.play().catch(() => {})
    else v.pause()
  }, [active])

  // O afișare = cât timp a stat clipul activ; se scrie în feed_views când pleci de pe el.
  useEffect(() => {
    if (!active) return
    const start = performance.now()
    let sent = false
    const flush = () => {
      if (sent) return
      sent = true
      logView(item.id, item.item_type, performance.now() - start)
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [active, item.id, item.item_type])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2200)
    return () => clearTimeout(t)
  }, [toast])

  async function vote(e: MouseEvent) {
    e.stopPropagation()
    if (voted) return setToast('Ai votat deja')
    const res = await castVote(item.id, item.item_type, code)
    if (res.ok) {
      setVoted(true)
      setToast(res.is_festival ? 'Vot de festival 🔥' : 'Vot de acasă ❤️')
    } else if (res.error === 'already_voted') {
      setVoted(true)
      setToast('Ai votat deja')
    } else if (res.error === 'invalid_code') {
      setToast('Codul nu e valid')
      onNeedCode()
    } else {
      setToast('Fără rețea, mai încearcă')
    }
  }

  const isAd = item.item_type === 'ad'

  return (
    <section className="pf-card" onClick={onToggleMute}>
      <video
        ref={videoRef}
        className="pf-video"
        src={item.video_url}
        poster={item.thumb_url ?? undefined}
        muted={muted}
        loop
        playsInline
        preload={active ? 'auto' : 'metadata'}
      />

      {muted && active && <div className="pf-unmute">🔇 Atinge pentru sunet</div>}

      <div className="pf-meta">
        <div className="pf-tags">
          {item.pinned && <span className="pf-tag">📌 Fixat</span>}
          {isAd ? (
            <span className="pf-tag pf-tag-ad">Reclamă {item.variant}</span>
          ) : (
            item.zone && <span className="pf-tag">{ZONE_LABEL[item.zone]}</span>
          )}
          {item.is_test && <span className="pf-tag pf-tag-test">date de test</span>}
        </div>
        {isAd ? (
          <p className="pf-title">
            Varianta {item.variant}, {item.hook_emotion ? EMOTION_LABEL[item.hook_emotion] : ''}
            <span className="pf-ai">Generată automat din clipurile publicului</span>
          </p>
        ) : (
          <p className="pf-title">
            filmat de <strong>{item.handle}</strong>
            {item.e_score !== null && (
              <span className="pf-energy">
                ⚡ energie {Math.round(item.e_score * 100)}
                <span className="pf-energy-bar"><span style={{ width: `${item.e_score * 100}%` }} /></span>
              </span>
            )}
          </p>
        )}
      </div>

      <button className={`pf-vote ${voted ? 'is-voted' : ''}`} onClick={vote} aria-label="Votează">
        <span className="pf-vote-icon">{voted ? '🔥' : '🤍'}</span>
        <span className="pf-vote-label">{voted ? 'Votat' : 'Votează'}</span>
      </button>

      {toast && <div className="pf-toast">{toast}</div>}
    </section>
  )
}
