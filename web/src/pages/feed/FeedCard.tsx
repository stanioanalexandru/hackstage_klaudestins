import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { castVote, hasVoted, logView } from './api'
import type { Emotion, FeedItem, Variant } from './types'
import { Icon, Toast } from './ui'

// Display labels only; the values in the data stay as in the contract.
const ZONE_LABEL: Record<string, string> = {
  main_stage: 'Main stage', cafenea: 'Café', distractie: 'Fun zone', plaja: 'Beach', camping: 'Camping',
}
const EMOTION_TITLE: Record<Emotion, string> = {
  explozie: 'Opens with an explosion', energie: 'Opens with energy', atmosfera: 'Opens with atmosphere',
}
// PLAN.md: A opens with `explozie`, B with `energie`, C with `atmosfera`.
const VARIANT_EMOTION: Record<Variant, Emotion> = { A: 'explozie', B: 'energie', C: 'atmosfera' }

// Clipurile din analiză și reclamele sunt 720x1280. Până vin metadatele clipului, presupunem 9:16.
const PORTRAIT = 9 / 16
const AMBIENT_W = 24 // lățimea cadrului mic din care se face lumina din jurul clipului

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
  const ambientRef = useRef<HTMLCanvasElement>(null)
  const [ratio, setRatio] = useState(PORTRAIT)
  const [voted, setVoted] = useState(() => hasVoted(item.id, item.item_type))
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null)
  const say = (text: string) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1 }))

  // Only the visible clip plays.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (active) v.play().catch(() => {})
    else v.pause()
  }, [active])

  // Lumina din jurul clipului: un cadru de 24 px lățime, redesenat de 5 ori pe secundă, întins și estompat din CSS.
  // Canvasul doar se afișează (nu i se citesc pixelii), deci merge și cu video de pe alt domeniu.
  useEffect(() => {
    const v = videoRef.current
    const c = ambientRef.current
    const ctx = c?.getContext('2d')
    if (!v || !c || !ctx) return
    const draw = () => {
      if (v.readyState < 2) return
      try {
        ctx.drawImage(v, 0, 0, c.width, c.height)
        c.classList.add('is-on')
      } catch {
        // cadrul nu e gata; rămâne poster-ul estompat
      }
    }
    draw()
    v.addEventListener('loadeddata', draw)
    v.addEventListener('seeked', draw)
    const t = active ? window.setInterval(draw, 200) : undefined
    return () => {
      v.removeEventListener('loadeddata', draw)
      v.removeEventListener('seeked', draw)
      window.clearInterval(t)
    }
  }, [active, ratio])

  function onMetadata() {
    const v = videoRef.current
    if (v && v.videoWidth > 0 && v.videoHeight > 0) setRatio(v.videoWidth / v.videoHeight)
  }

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

  async function vote(e: MouseEvent) {
    e.stopPropagation()
    if (voted) return say('You already voted')
    const res = await castVote(item.id, item.item_type, code)
    if (res.ok) {
      setVoted(true)
      say(res.is_festival ? 'Festival vote counted' : 'Home vote counted')
    } else if (res.error === 'already_voted') {
      setVoted(true)
      say('You already voted')
    } else if (res.error === 'invalid_code') {
      say('That code is not valid')
      onNeedCode()
    } else {
      say('No connection, try again')
    }
  }

  function toggleMute(e: MouseEvent) {
    e.stopPropagation()
    onToggleMute()
  }

  const isAd = item.item_type === 'ad'
  const score = item.e_score !== null ? Math.round(item.e_score * 100) : null
  const adEmotion = item.hook_emotion ?? (item.variant ? VARIANT_EMOTION[item.variant] : null)

  // Clipul se vede întreg, la raportul lui, într-o coloană centrată cât el; restul ecranului e lumina lui estompată.
  // Unul orizontal stă centrat într-o coloană 9:16, ca panourile să aibă loc.
  const frameStyle = { '--ar': ratio, '--col-ar': ratio > 1 ? PORTRAIT : ratio } as CSSProperties

  return (
    <section className="pf-card" onClick={onToggleMute} style={frameStyle}>
      <div
        className="pf-ambient"
        style={item.thumb_url ? { backgroundImage: `url("${item.thumb_url}")` } : undefined}
        aria-hidden
      >
        <canvas ref={ambientRef} width={AMBIENT_W} height={Math.round(AMBIENT_W / ratio)} />
      </div>

      <div className="pf-col">
        <div className="pf-frame">
          <video
            ref={videoRef}
            className="pf-video"
            src={item.video_url}
            poster={item.thumb_url ?? undefined}
            muted={muted}
            loop
            playsInline
            preload={active ? 'auto' : 'metadata'}
            onLoadedMetadata={onMetadata}
          />
          <div className="pf-shade" aria-hidden />
        </div>

        {!isAd && (item.zone || item.pinned || item.is_test) && (
          <div className="pf-tags pf-tags-top">
            {item.pinned && <span className="pf-tag pl-glass"><Icon name="pin" size={13} /> Pinned</span>}
            {item.zone && <span className="pf-tag pl-glass">{ZONE_LABEL[item.zone]}</span>}
            {item.is_test && <span className="pl-test pf-test">test data</span>}
          </div>
        )}

        <div className="pf-rail pl-glass" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`pf-vote ${voted ? 'is-voted' : ''}`}
            onClick={vote}
            aria-label={voted ? 'Voted' : 'Vote'}
            aria-pressed={voted}
          >
            <span className="pf-vote-icon"><Icon name="flame" size={27} filled /></span>
            <span className="pf-vote-label" aria-hidden>{voted ? 'Voted' : 'Vote'}</span>
          </button>
          <span className="pf-rail-line" aria-hidden />
          <button
            type="button"
            className="pf-mute"
            onClick={toggleMute}
            aria-label={muted ? 'Sound is off. Tap for sound' : 'Sound is on. Tap to mute'}
          >
            <Icon name={muted ? 'sound-off' : 'sound-on'} size={20} />
          </button>
        </div>

        <div className="pf-info pl-glass">
          {isAd ? (
            <>
              <div className="pf-tags">
                <span className={`pl-emo ${adEmotion ? `pl-emo-${adEmotion}` : ''}`}>
                  Ad{item.variant ? ` · variant ${item.variant}` : ''}
                </span>
                <span className="pf-tag pf-tag-line">Auto-edited</span>
                {item.pinned && <span className="pf-tag pf-tag-line"><Icon name="pin" size={13} /> Pinned</span>}
                {item.is_test && <span className="pl-test">test data</span>}
              </div>
              <b className="pf-ad-title">
                {item.hook_emotion ? EMOTION_TITLE[item.hook_emotion] : item.variant ? `Variant ${item.variant}` : 'Ad'}
              </b>
              <p className="pf-ad-text">
                Cut automatically from the crowd's clips. Vote for the opening you'd watch to the end.
              </p>
              {item.variant && (
                <div className="pf-variants" role="img" aria-label={`Variant ${item.variant} of 3`}>
                  {(['A', 'B', 'C'] as const).map((v) => (
                    <span
                      key={v}
                      className={`pf-variant pf-variant-${VARIANT_EMOTION[v]} ${v === item.variant ? 'is-on' : ''}`}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="pf-clip-row">
                {item.handle && (
                  <div className="pf-by">
                    <small>shot by</small>
                    <b>{item.handle}</b>
                  </div>
                )}
                {score !== null && (
                  <div className="pf-score" aria-label={`Energy ${score} out of 100`}>
                    <b>{score}</b>
                    <small>Energy</small>
                  </div>
                )}
              </div>
              {score !== null && (
                <span className="pf-meter" aria-hidden>
                  <span style={{ width: `${score}%` }} />
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {toast && (
        <Toast key={toast.n} onDone={() => setToast(null)}>
          {toast.text}
        </Toast>
      )}
    </section>
  )
}
