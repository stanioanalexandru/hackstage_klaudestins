import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { Icon } from '../feed/ui'
import { reasonText, type Quality } from './quality'
import './adsmaker.css'

// Ads (/admin/ads): the crew's ads page. Ads are not in the public feed; only the crew sees them.
// Tabs: Selected (approved, ready to download and use), Pending (nobody picked them yet, deleted after KEEP_DAYS)
// and Upload footage: a batch of festival footage goes through the quality gate in analiza/ (dark, out of focus,
// blown out or shaky is thrown out) and montaj/ edits the ads only from the moments that passed.
// DB values stay as in PLAN.md; only the labels are English.

type Clip = {
  id: string; status: 'uploaded' | 'processing' | 'ready' | 'failed'; hidden: boolean
  thumb_url: string | null; duration_s: number | null; moments: unknown[] | null; quality: Quality | null; created_at: string
}
type Batch = {
  id: string; song_id: string | null; zone: string | null; status: 'uploading' | 'analyzing' | 'queued' | 'failed'
  error: string | null; is_test: boolean; created_at: string; songs?: { title: string | null } | null
}
type PlanVariant = { by?: 'ai' | 'rule' | 'story'; why?: string; confidence?: number; clip_ids?: string[]; failed_check?: string[]; opening?: 'live' | 'scena' | null }
type Plan = { model: string | null; moments_seen?: number; moments_dropped?: number; dropped?: string[]; variants: Record<string, PlanVariant>; live_decision?: { why?: string } | null }
type Job = { id: string; status: 'queued' | 'running' | 'done' | 'failed'; error: string | null; plan?: Plan | null }
type Ad = { id: string; variant: 'A' | 'B' | 'C'; file_url: string | null; thumb_url: string | null; hook_emotion: string | null; clip_ids: string[] | null; approved?: boolean | null }
type Song = { id: string; title: string | null; artist: string | null }

const MAX_MB = 50 // the `uploads` bucket limit
const ZONES: Record<string, string> = {
  main_stage: 'Main stage', cafenea: 'Café', distractie: 'Fun zone', plaja: 'Beach', camping: 'Camping',
}
const OPENS: Record<string, string> = { explozie: 'opens with an explosion', energie: 'opens with energy', atmosfera: 'opens with atmosphere' }

// What a clip of the batch is right now, in one line.
function clipState(c: Clip): { kind: 'wait' | 'ok' | 'bad' | 'split'; text: string; note?: string } {
  if (c.status === 'uploaded' || c.status === 'processing') return { kind: 'wait', text: c.status === 'uploaded' ? 'Queued' : 'Checking quality' }
  const q = c.quality
  if (q?.reasons?.[0]?.code === 'split') return { kind: 'split', text: reasonText(q.reasons[0]) }
  if (c.status === 'failed') return { kind: 'bad', text: 'Could not be read' }
  if (q && !q.ok) return { kind: 'bad', text: q.reasons.map(reasonText).join(' · ') }
  const n = c.moments?.length ?? 0
  const cut = q?.warnings?.filter((w) => w.code !== 'no_sound').map(reasonText).join(' · ')
  return { kind: 'ok', text: `${n} good moment${n === 1 ? '' : 's'}`, note: cut ? `Cut out: ${cut}` : undefined }
}

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

type Tab = 'selected' | 'pending' | 'upload'
const TABS: { id: Tab; label: string }[] = [
  { id: 'selected', label: 'Selected' }, { id: 'pending', label: 'Pending' }, { id: 'upload', label: 'Upload footage' },
]

export default function AdsMaker() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.some((x) => x.id === params.get('tab')) ? (params.get('tab') as Tab) : 'selected'
  const [counts, setCounts] = useState<Record<'selected' | 'pending', number | null>>({ selected: null, pending: null })

  const loadCounts = useCallback(async () => {
    const n = (approved: boolean) => supabase.from('ads').select('id', { count: 'exact', head: true })
      .eq('approved', approved).eq('is_test', false).not('file_url', 'is', null)
    const [s, p] = await Promise.all([n(true), n(false)])
    setCounts({ selected: s.count ?? null, pending: p.count ?? null })
  }, [])
  useEffect(() => {
    loadCounts()
    const t = setInterval(loadCounts, 15000)
    return () => clearInterval(t)
  }, [loadCounts])

  return (
    <main className="amk-page">
      <h1 className="adm-sr">Ads</h1>
      <nav className="amk-tabs pl-glass" aria-label="Ads">
        {TABS.map((x) => {
          const c = x.id === 'upload' ? null : counts[x.id]
          return (
            <button key={x.id} type="button" className={'amk-tab' + (tab === x.id ? ' is-on' : '')} aria-current={tab === x.id ? 'page' : undefined}
              onClick={() => setParams(x.id === 'selected' ? {} : { tab: x.id })}>
              {x.label}{c != null && <span className="amk-count">{c}</span>}
            </button>
          )
        })}
      </nav>
      {tab === 'upload' ? <UploadFootage /> : <AdsList key={tab} mode={tab} onChange={loadCounts} />}
    </main>
  )
}

function UploadFootage() {
  const [songs, setSongs] = useState<Song[]>([])
  const [songId, setSongId] = useState('')
  const [zone, setZone] = useState('main_stage')
  const [credit, setCredit] = useState('')
  const [isTest, setIsTest] = useState(false)
  const [cate, setCate] = useState(3)
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null)
  const [batches, setBatches] = useState<Batch[]>([])
  const [selId, setSelId] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const loadBatches = useCallback(async () => {
    const { data, error } = await supabase.from('batches').select('*, songs(title)').order('created_at', { ascending: false }).limit(12)
    if (error) { setErr('Could not load the batches: ' + error.message); return }
    setBatches(data as Batch[])
    setSelId((id) => id ?? data?.[0]?.id ?? null)
  }, [])

  useEffect(() => {
    supabase.from('songs').select('id, title, artist').order('title').then(({ data }) => {
      setSongs(data ?? [])
      setSongId((id) => id || data?.[0]?.id || '')
    })
    loadBatches()
    const t = setInterval(loadBatches, 4000)
    return () => clearInterval(t)
  }, [loadBatches])

  const tooBig = files.filter((f) => f.size > MAX_MB * 1024 * 1024)
  const ok = files.filter((f) => f.size <= MAX_MB * 1024 * 1024)

  async function start() {
    if (!ok.length || !songId || sending) return
    setErr('')
    const handle = credit.trim() ? '@' + credit.trim().replace(/^@+/, '') : null
    const { data: b, error } = await supabase.from('batches')
      .insert({ song_id: songId, zone, is_test: isTest, ads_count: cate }).select().single()
    if (error || !b) { setErr('Could not start the batch: ' + (error?.message ?? 'no row')); return }
    setSelId(b.id)
    setSending({ done: 0, total: ok.length })
    let failed = 0
    for (const f of ok) {
      const ext = (f.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4'
      const path = `admin/${b.id}/${crypto.randomUUID()}.${ext}`
      const up = await supabase.storage.from('uploads').upload(path, f, { contentType: f.type || 'video/mp4', upsert: false })
      const ins = up.error ? up : await supabase.from('clips').insert({
        source: 'camera', code: null, handle, zone, consent: true, raw_path: path,
        status: 'uploaded', is_test: isTest, batch_id: b.id,
      })
      if (ins.error) failed++
      setSending((s) => s && { ...s, done: s.done + 1 })
    }
    if (failed === ok.length) {
      await supabase.from('batches').update({ status: 'failed', error: 'None of the files could be uploaded.' }).eq('id', b.id)
    } else {
      await supabase.from('batches').update({ status: 'analyzing' }).eq('id', b.id)
    }
    if (failed) setErr(`${failed} of ${ok.length} files could not be uploaded.`)
    setSending(null)
    setFiles([])
    loadBatches()
  }

  const sel = batches.find((b) => b.id === selId) ?? null

  return (
    <div className="amk">

      <section className="amk-new pl-glass" aria-labelledby="amk-new-h">
        <p className="pl-eyebrow">Ads maker</p>
        <h2 id="amk-new-h" className="amk-h">Upload footage, get up to three ads</h2>
        <p className="amk-sub">Every clip goes through the quality check. Dark, blurry, blown-out or shaky footage is left out, and only the moments that pass go into the ads.</p>

        <div className="amk-row2 amk-row-track">
          <label className="amk-field">
            <span>Track</span>
            <select value={songId} onChange={(e) => setSongId(e.target.value)} disabled={!!sending}>
              {songs.map((s) => <option key={s.id} value={s.id}>{s.title}{s.artist ? ` · ${s.artist}` : ''}</option>)}
            </select>
          </label>
          <label className="amk-field">
            <span>Ads</span>
            <select value={cate} onChange={(e) => setCate(Number(e.target.value))} disabled={!!sending}>
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <div className="amk-row2">
          <label className="amk-field">
            <span>Zone</span>
            <select value={zone} onChange={(e) => setZone(e.target.value)} disabled={!!sending}>
              {Object.entries(ZONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="amk-field">
            <span>End card credit (optional)</span>
            <input value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="@festival" disabled={!!sending} maxLength={30} />
          </label>
        </div>

        <label className={'amk-drop' + (files.length ? ' has-files' : '')}>
          <input type="file" accept="video/*" multiple disabled={!!sending}
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          <Icon name="upload" size={22} />
          <b>{files.length ? `${files.length} video${files.length === 1 ? '' : 's'} selected` : 'Choose videos'}</b>
          <small>Up to {MAX_MB} MB each. Footage longer than 30 s is cut into 30 s parts.</small>
        </label>
        {tooBig.length > 0 && (
          <p className="amk-warn" role="alert">Over {MAX_MB} MB, will be skipped: {tooBig.map((f) => f.name).join(', ')}</p>
        )}

        <label className="amk-check">
          <input type="checkbox" checked={isTest} onChange={(e) => setIsTest(e.target.checked)} disabled={!!sending} />
          Test footage (marked as test data, not shown as real)
        </label>

        <button type="button" className="pl-btn amk-go" onClick={start} disabled={!ok.length || !songId || !!sending}>
          <Icon name="film" size={18} />
          {sending ? `Uploading ${sending.done} of ${sending.total}…` : 'Upload and make ads'}
        </button>
        {err && <p className="err amk-warn" role="alert">{err}</p>}

        {batches.length > 0 && (
          <div className="amk-hist">
            <small className="amk-label">Recent batches</small>
            <ul>
              {batches.map((b) => (
                <li key={b.id}>
                  <button type="button" className={'amk-hist-row' + (b.id === selId ? ' is-on' : '')} onClick={() => setSelId(b.id)}>
                    <span>{b.songs?.title ?? 'Track'} · {ZONES[b.zone ?? ''] ?? b.zone}</span>
                    <small>{ago(b.created_at)}{b.is_test ? ' · test' : ''}</small>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="amk-batch pl-glass" aria-label="Selected batch">
        {sel ? <BatchView key={sel.id} b={sel} /> : <p className="adm-empty">Your batches show up here.</p>}
      </section>
    </div>
  )
}

function BatchView({ b }: { b: Batch }) {
  const [clips, setClips] = useState<Clip[]>([])
  const [job, setJob] = useState<Job | null>(null)
  const [ads, setAds] = useState<Ad[]>([])
  const plan = job?.plan ?? null

  useEffect(() => {
    let stop = false
    const tick = async () => {
      const c = await supabase.from('clips')
        .select('id, status, hidden, thumb_url, duration_s, moments, quality, created_at')
        .eq('batch_id', b.id).order('created_at')
      if (stop) return
      setClips((c.data as Clip[]) ?? [])
      const j = await supabase.from('jobs').select('*').eq('batch_id', b.id).maybeSingle()
      if (stop) return
      setJob(j.data as Job | null)
      if (j.data?.status === 'done') {
        const a = await supabase.from('ads').select('*').eq('job_id', j.data.id).order('variant')
        if (!stop) setAds((a.data as Ad[]) ?? [])
      }
    }
    tick()
    const t = setInterval(tick, 2500)
    return () => { stop = true; clearInterval(t) }
  }, [b.id])

  // Festival camera footage has people in it who did not agree to be in an ad: a person checks each ad first.
  const [saving, setSaving] = useState<string | null>(null)
  const setApproved = async (a: Ad, approved: boolean) => {
    setSaving(a.id)
    const r = await supabase.from('ads').update({ approved }).eq('id', a.id).select('id, approved')
    setSaving(null)
    if (!r.error && r.data?.length) setAds((xs) => xs.map((x) => (x.id === a.id ? { ...x, approved } : x)))
  }

  const shown = clips.filter((c) => clipState(c).kind !== 'split')
  const passed = shown.filter((c) => clipState(c).kind === 'ok')
  const checked = shown.filter((c) => clipState(c).kind !== 'wait')
  const moments = passed.reduce((n, c) => n + (c.moments?.length ?? 0), 0)

  // One line for where the batch is.
  const steps = ['Upload', 'Quality check', 'Editing', 'Ads ready'] as const
  let at = 0
  if (b.status === 'analyzing') at = 1
  if (b.status === 'queued') at = job?.status === 'done' ? 3 : 2
  const failed = b.status === 'failed' || job?.status === 'failed'
  const failText = b.status === 'failed' ? b.error : job?.status === 'failed' ? `The edit failed: ${job.error ?? 'unknown error'}` : null

  return (
    <div className="amk-b">
      <ol className="amk-steps" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className={(i < at || (i === at && at === 3) ? 'is-done' : i === at ? (failed ? 'is-fail' : 'is-now') : '')}
            aria-current={i === at ? 'step' : undefined}>
            <i>{i < at || at === 3 ? <Icon name="check" size={12} /> : i + 1}</i>{s}
          </li>
        ))}
      </ol>

      {failText && <p className="amk-fail" role="alert">{failText}</p>}

      <div className="amk-sum">
        <b>{passed.length}<small> of {shown.length}</small></b>
        <span>
          clips passed the quality check{checked.length < shown.length ? ` (${shown.length - checked.length} still checking)` : ''}
          {passed.length > 0 && <> · {moments} good moments go into the ads</>}
        </span>
      </div>

      {ads.length > 0 && (
        <div className="amk-ads">
          {ads.map((a) => (
            <figure key={a.id} className="amk-ad">
              {a.file_url && <video src={a.file_url} poster={a.thumb_url ?? undefined} controls playsInline preload="none" />}
              <figcaption>
                <span><b>Variant {a.variant}</b>{a.hook_emotion && <> · {OPENS[a.hook_emotion] ?? a.hook_emotion}</>}</span>
                {plan?.variants[a.variant]?.by === 'ai' && <span className="amk-ai">AI pick</span>}
                {plan?.variants[a.variant]?.by === 'story' && <span className="amk-ai">AI story</span>}
                {plan?.variants[a.variant]?.opening === 'live' && <span className="amk-ai">Opens live</span>}
                {plan?.variants[a.variant]?.why && <small>{plan.variants[a.variant].why}</small>}
                {a.approved !== undefined && (
                  <div className="amk-approve">
                    <span className={a.approved ? 'amk-used' : ''}>{a.approved ? 'Selected' : 'Pending'}</span>
                    <small>Check: no close-up faces of people who did not agree, nothing offensive.</small>
                    {a.approved
                      ? <button type="button" className="amk-btn" disabled={saving === a.id} onClick={() => setApproved(a, false)}>Back to pending</button>
                      : <button type="button" className="amk-btn is-go" disabled={saving === a.id} onClick={() => setApproved(a, true)}>Select</button>}
                  </div>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {job?.status === 'done' && job.error && <p className="amk-note">{job.error}. That variant was not saved.</p>}
      {plan?.live_decision?.why && <p className="amk-note">Live opening: {plan.live_decision.why}.</p>}
      {plan?.model && (
        <details className="amk-aibox">
          <summary>
            <span className="amk-ai">AI</span>
            {plan.moments_seen === undefined
              ? <>Each ad tells one story. A local scene model (no faces, nothing leaves our server) saw what is in every second: stage, crowd, fireworks, rides, daytime.</>
              : <>Rated {plan.moments_seen} good moments from the measurements only (no images leave our server)
            {plan.moments_dropped ? `, left out ${plan.moments_dropped} weak ones` : ''}, and picked the openings it was sure about.</>}
          </summary>
          {(plan.dropped?.length ?? 0) > 0 && (
            <ul>{plan.dropped!.map((d, i) => <li key={i}>{d}</li>)}</ul>
          )}
        </details>
      )}
      {(job?.status === 'queued' || job?.status === 'running') && (
        <p className="amk-note">{job.status === 'queued' ? 'Waiting for the editor…' : 'Editing three variants on the beat…'}</p>
      )}

      <ul className="amk-clips" aria-label="Clips in this batch">
        {shown.map((c) => {
          const st = clipState(c)
          const inAds = ads.filter((a) => a.clip_ids?.includes(c.id)).map((a) => a.variant)
          return (
            <li key={c.id} className={'amk-clip is-' + st.kind}>
              <span className="amk-thumb">
                {c.thumb_url ? <img src={c.thumb_url} alt="" loading="lazy" /> : <Icon name="film" size={18} />}
                {st.kind !== 'wait' && (
                  <i className="amk-badge" aria-hidden><Icon name={st.kind === 'ok' ? 'check' : 'close'} size={12} /></i>
                )}
              </span>
              <span className="amk-clip-text">
                <b>{st.kind === 'ok' ? 'Passed' : st.kind === 'bad' ? 'Left out' : st.text}</b>
                {st.kind !== 'wait' && <small>{st.text}</small>}
                {st.note && <small className="amk-faint">{st.note}</small>}
                {st.kind === 'ok' && ads.length > 0 && (
                  <small className={inAds.length ? 'amk-used' : 'amk-faint'}>{inAds.length ? `In ads ${inAds.join(' · ')}` : 'Not used in the ads'}</small>
                )}
              </span>
            </li>
          )
        })}
        {clips.length === 0 && <li className="amk-faint">No clips yet.</li>}
      </ul>
    </div>
  )
}

// The ads lists. Pending: every ad nobody selected yet, from Studio and from batches, not only the last few jobs;
// montaj/worker.py deletes it (and its files) KEEP_DAYS after it was made. Selected: kept for good, ready to download.
const KEEP_DAYS = 3 // = PASTREAZA_ZILE in montaj/worker.py

type ListAd = {
  id: string; job_id: string; variant: 'A' | 'B' | 'C'; file_url: string | null; thumb_url: string | null
  hook_emotion: string | null; is_test: boolean | null; created_at: string
  jobs?: { batch_id: string | null; songs?: { title: string | null } | null } | null
}

function leftMs(iso: string) {
  return new Date(iso).getTime() + KEEP_DAYS * 864e5 - Date.now()
}

function leftText(iso: string) {
  const ms = leftMs(iso)
  if (ms <= 0) return 'Deleted at the next cleanup'
  const h = Math.floor(ms / 36e5)
  return h >= 24 ? `Deleted in ${Math.floor(h / 24)} d ${h % 24} h` : `Deleted in ${Math.max(1, h)} h`
}

function madeAt(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function downloadUrl(a: ListAd) {
  const name = `PULSE_${(a.jobs?.songs?.title ?? 'ad').replace(/[^\w-]+/g, '_')}_${a.variant}.mp4`
  const u = new URL(a.file_url!)
  u.searchParams.set('download', name) // Supabase Storage: saves the file instead of opening it
  return u.toString()
}

function AdsList({ mode, onChange }: { mode: 'selected' | 'pending'; onChange: () => void }) {
  const selected = mode === 'selected'
  const [ads, setAds] = useState<ListAd[] | null>(null)
  const [tests, setTests] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('ads')
      .select('id, job_id, variant, file_url, thumb_url, hook_emotion, is_test, created_at, jobs(batch_id, songs(title))')
      .eq('approved', selected).not('file_url', 'is', null)
      .order('created_at', { ascending: false }).order('variant').limit(300)
    if (error) { setErr('Could not load the ads: ' + error.message); return }
    setErr('')
    setAds(data as unknown as ListAd[])
  }, [selected])

  useEffect(() => {
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [load])

  async function move(a: ListAd, approved: boolean) {
    if (!approved && leftMs(a.created_at) <= 0 &&
      !window.confirm(`This ad is older than ${KEEP_DAYS} days. Back in Pending, it is deleted at the next cleanup (within the hour). Continue?`)) return
    setSaving(a.id)
    const r = await supabase.from('ads').update({ approved }).eq('id', a.id).select('id')
    setSaving(null)
    if (r.error || !r.data?.length) { setErr('Could not update the ad' + (r.error ? ': ' + r.error.message : '')); return }
    setAds((xs) => xs && xs.filter((x) => x.id !== a.id))
    onChange()
  }

  const all = ads ?? []
  const testCount = all.filter((a) => a.is_test).length
  const shown = all.filter((a) => tests || !a.is_test)
  const groups: { job: string; ads: ListAd[] }[] = []
  for (const a of shown) {
    const g = groups.find((x) => x.job === a.job_id)
    if (g) g.ads.push(a)
    else groups.push({ job: a.job_id, ads: [a] })
  }
  const n = shown.length

  return (
    <section className="amk-wait pl-glass" aria-labelledby="amk-wait-h">
      <div className="amk-wait-top">
        <div>
          <h2 id="amk-wait-h" className="amk-h">
            {ads === null ? (selected ? 'Selected ads' : 'Pending ads')
              : selected ? `${n} selected ${n === 1 ? 'ad' : 'ads'}` : `${n} ${n === 1 ? 'ad' : 'ads'} waiting for a decision`}
          </h2>
          <p className="amk-sub">
            {selected
              ? 'The ads the crew kept. Only the crew sees them: they are not in the public feed. Download one to post it or to run it as a paid ad.'
              : `Every ad from Studio and from your batches that nobody selected yet. Select the good ones; the rest are deleted automatically ${KEEP_DAYS} days after they were made. Before selecting: no close-up faces of people who did not agree, nothing offensive.`}
          </p>
        </div>
        {testCount > 0 && (
          <label className="amk-check">
            <input type="checkbox" checked={tests} onChange={(e) => setTests(e.target.checked)} />
            Show test ads ({testCount})
          </label>
        )}
      </div>
      {err && <p className="err amk-warn" role="alert">{err}</p>}
      {ads === null ? (
        <p className="adm-empty">Loading…</p>
      ) : groups.length === 0 ? (
        <p className="adm-empty">
          {selected ? 'No selected ads yet. Pick the good ones in Pending.' : 'Nothing pending: every ad is selected or already cleaned up.'}
        </p>
      ) : (
        <ul className="amk-wait-list">
          {groups.map((g) => {
            const first = g.ads[0]
            return (
              <li key={g.job} className="amk-wait-job">
                <div className="amk-wait-meta">
                  <b>{first.jobs?.songs?.title ?? 'Track'}</b>
                  <small>{first.jobs?.batch_id ? 'Batch' : 'Studio'} · {madeAt(first.created_at)}{first.is_test ? ' · test' : ''}</small>
                  {!selected && <small className="amk-faint">{leftText(first.created_at)}</small>}
                </div>
                <div className="amk-ads">
                  {g.ads.map((a) => (
                    <figure key={a.id} className="amk-ad">
                      <video src={a.file_url!} poster={a.thumb_url ?? undefined} controls playsInline preload="none" />
                      <figcaption>
                        <span><b>Variant {a.variant}</b>{a.hook_emotion && <> · {OPENS[a.hook_emotion] ?? a.hook_emotion}</>}</span>
                        {selected ? (
                          <span className="amk-acts">
                            <a className="amk-btn is-go" href={downloadUrl(a)}>Download</a>
                            <button type="button" className="amk-btn" disabled={saving === a.id} onClick={() => move(a, false)}>Back to pending</button>
                          </span>
                        ) : (
                          <button type="button" className="amk-btn is-go" disabled={saving === a.id} onClick={() => move(a, true)}>Select</button>
                        )}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
