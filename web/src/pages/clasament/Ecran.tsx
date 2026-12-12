import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Backdrop, Icon, Logo } from '../feed/ui'
import AbTest, { useCampaigns } from './AbTest'
import { getAdRanking, getClipRanking, type ScoreRow } from './api'

// Clasamentul pentru proiector: /clasament?ecran=1. Rândurile își schimbă locul animat după fiecare vot.

const REFRESH_MS = 3000
const ROW_H = 92 // px, înălțimea unui rând; poziția = loc × ROW_H

function useRanking(load: () => Promise<ScoreRow[]>) {
  const [rows, setRows] = useState<ScoreRow[]>([])
  const [bumped, setBumped] = useState<Set<string>>(new Set())
  const prev = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    let stop = false
    async function tick() {
      try {
        const data = await load()
        if (stop) return
        // Rândurile al căror scor a crescut clipesc o dată.
        const up = new Set<string>()
        for (const r of data) {
          const before = prev.current.get(r.id)
          if (before !== undefined && r.scor > before + 1e-9) up.add(r.id)
        }
        prev.current = new Map(data.map((r) => [r.id, r.scor]))
        setRows(data)
        setBumped(up)
      } catch {
        // rețeaua revine; încercăm din nou la următorul tic
      }
    }
    void tick()
    const t = setInterval(tick, REFRESH_MS)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [load])

  return { rows, bumped }
}

function Board({ title, rows, bumped, limit }: { title: string; rows: ScoreRow[]; bumped: Set<string>; limit: number }) {
  const top = rows.slice(0, limit)
  return (
    <section className="pe-board">
      <h2>{title}</h2>
      <div className="pe-rows" style={{ height: limit * ROW_H }}>
        {top.map((r, i) => (
          <div
            key={r.id}
            className={`pe-row ${i === 0 ? 'pe-first' : ''} ${bumped.has(r.id) ? 'pe-bump' : ''}`}
            style={{ transform: `translateY(${i * ROW_H}px)` }}
          >
            <span className="pe-place">{i + 1}</span>
            <span className="pe-thumb">
              {r.thumb_url ? <img src={r.thumb_url} alt="" /> : r.video_url ? <video src={`${r.video_url}#t=0.5`} muted playsInline preload="metadata" /> : null}
            </span>
            <span className="pe-name">
              <strong>{r.title}</strong>
              <small>
                {r.subtitle}
                {r.is_test ? ' · test' : ''}
              </small>
            </span>
            <span className="pe-votes">
              <span><Icon name="ticket" size={17} /> {r.votes_festival}</span>
              <span><Icon name="home" size={17} /> {r.votes_home}</span>
            </span>
            <span className="pe-score">{Math.round(r.scor * 100)}</span>
          </div>
        ))}
        {top.length === 0 && <p className="pe-empty">Se adună voturile…</p>}
      </div>
    </section>
  )
}

export default function Ecran() {
  const clips = useRanking(getClipRanking)
  const ads = useRanking(getAdRanking)
  const campaigns = useCampaigns(REFRESH_MS)
  const latest = campaigns.data?.[0]
  const totalVotes = [...clips.rows, ...ads.rows].reduce((s, r) => s + r.votes_festival + r.votes_home, 0)

  return (
    <div className="pl pe-root">
      <Backdrop />
      <header className="pe-header">
        <Logo />
        <span className="pe-live"><i /> LIVE · <b>{totalVotes}</b> voturi</span>
        <Link to="/clasament" className="pe-exit">ieși</Link>
      </header>
      <div className="pe-grid">
        <Board title="Clipurile publicului" rows={clips.rows} bumped={clips.bumped} limit={6} />
        <section className="pe-board">
          <h2>Ce început de reclamă câștigă</h2>
          {latest ? <AbTest campaign={latest} big /> : <p className="pe-empty">Se adună voturile…</p>}
        </section>
      </div>
    </div>
  )
}
