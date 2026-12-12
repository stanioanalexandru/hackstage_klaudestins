import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { castVote, hasVoted, logView } from './api'
import type { FeedItem } from './types'
import { Icon } from './ui'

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
  const [toast, setToast] = useState<{ text: string; icon?: 'flame' | 'home' } | null>(null)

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
    if (voted) return setToast({ text: 'Ai votat deja' })
    const res = await castVote(item.id, item.item_type, code)
    if (res.ok) {
      setVoted(true)
      setToast(res.is_festival ? { text: 'Vot de festival', icon: 'flame' } : { text: 'Vot de acasă', icon: 'home' })
    } else if (res.error === 'already_voted') {
      setVoted(true)
      setToast({ text: 'Ai votat deja' })
    } else if (res.error === 'invalid_code') {
      setToast({ text: 'Codul nu e valid' })
      onNeedCode()
    } else {
      setToast({ text: 'Fără rețea, mai încearcă' })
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

      {muted && active && (
        <div className="pf-unmute">
          <Icon name="sound-off" size={16} /> Atinge pentru sunet
        </div>
      )}

      <div className="pf-meta">
        <div className="pf-tags">
          {item.pinned && <span className="pf-tag"><Icon name="pin" size={13} /> Fixat</span>}
          {isAd ? (
            <span className="pf-tag pf-tag-ad">Reclamă {item.variant}</span>
          ) : (
            item.zone && <span className="pf-tag">{ZONE_LABEL[item.zone]}</span>
          )}
          {item.is_test && <span className="pf-tag pf-tag-test">date de test</span>}
        </div>
        {isAd ? (
          <p className="pf-title">
            <span className="pf-ad-title">Varianta {item.variant}</span>
            {item.hook_emotion ? EMOTION_LABEL[item.hook_emotion] : ''}
            <span className="pf-ai">Generată automat din clipurile publicului</span>
          </p>
        ) : (
          <p className="pf-title">
            filmat de <strong>{item.handle}</strong>
            {item.e_score !== null && (
              <span className="pf-energy">
                <Icon name="bolt" size={14} filled /> energie <b>{Math.round(item.e_score * 100)}</b>
                <span className="pf-energy-bar"><span style={{ width: `${item.e_score * 100}%` }} /></span>
              </span>
            )}
          </p>
        )}
      </div>

      <button className={`pf-vote ${voted ? 'is-voted' : ''}`} onClick={vote} aria-label="Votează">
        <span className="pf-vote-icon"><Icon name="flame" size={28} filled={voted} /></span>
        <span className="pf-vote-label">{voted ? 'Votat' : 'Votează'}</span>
      </button>

      {toast && (
        <div className="pf-toast">
          {toast.icon && <Icon name={toast.icon} size={16} filled={toast.icon === 'flame'} />}
          {toast.text}
        </div>
      )}
    </section>
  )
}
