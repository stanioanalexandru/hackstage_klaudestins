import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Backdrop, Icon, Logo, TabBar } from '../feed/ui'
import AbTest, { CampaignPicker, useCampaigns } from './AbTest'
import Ecran from './Ecran'
import { getAdRanking, getClipRanking, type ScoreRow } from './api'
import './clasament.css'

type Tab = 'clip' | 'ad'
const REFRESH_MS = 5000

const pct = (x: number) => `${Math.round(x * 100)}`

function Bar({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="pc-bar" title={hint}>
      <span className="pc-bar-label">{label}</span>
      <span className="pc-bar-track"><span style={{ width: `${Math.min(1, value) * 100}%` }} /></span>
      <span className="pc-bar-val">{pct(value)}</span>
    </div>
  )
}

function Row({ row, place }: { row: ScoreRow; place: number }) {
  return (
    <li className={`pc-row ${place <= 3 ? `pc-top pc-top-${place}` : ''}`}>
      <div className="pc-place">{row.pinned ? <Icon name="pin" size={20} /> : place}</div>
      <div className="pc-thumb">
        {row.thumb_url ? (
          <img src={row.thumb_url} alt="" loading="lazy" />
        ) : row.video_url ? (
          <video src={`${row.video_url}#t=0.5`} muted playsInline preload="metadata" />
        ) : null}
      </div>
      <div className="pc-body">
        <div className="pc-head">
          <strong>{row.title}</strong>
          <span className="pc-score">{pct(row.scor)}</span>
        </div>
        <div className="pc-sub">
          {row.subtitle}
          {row.is_test && <span className="pl-test">date de test</span>}
        </div>
        <div className="pc-bars">
          <Bar label="V" value={row.v} hint="Voturi: 60% festival, 40% acasă" />
          {row.e !== null && <Bar label="E" value={row.e} hint="Energia din analiză" />}
          <Bar label="R" value={row.r} hint="Cât de des e privit cel puțin 3 s" />
        </div>
        <div className="pc-votes">
          <span><Icon name="ticket" size={13} /> {row.votes_festival} festival</span>
          <span><Icon name="home" size={13} /> {row.votes_home} acasă</span>
          <span><Icon name="eye" size={13} /> {row.views} afișări</span>
        </div>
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
  const [tab, setTab] = useState<Tab>('clip')
  const [rows, setRows] = useState<ScoreRow[] | null>(null)
  const [error, setError] = useState(false)
  const [updated, setUpdated] = useState<Date | null>(null)
  const campaigns = useCampaigns(REFRESH_MS)
  const [jobId, setJobId] = useState<string | null>(null)
  const campaign = campaigns.data?.find((c) => c.job_id === jobId) ?? campaigns.data?.[0] ?? null
  // În tab-ul Reclame, lista arată doar variantele setului ales, ca A, B, C să nu se amestece între seturi.
  const shown = tab === 'ad' && campaign && rows ? rows.filter((r) => campaign.arms.some((a) => a.id === r.id)) : rows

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

  return (
    <main className="pl pc-root">
      <Backdrop />
      <TabBar />
      <div className="pc-top-bar">
        <Logo />
      </div>
      <span className="pl-eyebrow">Live, din voturi și energie</span>
      <h1>Clasament</h1>
      <p className="pc-sub-title">
        Scor clip = 40% voturi + 30% energie + 30% atenție. Scor reclamă = 60% voturi + 40% atenție.
      </p>

      <div className="pc-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'clip'} className={tab === 'clip' ? 'is-on' : ''} onClick={() => setTab('clip')}>
          Clipuri
        </button>
        <button role="tab" aria-selected={tab === 'ad'} className={tab === 'ad' ? 'is-on' : ''} onClick={() => setTab('ad')}>
          Reclame
        </button>
      </div>

      {tab === 'ad' && campaign && (
        <>
          <CampaignPicker campaigns={campaigns.data ?? []} value={campaign.job_id} onChange={setJobId} />
          <AbTest campaign={campaign} />
        </>
      )}

      {error && <p className="err">Nu am putut încărca clasamentul. Reîncerc automat.</p>}
      {!error && rows === null && <p className="pc-empty">Se încarcă…</p>}
      {rows?.length === 0 && (
        <p className="pc-empty">{tab === 'clip' ? 'Încă nu sunt clipuri aprobate.' : 'Încă nu sunt reclame generate.'}</p>
      )}

      <ol className="pc-list">
        {shown?.map((row, i) => <Row key={row.id} row={row} place={i + 1} />)}
      </ol>

      {updated && <p className="pc-updated">Actualizat la {updated.toLocaleTimeString('ro-RO')}</p>}
      <footer className="pc-foot">
        <Link className="pc-tv" to="/clasament?ecran=1">Ecran mare pentru proiector <Icon name="arrow-up-right" size={14} /></Link>
        <Link className="pc-tv" to="/studio">Echipa festivalului: Studio <Icon name="arrow-up-right" size={14} /></Link>
      </footer>
    </main>
  )
}
