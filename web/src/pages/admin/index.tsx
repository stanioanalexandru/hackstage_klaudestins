import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import './admin.css'

type Moment = { start_s: number; end_s: number; score: number; emotion: string }
type Clip = {
  id: string; source: string; code: string | null; handle: string | null; zone: string | null
  proxy_url: string | null; thumb_url: string | null; duration_s: number | null
  e_score: number | null; moments: Moment[] | null; status: string
  approved: boolean; hidden: boolean; pinned: boolean; is_test: boolean; created_at: string
}
type Flag = 'approved' | 'hidden' | 'pinned'

const TABS = {
  pending: { label: 'De aprobat', f: (c: Clip) => c.status === 'ready' && !c.approved && !c.hidden },
  approved: { label: 'Aprobate', f: (c: Clip) => c.approved && !c.hidden },
  hidden: { label: 'Ascunse', f: (c: Clip) => c.hidden },
  all: { label: 'Toate', f: () => true },
} as const
type Tab = keyof typeof TABS

export default function Admin() {
  const [clips, setClips] = useState<Clip[]>([])
  const [tab, setTab] = useState<Tab>('pending')
  const [err, setErr] = useState('')
  const [playing, setPlaying] = useState<string | null>(null)
  const [muted, setMuted] = useState(true)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('clips').select('*').order('created_at', { ascending: false })
    if (error) setErr('Nu pot încărca clipurile: ' + error.message)
    else { setClips(data as Clip[]); setErr('') }
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [load])

  async function toggle(c: Clip, k: Flag) {
    const v = !c[k]
    const set = (val: boolean) => setClips((l) => l.map((x) => (x.id === c.id ? { ...x, [k]: val } : x)))
    set(v)
    const { error } = await supabase.from('clips').update({ [k]: v }).eq('id', c.id)
    if (error) { set(!v); setErr('Nu s-a salvat: ' + error.message) }
  }

  return (
    <main className="adm">
      <h1>Admin</h1>
      <div className="adm-tabs">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <button key={k} className={k === tab ? 'on' : ''} onClick={() => setTab(k)}>
            {TABS[k].label} ({clips.filter(TABS[k].f).length})
          </button>
        ))}
      </div>
      {err && <div className="adm-err">{err}</div>}
      <div className="adm-list">
        {clips.filter(TABS[tab].f).map((c) => {
          const m = c.moments?.[0]
          const done = c.status === 'ready'
          return (
            <div className="adm-card" key={c.id}>
              <div className="adm-media">
                {playing === c.id && c.proxy_url ? (
                  <video src={c.proxy_url} controls autoPlay playsInline muted={muted} />
                ) : (
                  <img src={c.thumb_url ?? ''} alt="" onClick={() => c.proxy_url && setPlaying(c.id)} />
                )}
              </div>
              <div className="adm-info">
                <div className="adm-row">
                  <strong>{c.handle || '(fără handle)'}</strong>
                  {c.zone && <span>{c.zone}</span>}
                  <span>{c.source}</span>
                  <span className={'adm-badge ' + c.status}>{c.status}</span>
                  {c.is_test && <span className="adm-badge test">TEST</span>}
                </div>
                <div className="adm-row">
                  <span>Scor: {c.e_score == null ? '–' : Math.round(c.e_score * 100) + '%'}</span>
                  {c.duration_s != null && <span>{Math.round(c.duration_s)} s</span>}
                </div>
                {m && (
                  <div className="adm-row">
                    <span>{m.start_s}–{m.end_s} s</span>
                    <span className={'adm-badge ' + m.emotion}>{m.emotion}</span>
                  </div>
                )}
                <div className="adm-row adm-btns">
                  {done && (
                    <button className={c.approved ? '' : 'ok'} onClick={() => toggle(c, 'approved')}>
                      {c.approved ? 'Retrage aprobarea' : 'Aprobă'}
                    </button>
                  )}
                  <button onClick={() => toggle(c, 'hidden')}>{c.hidden ? 'Arată' : 'Ascunde'}</button>
                  <button onClick={() => toggle(c, 'pinned')}>{c.pinned ? 'Desfixează' : 'Fixează'}</button>
                  {playing === c.id && <button onClick={() => setMuted(!muted)}>{muted ? 'Cu sunet' : 'Fără sunet'}</button>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </main>
  )
}
