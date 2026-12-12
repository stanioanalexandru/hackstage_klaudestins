import { useEffect, useRef, useState } from 'react'
import { getFeed, getSavedCode, saveCode } from './api'
import CodeSheet from './CodeSheet'
import FeedCard from './FeedCard'
import type { FeedItem } from './types'
import './feed.css'

export default function FeedPage() {
  const [items, setItems] = useState<FeedItem[] | null>(null)
  const [error, setError] = useState(false)
  const [active, setActive] = useState(0)
  const [muted, setMuted] = useState(true) // browserele pornesc video doar fără sunet
  const [code, setCode] = useState<string | null>(() => getSavedCode())
  const [sheetOpen, setSheetOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    getFeed().then(setItems).catch(() => setError(true))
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
    <div className="pf-root">
      <header className="pf-header">
        <span className="pf-logo">PULSE</span>
        <button className={`pf-code-btn ${code ? 'has-code' : ''}`} onClick={() => setSheetOpen(true)}>
          {code ? `🎟️ ${code}` : 'Ai cod de festival?'}
        </button>
      </header>

      <div className="pf-list" ref={listRef}>
        {error && <div className="pf-empty">Nu am putut încărca feed-ul. Verifică rețeaua.</div>}
        {!error && items === null && <div className="pf-empty">Se încarcă…</div>}
        {items?.length === 0 && <div className="pf-empty">Încă nu sunt clipuri aprobate.</div>}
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
              />
            ) : (
              <div className="pf-card pf-placeholder" />
            )}
          </div>
        ))}
      </div>

      {sheetOpen && <CodeSheet current={code} onSave={handleSaveCode} onClose={() => setSheetOpen(false)} />}
    </div>
  )
}
