import { useCallback, useEffect, useRef, useState } from 'react'
import { getFeed, getSavedCode, saveCode } from './api'
import CodeSheet from './CodeSheet'
import FeedCard from './FeedCard'
import type { FeedItem } from './types'
import { JuryGate } from './jury'
import { Backdrop, Icon, Logo, TabBar } from './ui'
import './feed.css'

const REFRESH_MS = 15000
const keyOf = (i: FeedItem) => `${i.item_type}:${i.id}`
const isMockItem = (i: FeedItem) => i.id.includes('-test')
// Header shows only part of the saved code: K7MX··QP.
const maskCode = (c: string) => (c.length > 6 ? `${c.slice(0, 4)}··${c.slice(-2)}` : c)

function mergeFeed(prev: FeedItem[] | null, fresh: FeedItem[], active: number): FeedItem[] {
  if (!prev || prev.length === 0) return fresh
  // Primele date reale înlocuiesc datele de test.
  if (prev.every(isMockItem) && !fresh.every(isMockItem)) return fresh
  const freshKeys = new Set(fresh.map(keyOf))
  const activeKey = prev[active] ? keyOf(prev[active]) : null
  // Nu scoatem nimic de deasupra clipului curent, ca ecranul să nu sară.
  const kept = prev.filter((i, idx) => idx <= active || freshKeys.has(keyOf(i)))
  const known = new Set(prev.map(keyOf))
  const added = fresh.filter((i) => !known.has(keyOf(i)))
  if (added.length === 0 && kept.length === prev.length) return prev
  const at = activeKey ? kept.findIndex((i) => keyOf(i) === activeKey) + 1 : 0
  return [...kept.slice(0, at), ...added, ...kept.slice(at)]
}

export default function FeedPage() {
  const [items, setItems] = useState<FeedItem[] | null>(null)
  const [error, setError] = useState(false)
  const [active, setActive] = useState(0)
  const [muted, setMuted] = useState(true) // browserele pornesc video doar fără sunet
  const [code, setCode] = useState<string | null>(() => getSavedCode())
  const [sheetOpen, setSheetOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const ambientRef = useRef<HTMLCanvasElement>(null)
  const activeVideo = useRef<HTMLVideoElement | null>(null)
  const onActiveVideo = useCallback((v: HTMLVideoElement) => {
    activeVideo.current = v
  }, [])

  // Lumina clipului pe tot ecranul, și în spatele barelor de sticlă: cadrul curent, micșorat la 32x32 și estompat din CSS.
  // Fiecare desen se amestecă 30% peste cel vechi, deci trecerea de la un clip la altul e lină.
  // Canvasul doar se afișează (nu i se citesc pixelii), deci merge și cu video de pe alt domeniu.
  useEffect(() => {
    const c = ambientRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    let first = true
    const t = window.setInterval(() => {
      const v = activeVideo.current
      if (!v || v.readyState < 2 || document.visibilityState !== 'visible') return
      ctx.globalAlpha = first ? 1 : 0.3
      try {
        ctx.drawImage(v, 0, 0, c.width, c.height)
      } catch {
        return
      }
      if (first) {
        c.classList.add('is-on')
        first = false
      }
    }, 200)
    return () => window.clearInterval(t)
  }, [])
  // Stable, so the Sheet does not re-run its focus effect on every feed refresh.
  const closeSheet = useCallback(() => setSheetOpen(false), [])

  const activeRef = useRef(0)
  activeRef.current = active

  useEffect(() => {
    getFeed().then(setItems).catch(() => setError(true))
  }, [])

  // Clipurile aprobate între timp apar imediat după cel la care te uiți; cele ascunse din /admin dispar.
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const fresh = await getFeed()
        setItems((prev) => mergeFeed(prev, fresh, activeRef.current))
      } catch {
        // rețeaua revine; încercăm la următorul tic
      }
    }, REFRESH_MS)
    return () => clearInterval(t)
  }, [])

  // Clipul activ = cel care ocupă cel puțin 60% din ecran.
  useEffect(() => {
    const list = listRef.current
    if (!list || !items) return
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index))
        }
      },
      { root: list, threshold: 0.6 },
    )
    list.querySelectorAll('[data-index]').forEach((el) => obs.observe(el))
    return () => obs.disconnect()
  }, [items])

  function handleSaveCode(c: string | null) {
    saveCode(c)
    setCode(c ? c.toUpperCase() : null)
    setSheetOpen(false)
  }

  return (
    <>
      <div className="pl pf-root">
        <Backdrop />
        <canvas className="pf-ambient" ref={ambientRef} width={32} height={32} aria-hidden />
        <header className="pf-header pl-glass">
          <Logo />
          <button
            type="button"
            className={`pf-code-btn ${code ? 'has-code' : ''}`}
            onClick={() => setSheetOpen(true)}
            aria-label={code ? 'Festival code saved. Change it' : 'Festival code?'}
          >
            <Icon name="ticket" size={15} />
            {code ? maskCode(code) : 'Festival code?'}
          </button>
        </header>

        <div className="pf-list" ref={listRef}>
          {error && <div className="pf-empty">Could not load the feed. Check your connection.</div>}
          {!error && items === null && (
            <div className="pf-empty">
              <Logo />
              Loading clips…
            </div>
          )}
          {items?.length === 0 && <div className="pf-empty">No approved clips yet.</div>}
          {items?.map((item, i) => (
            <div key={`${item.item_type}:${item.id}`} data-index={i} className="pf-slot">
              {Math.abs(i - active) <= 1 ? (
                <FeedCard
                  item={item}
                  active={i === active}
                  muted={muted}
                  code={code}
                  onToggleMute={() => setMuted((m) => !m)}
                  onNeedCode={() => setSheetOpen(true)}
                  onActiveVideo={onActiveVideo}
                />
              ) : (
                <div className="pf-card pf-placeholder" />
              )}
            </div>
          ))}
        </div>

      </div>
      {/* în afara .pf-root (position: fixed face un context de stivă propriu), ca z-index-ul barei să conteze */}
      <TabBar />
      <JuryGate />
      {/* outside .pf-root too, so the sheet covers the bottom bar */}
      {sheetOpen && <CodeSheet current={code} onSave={handleSaveCode} onClose={closeSheet} />}
    </>
  )
}
