import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Backdrop, Icon, TabBar } from '../feed/ui'
import AbTest, { CampaignPicker, useCampaigns } from './AbTest'
import Ecran from './Ecran'
import { getAdRanking, getClipRanking, type ScoreRow } from './api'
import { useCrewView } from './useStaff'
import './clasament.css'

type Tab = 'clip' | 'ad'
const REFRESH_MS = 5000

const pct = (x: number) => `${Math.round(x * 100)}`

const TABS: { id: Tab; label: string }[] = [
  { id: 'clip', label: 'Clips' },
  { id: 'ad', label: 'Ads in the feed' },
]

function Bar({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="pc-bar" title={hint}>
      <span className="pc-bar-label">{label}</span>
      <span className="pc-bar-track" aria-hidden><span style={{ width: `${Math.min(1, value) * 100}%` }} /></span>
      <span className="pc-bar-val">{pct(value)}</span>
    </div>
  )
}

// Player peste pagină: clipul sau reclama din rând, cu sunet și controale. Esc, click pe fundal sau X închide.
function Player({ row, onClose }: { row: ScoreRow; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="pc-player" role="dialog" aria-modal="true" aria-label={row.title} onClick={onClose}>
      <div className="pc-player-box" onClick={(e) => e.stopPropagation()}>
        <video src={row.video_url ?? undefined} poster={row.thumb_url ?? undefined} controls autoPlay playsInline />
        <div className="pc-player-bar">
          <strong>{row.title}</strong>
          <button type="button" className="pc-player-x" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}

function Row({ row, place, onPlay }: { row: ScoreRow; place: number; onPlay: (r: ScoreRow) => void }) {
  return (
    <li className={`pc-row ${place === 1 ? 'pc-first' : ''}`}>
      <div className="pc-place">
        {row.pinned ? (
          <>
            <Icon name="pin" size={18} />
            <span className="pc-sr">Pinned</span>
          </>
        ) : (
          place
        )}
      </div>
      {row.video_url ? (
        <button type="button" className="pc-thumb pc-thumb-play" onClick={() => onPlay(row)} aria-label={`Play ${row.title}`}>
          {row.thumb_url ? (
            <img src={row.thumb_url} alt="" loading="lazy" />
          ) : (
            <video src={`${row.video_url}#t=0.5`} muted playsInline preload="metadata" />
          )}
          <span className="pc-play" aria-hidden><Icon name="play" size={16} filled /></span>
        </button>
      ) : (
        <div className="pc-thumb">{row.thumb_url && <img src={row.thumb_url} alt="" loading="lazy" />}</div>
      )}
      <div className="pc-body">
        <strong className="pc-name">{row.title}</strong>
        <div className="pc-sub">
          {row.emotion ? <span className={`pl-emo pl-emo-${row.emotion}`}>{row.subtitle}</span> : row.subtitle}
          {row.is_test && <span className="pl-test">test data</span>}
        </div>
        <div className="pc-bars">
          {row.kind === 'clip' && <Bar label="Votes" value={row.v} hint="Votes: 60% festival, 40% home" />}
          {row.e !== null && <Bar label="Energy" value={row.e} hint="Energy from the analysis" />}
          <Bar label="Attention" value={row.r} hint="How often it is watched for at least 3 s" />
        </div>
        <div className="pc-votes">
          {row.kind === 'clip' && (
            <>
              <span><Icon name="ticket" size={13} /> {row.votes_festival} festival</span>
              <span><Icon name="home" size={13} /> {row.votes_home} home</span>
            </>
          )}
          <span><Icon name="eye" size={13} /> {row.views} views</span>
        </div>
      </div>
      <div className="pc-score">
        <b>{pct(row.scor)}</b>
        <small>score</small>
      </div>
    </li>
  )
}

export default function Clasament() {
  const [params] = useSearchParams()
  if (params.has('ecran')) return <Ecran />
  return <Lista />
}

function Lista() {
  const staff = useCrewView()
  const [params] = useSearchParams()
  const [picked, setTab] = useState<Tab>(params.has('crew') ? 'ad' : 'clip')
  const tab: Tab = staff ? picked : 'clip' // clasamentul reclamelor e doar pentru echipă
  const [rows, setRows] = useState<ScoreRow[] | null>(null)
  const [error, setError] = useState(false)
  const [updated, setUpdated] = useState<Date | null>(null)
  const campaigns = useCampaigns(REFRESH_MS, staff)
  const [jobId, setJobId] = useState<string | null>(null)
  const [playing, setPlaying] = useState<ScoreRow | null>(null)
  const closePlayer = useCallback(() => setPlaying(null), [])
  const campaign = campaigns.data?.find((c) => c.job_id === jobId) ?? campaigns.data?.[0] ?? null
  // În tab-ul Reclame, lista arată doar variantele setului ales, ca A, B, C să nu se amestece între seturi.
  // Fără nicio reclamă publicată, lista e goală: reclamele nepublicate nu le vede nimeni, deci nu au rezultate.
  const shown = tab === 'ad' && rows ? (campaign ? rows.filter((r) => campaign.arms.some((a) => a.id === r.id)) : campaigns.data ? [] : null) : rows

  const load = useCallback(async (which: Tab) => {
    try {
      const data = which === 'clip' ? await getClipRanking() : await getAdRanking()
      setRows(data)
      setError(false)
      setUpdated(new Date())
    } catch {
      setError(true)
    }
  }, [])

  // Clasamentul se actualizează singur: după un vot, se schimbă în câteva secunde.
  useEffect(() => {
    setRows(null)
    void load(tab)
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void load(tab)
    }, REFRESH_MS)
    return () => clearInterval(t)
  }, [tab, load])

  // Reclamele nu se votează: în tab-ul lor numărăm vizionările.
  const total = shown?.reduce((s, r) => s + (tab === 'ad' ? r.views : r.votes_festival + r.votes_home), 0)
  const unit = tab === 'ad' ? 'view' : 'vote'
  const anyTest = shown?.some((r) => r.is_test) ?? false

  // Tab-uri accesibile: săgețile stânga/dreapta mută selecția (WAI-ARIA tabs).
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const i = TABS.findIndex((t) => t.id === tab)
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
    setTab(TABS[next].id)
    document.getElementById(`pc-tab-${TABS[next].id}`)?.focus()
  }

  return (
    <main className="pl pc-root">
      <Backdrop />
      <TabBar />
      <header className="pc-header">
        <h1>Ranking</h1>
        <span className="pl-live pl-glass pc-live" aria-live="off">
          Live{total !== undefined ? ` · ${total} ${total === 1 ? unit : `${unit}s`}` : ''}
        </span>
      </header>

      {staff && <div className="pc-tabs pl-glass" role="tablist" aria-label="Ranking type">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`pc-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="pc-panel"
            tabIndex={tab === t.id ? 0 : -1}
            className={tab === t.id ? 'is-on' : ''}
            onClick={() => setTab(t.id)}
            onKeyDown={onTabKey}
          >
            {t.label}
          </button>
        ))}
      </div>}

      <div id="pc-panel" role={staff ? 'tabpanel' : undefined} aria-labelledby={staff ? `pc-tab-${tab}` : undefined} className="pc-panel">
        {tab === 'ad' && campaign && (
          <>
            <CampaignPicker campaigns={campaigns.data ?? []} value={campaign.job_id} onChange={setJobId} />
            <AbTest campaign={campaign} />
          </>
        )}

        {error && <p className="err">Could not load the ranking. Retrying automatically.</p>}
        {!error && rows === null && <p className="pc-empty">Loading…</p>}
        {tab === 'clip' && rows?.length === 0 && <p className="pc-empty">No approved clips yet.</p>}
        {tab === 'ad' && campaigns.data && !campaign && (
          <section className="pl-glass pc-howads">
            <h2>No ad is in the feed yet</h2>
            <p>
              Ads are not voted on. Once you publish an ad set, the feed shows A, B and C to the crowd and counts who keeps
              watching for at least 3 seconds. The opening that holds people best wins, and it shows up here live.
            </p>
            <Link className="pl-btn" to="/studio">Make and publish ads <Icon name="arrow-up-right" size={14} /></Link>
          </section>
        )}

        <ol className="pc-list">
          {shown?.map((row, i) => <Row key={row.id} row={row} place={i + 1} onPlay={setPlaying} />)}
        </ol>

        <p className="pc-note">
          {anyTest && 'Sample data · '}
          {tab === 'clip' ? 'Clip score = 40% votes + 30% energy + 30% attention' : 'Ad score = attention (watched for at least 3 s). Ads are not voted on'}
          {updated && ` · updated ${updated.toLocaleTimeString('en-GB')}`}
        </p>
      </div>

      {playing && <Player row={playing} onClose={closePlayer} />}

      <footer className="pc-foot">
        <Link className="pc-tv" to={staff ? '/clasament?ecran=1&crew=1' : '/clasament?ecran=1'}>Projector view <Icon name="arrow-up-right" size={14} /></Link>
        <Link className="pc-tv" to="/studio">Crew: Studio <Icon name="arrow-up-right" size={14} /></Link>
      </footer>
    </main>
  )
}
