import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Icon, Toast } from '../feed/ui'
import { getClipRanking, type ScoreRow } from '../clasament/api'
import { reasonText, type Quality } from './quality'
import './admin.css'

type Moment = { start_s: number; end_s: number; score: number; emotion: string }
type Clip = {
  id: string; source: string; code: string | null; handle: string | null; zone: string | null
  consent: boolean
  proxy_url: string | null; thumb_url: string | null; duration_s: number | null
  e_score: number | null; moments: Moment[] | null; status: string
  approved: boolean; hidden: boolean; pinned: boolean; is_test: boolean; created_at: string
  quality?: Quality | null
}
type Flag = 'approved' | 'hidden' | 'pinned'

const TABS = {
  pending: { label: 'To review', f: (c: Clip) => c.status === 'ready' && !c.approved && !c.hidden },
  approved: { label: 'Approved', f: (c: Clip) => c.approved && !c.hidden },
  ranking: { label: 'Ranking', f: (c: Clip) => c.status === 'ready' && c.approved && !c.hidden },
  hidden: { label: 'Hidden', f: (c: Clip) => c.hidden },
  all: { label: 'All', f: () => true },
} as const
type Tab = keyof typeof TABS
type Ranked = ScoreRow & { place: number }

// Display labels only. DB values stay as in PLAN.md.
const ZONES: Record<string, string> = {
  main_stage: 'Main stage', cafenea: 'Café', distractie: 'Fun zone', plaja: 'Beach', camping: 'Camping',
}
const EMOTIONS: Record<string, string> = { explozie: 'explosion', energie: 'energy', atmosfera: 'atmosphere' }
const SOURCES: Record<string, string> = { telefon: 'phone', camera: 'festival camera' }
const STATUSES: Record<string, string> = { uploaded: 'Uploaded', processing: 'Processing', ready: 'Ready', failed: 'Failed' }
const KEYS: Record<string, Flag> = { a: 'approved', h: 'hidden', p: 'pinned' }

const zoneLabel = (z: string | null) => (z ? ZONES[z] ?? z : null)
const emoLabel = (e: string) => EMOTIONS[e] ?? e
const score = (c: Clip) => (c.e_score == null ? '–' : String(Math.round(c.e_score * 100)))
const pct = (x: number) => Math.round(x * 100)
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString('en-GB')
}

function toastText(k: Flag, v: boolean) {
  if (k === 'approved') return v ? 'Approved' : 'Approval removed'
  if (k === 'hidden') return v ? 'Hidden' : 'Visible again'
  return v ? 'Pinned' : 'Unpinned'
}

// The team also sees hidden and waiting clips, so for the team clip_scores measures votes against those too.
// Measure them against the ranked clips only, so place and score match what the public sees.
function asPublic(rows: ScoreRow[]) {
  const mf = Math.max(1, ...rows.map((r) => r.votes_festival))
  const mh = Math.max(1, ...rows.map((r) => r.votes_home))
  return rows
    .map((r) => {
      const v = (0.6 * r.votes_festival) / mf + (0.4 * r.votes_home) / mh
      return { ...r, v, scor: 0.4 * v + 0.3 * (r.e ?? 0) + 0.3 * r.r }
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.scor - a.scor)
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const votesText = (r: ScoreRow) => `${plural(r.votes_festival + r.votes_home, 'vote')} · ${plural(r.views, 'view')}`

export default function Admin() {
  const [clips, setClips] = useState<Clip[]>([])
  const [ranks, setRanks] = useState<Map<string, Ranked>>(new Map())
  const [rankErr, setRankErr] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [tab, setTab] = useState<Tab>('pending')
  const [err, setErr] = useState('')
  const [playing, setPlaying] = useState<string | null>(null)
  const [muted, setMuted] = useState(true)
  const [selId, setSelId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null)
  const detailRef = useRef<HTMLElement>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('clips').select('*').order('created_at', { ascending: false })
    if (error) setErr('Could not load the clips: ' + error.message)
    else { setClips(data as Clip[]); setErr('') }
    setLoaded(true)
    // Same order as the public ranking. If it fails, moderation keeps working.
    try {
      const rows = asPublic(await getClipRanking())
      setRanks(new Map(rows.map((x, i) => [x.id, { ...x, place: i + 1 }])))
      setRankErr(false)
    } catch { setRankErr(true) }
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
    if (error) { set(!v); setErr('Not saved: ' + error.message); return false }
    return true
  }

  const list = clips.filter(TABS[tab].f)
  const ranking = tab === 'ranking'
  const place = (c: Clip) => ranks.get(c.id)?.place ?? Infinity // just approved: last, until the next refresh
  if (ranking) list.sort((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b)))
  const sel = list.find((c) => c.id === selId) ?? list[0] ?? null

  // Act on a clip: if it leaves the current tab, select its neighbour so the next one is ready.
  async function act(c: Clip, k: Flag) {
    const v = !c[k]
    if (!TABS[tab].f({ ...c, [k]: v })) {
      const i = list.findIndex((x) => x.id === c.id)
      setSelId((list[i + 1] ?? list[i - 1])?.id ?? null)
    }
    if (await toggle(c, k)) setToast((t) => ({ text: toastText(k, v), n: (t?.n ?? 0) + 1 }))
  }

  // Keyboard: A approve, H hide, P pin, on the selected clip. Ignored while typing.
  const actRef = useRef(act)
  actRef.current = act
  useEffect(() => {
    if (!sel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      const k = KEYS[e.key.toLowerCase()]
      if (!k || (k === 'approved' && sel.status !== 'ready')) return
      e.preventDefault()
      actRef.current(sel, k)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel])

  function pick(c: Clip) {
    setSelId(c.id)
    if (window.matchMedia('(max-width: 900px)').matches) {
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      detailRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
    }
  }

  return (
    <main className="adm">
      <h1 className="adm-sr">Moderation</h1>
      {toast && <Toast key={toast.n} onDone={() => setToast(null)}>{toast.text}</Toast>}

      <div className="adm-list pl-glass">
        <div className="adm-seg" role="group" aria-label="Filter clips">
          {(Object.keys(TABS) as Tab[]).map((k) => (
            <button key={k} type="button" className={k === tab ? 'is-on' : ''} aria-pressed={k === tab} onClick={() => setTab(k)}>
              {TABS[k].label} <span className="adm-seg-n">{clips.filter(TABS[k].f).length}</span>
            </button>
          ))}
        </div>

        {err && <p className="err adm-err" role="alert">{err}</p>}
        {ranking && rankErr && <p className="err adm-err" role="alert">Could not refresh the ranking. Trying again in 5 s.</p>}

        {list.length > 0 ? (
          <ul className="adm-rows">
            {list.map((c) => {
              const m = c.moments?.[0]
              const on = sel?.id === c.id
              const rk = ranks.get(c.id)
              const sub = ranking ? (rk ? votesText(rk) : 'Waiting for a score') : [zoneLabel(c.zone) ?? SOURCES[c.source] ?? c.source, m && emoLabel(m.emotion)].filter(Boolean).join(' · ')
              return (
                <li key={c.id}>
                  <button type="button" className={'adm-row' + (ranking ? ' adm-row-ranked' : '') + (on ? ' is-on' : '')} aria-current={on ? 'true' : undefined} onClick={() => pick(c)}>
                    {ranking && <b className="adm-place" aria-label={rk ? 'Place ' + rk.place : 'No place yet'}>{rk?.place ?? '–'}</b>}
                    <span className="adm-thumb">
                      {c.thumb_url && <img src={c.thumb_url} alt="" loading="lazy" />}
                      {m && <i className={'adm-dot adm-dot-' + m.emotion} />}
                    </span>
                    <span className="adm-row-text">
                      <b>{c.handle || '(no handle)'}</b>
                      <small>{sub}</small>
                      {(c.status !== 'ready' || c.pinned || c.is_test) && (
                        <span className="adm-row-tags">
                          {c.status !== 'ready' && <span className={'adm-status adm-status-' + c.status}>{STATUSES[c.status] ?? c.status}</span>}
                          {c.pinned && <span className="adm-pinned"><Icon name="pin" size={12} /> Pinned</span>}
                          {c.is_test && <span className="pl-test">Test data</span>}
                        </span>
                      )}
                    </span>
                    {ranking
                      ? <b className="adm-row-score" aria-label={'Score ' + (rk ? pct(rk.scor) : 'not ready')}>{rk ? pct(rk.scor) : '–'}</b>
                      : <b className="adm-row-score" aria-label={'Energy ' + score(c)}>{score(c)}</b>}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="adm-empty">{loaded ? 'Nothing here. New clips show up within 5 s.' : 'Loading clips…'}</p>
        )}

        <small className="adm-foot">{ranking ? 'Pinned, then best score · refreshes every 5 s' : 'Newest first · refreshes every 5 s'}</small>
      </div>

      <section ref={detailRef} className="adm-detail pl-glass" aria-label="Selected clip">
        {sel ? <Detail key={sel.id} c={sel} rank={TABS.ranking.f(sel) ? ranks.get(sel.id) : undefined} total={ranks.size} playing={playing === sel.id} muted={muted}
          onPlay={() => setPlaying(sel.id)} onMute={setMuted} onAct={(k) => act(sel, k)} />
          : <p className="adm-empty">Select a clip from the list.</p>}
      </section>
    </main>
  )
}

function Detail({ c, rank, total, playing, muted, onPlay, onMute, onAct }: {
  c: Clip; rank?: Ranked; total: number; playing: boolean; muted: boolean; onPlay: () => void; onMute: (m: boolean) => void; onAct: (k: Flag) => void
}) {
  const m = c.moments?.[0]
  const done = c.status === 'ready'
  const d = c.duration_s
  const bar = m && d ? {
    left: Math.max(0, Math.min(100, (m.start_s / d) * 100)),
    width: Math.max(1, Math.min(100, ((m.end_s - m.start_s) / d) * 100)),
  } : null
  const meta = [zoneLabel(c.zone), SOURCES[c.source] ?? c.source, d != null && `${Math.round(d)} s`, ago(c.created_at)]
    .filter(Boolean).join(' · ')

  return (
    <div className="adm-det">
      <div className="adm-media-col">
        <div className="adm-media">
          {playing && c.proxy_url ? (
            <>
              {/* the native mute in controls changes the video directly; keep our button in step */}
              <video src={c.proxy_url} controls autoPlay playsInline muted={muted}
                onVolumeChange={(e) => onMute(e.currentTarget.muted)} />
              <button type="button" className="pl-iconbtn adm-mute" onClick={() => onMute(!muted)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
                <Icon name={muted ? 'sound-off' : 'sound-on'} size={18} />
              </button>
            </>
          ) : (
            <>
              {c.thumb_url && <img src={c.thumb_url} alt="" />}
              {c.proxy_url ? (
                <button type="button" className="adm-play" onClick={onPlay} aria-label="Play clip">
                  <Icon name="play" size={26} filled />
                </button>
              ) : (
                <span className="adm-novideo">Video not ready yet</span>
              )}
            </>
          )}
        </div>
        {bar && m && (
          <div className="adm-moment">
            <div className="adm-bar" aria-hidden>
              <i className={'adm-bar-' + m.emotion} style={{ left: bar.left + '%', width: bar.width + '%' }} />
            </div>
            <small>Chosen moment {mmss(m.start_s)}–{mmss(m.end_s)}</small>
          </div>
        )}
      </div>

      <div className="adm-info">
        <div>
          <small className="adm-meta">{meta}</small>
          <h2 className="adm-handle">{c.handle || '(no handle)'}</h2>
          {(c.is_test || !done || c.pinned) && (
            <div className="adm-row-tags">
              {!done && <span className={'adm-status adm-status-' + c.status}>{STATUSES[c.status] ?? c.status}</span>}
              {c.pinned && <span className="adm-pinned"><Icon name="pin" size={12} /> Pinned</span>}
              {c.is_test && <span className="pl-test">Test data</span>}
            </div>
          )}
        </div>

        <div className="adm-energy">
          <b>{score(c)}</b>
          <span>energy{m && <> · {emoLabel(m.emotion)} at {mmss(m.start_s)}–{mmss(m.end_s)}</>}</span>
        </div>

        {rank && <RankBox r={rank} total={total} />}

        <ul className="adm-check">
          {c.source === 'telefon' && (
            <>
              <li className={c.consent ? 'ok' : 'warn'}>
                <Icon name={c.consent ? 'check' : 'close'} size={16} />
                {c.consent ? 'Consent ticked at upload' : 'No consent recorded'}
              </li>
              <li className={c.code ? 'ok' : 'warn'}>
                <Icon name={c.code ? 'check' : 'close'} size={16} />
                {c.code ? 'Valid festival code' : 'No festival code'}
              </li>
            </>
          )}
          {c.source === 'camera' && (
            <li className="ok"><Icon name="check" size={16} />Festival camera footage</li>
          )}
          {c.quality && (
            <li className={c.quality.ok ? 'ok' : 'warn'}>
              <Icon name={c.quality.ok ? 'check' : 'close'} size={16} />
              {c.quality.ok ? 'Passed the quality check: can go into ads'
                : 'Left out of ads: ' + c.quality.reasons.map(reasonText).join(' · ')}
            </li>
          )}
          <li><Icon name="eye" size={16} />Your check: no close-up faces without consent, nothing offensive, sound is fine</li>
        </ul>

        <div className="adm-actions">
          {done ? (
            <button type="button" className={'pl-btn adm-act-main' + (c.approved ? ' pl-btn-ghost' : '')} onClick={() => onAct('approved')} aria-keyshortcuts="A">
              <Icon name={c.approved ? 'close' : 'check'} size={18} />
              {c.approved ? 'Remove approval' : 'Approve'}<kbd>A</kbd>
            </button>
          ) : (
            <p className="adm-wait">Approve becomes available when the analysis is ready.</p>
          )}
          <button type="button" className="pl-btn pl-btn-ghost" onClick={() => onAct('hidden')} aria-keyshortcuts="H">
            <Icon name={c.hidden ? 'eye' : 'eye-off'} size={18} />
            {c.hidden ? 'Show' : 'Hide'}<kbd>H</kbd>
          </button>
          <button type="button" className="pl-btn pl-btn-ghost" onClick={() => onAct('pinned')} aria-keyshortcuts="P">
            <Icon name="pin" size={18} />
            {c.pinned ? 'Unpin' : 'Pin'}<kbd>P</kbd>
          </button>
        </div>
      </div>
    </div>
  )
}

// Where the clip stands and why: score = 40% votes + 30% energy + 30% attention (PLAN.md).
function RankBox({ r, total }: { r: Ranked; total: number }) {
  const parts = [
    { label: 'Votes', weight: 40, x: r.v, note: `${r.votes_festival} festival · ${r.votes_home} home` },
    { label: 'Energy', weight: 30, x: r.e ?? 0, note: 'from the analysis' },
    { label: 'Attention', weight: 30, x: r.r, note: `watched 3 s or more · ${plural(r.views, 'view')}` },
  ]
  return (
    <div className="adm-rank">
      <div className="adm-rank-head">
        <b>#{r.place}</b>
        <span>of {total} in the ranking{r.pinned && ' · pinned to the top'}</span>
        <strong>{pct(r.scor)}<small> score</small></strong>
      </div>
      <ul>
        {parts.map((p) => (
          <li key={p.label}>
            <span>{p.label} <small>{p.note}</small></span>
            <b>{Math.round(p.x * p.weight)}<small>/{p.weight}</small></b>
            <i aria-hidden><i style={{ width: Math.min(100, pct(p.x)) + '%' }} /></i>
          </li>
        ))}
      </ul>
    </div>
  )
}
