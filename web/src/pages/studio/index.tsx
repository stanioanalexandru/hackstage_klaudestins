import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { Icon } from '../feed/ui'
import HartaHook from './HartaHook'
import './studio.css'

type Song = { id: string; title: string | null; artist: string | null; bpm: number | null; chorus_s: number | null; file_name: string | null }
type Clip = { id: string; handle: string | null; zone: string | null; e_score: number | null; thumb_url: string | null }
type Job = {
  id: string; song_id: string | null; hook_clip_id: string | null; status: 'queued' | 'running' | 'done' | 'failed'; error: string | null; created_at: string
  ads_count?: number | null
  plan?: { live_decision?: { k?: number; n?: number; why?: string } | null; variants?: Record<string, { opening?: 'live' | 'scena' | null }> } | null
}
const MAX_RECLAME = 9 // one job makes up to 3 (A, B, C); above that Studio starts several jobs
type Ad = {
  id: string; variant: 'A' | 'B' | 'C'; hook_emotion: string | null; file_url: string | null; thumb_url: string | null
  is_test: boolean | null; clip_ids: string[] | null; approved?: boolean | null
}

// DB values stay in Romanian (contract); only the labels are English.
// Each variant has a fixed idea (montaj/config.py VARIANTE): A opens on the biggest moment, B on energy, C on atmosphere.
const VARIANT: Record<Ad['variant'], { emo: string; name: string; what: string }> = {
  A: { emo: 'explozie', name: 'Big moment', what: 'Opens on the loudest moment of the crowd, then the drop.' },
  B: { emo: 'energie', name: 'Energy', what: 'Opens on the crowd moving, fast cuts on the beat.' },
  C: { emo: 'atmosfera', name: 'Atmosphere', what: 'Opens calmer, on the place and the people, then builds up.' },
}
const STARE: Record<Job['status'], string> = { queued: 'Waiting for the editor', running: 'Editing', done: 'Ready', failed: 'Failed' }

// What a track is, in words a crew member understands. Keyed by file name (songs.file_name).
const DESCRIERE: Record<string, string> = {
  'festival-126.mp3': 'Main stage EDM: a build-up, then a big drop.',
  'apus-122.mp3': 'Warm sunset house: melodic, groovy.',
  'piesa_test_120.wav': 'Synthetic beat used to test the editor.',
  'piesa_test_128.wav': 'Synthetic beat used to test the editor.',
}
// Free to publish = made for PULSE with AI (no artist rights involved), or from the official channels of
// Global Records artists, which the HackStage rules allow for the event (Regulament, Art. 9.1). Test cannot be selected.
const globalRecords = (s: Song) => /global records/i.test(s.artist ?? '')
const liberaDePublicat = (s: Song) => (/elevenlabs|generată cu ai|generata cu ai/i.test(s.artist ?? '') || globalRecords(s)) && !/test/i.test(s.artist ?? '')
const doarTest = (s: Song) => /test/i.test(s.artist ?? '') || /test/i.test(s.title ?? '')
const artistCurat = (s: Song) => (s.artist ?? '').replace(/\s*\((test intern|generată, test|generată cu AI, ElevenLabs|Global Records[^)]*)\)\s*/i, '').trim()

export default function Studio() {
  const [songs, setSongs] = useState<Song[]>([])
  const [clips, setClips] = useState<Clip[]>([])
  const [songId, setSongId] = useState<string | null>(null) // null = not chosen yet; '' = from the clips
  const [hookId, setHookId] = useState('')
  const [alegClip, setAlegClip] = useState(false)
  const [cate, setCate] = useState(3)
  const [job, setJob] = useState<Job | null>(null)
  const [ads, setAds] = useState<Ad[]>([])
  const [varianta, setVarianta] = useState<Ad['variant']>('A')
  const [recent, setRecent] = useState<(Job & { songs?: { title: string | null } | null })[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const pornit = useRef<number>(0)

  const incarcaRecente = useCallback(async () => {
    const { data } = await supabase.from('jobs').select('*, songs(title)').is('batch_id', null)
      .order('created_at', { ascending: false }).limit(6)
    setRecent((data as typeof recent) ?? [])
  }, [])

  useEffect(() => {
    ;(async () => {
      const [s, c] = await Promise.all([
        supabase.from('songs').select('id, title, artist, bpm, chorus_s, file_name').order('title'),
        supabase.from('clips').select('id, handle, zone, e_score, thumb_url')
          .eq('approved', true).eq('hidden', false).eq('status', 'ready')
          .order('e_score', { ascending: false }).limit(50),
      ])
      if (s.error) setErr(`Could not load the music: ${s.error.message}`)
      const lista = (s.data as Song[]) ?? []
      setSongs(lista)
      setSongId((cur) => cur ?? lista.find(liberaDePublicat)?.id ?? '')
      setClips((c.data as Clip[]) ?? [])
      incarcaRecente()
    })()
  }, [incarcaRecente])

  // follow the job until it is done, then read the ads
  useEffect(() => {
    if (!job) return
    let oprit = false
    const tick = async () => {
      const { data } = await supabase.from('jobs').select('*').eq('id', job.id).single()
      if (oprit || !data) return
      if (data.status !== job.status) setJob(data as Job)
      if (data.status === 'done') {
        const r = await supabase.from('ads').select('*').eq('job_id', job.id).order('variant')
        setAds((r.data as Ad[]) ?? [])
        incarcaRecente()
      }
      if (data.status === 'failed') incarcaRecente()
    }
    if (job.status === 'done' || job.status === 'failed') {
      tick()
      return
    }
    const t = setInterval(tick, 1500)
    const c = setInterval(() => setNow(Date.now()), 500)
    return () => { oprit = true; clearInterval(t); clearInterval(c) }
  }, [job, incarcaRecente])

  async function genereaza() {
    setErr('')
    setAds([])
    setVarianta('A')
    setBusy(true)
    // 3 per job (A, B, C); 7 ads = jobs of 3 + 3 + 1, each with its own openings and on-screen texts
    const loturi = Array.from({ length: Math.ceil(cate / 3) }, (_, i) => Math.min(3, cate - 3 * i))
    const { data, error } = await supabase.from('jobs')
      .insert(loturi.map((n) => ({ song_id: songId || null, hook_clip_id: (alegClip && hookId) || null, ads_count: n }))).select()
    setBusy(false)
    if (error || !data?.length) return setErr(`Could not start: ${error?.message ?? 'no job'}`)
    pornit.current = Date.now()
    setJob(data[0] as Job)
    if (data.length > 1) incarcaRecente()
  }

  function deschide(j: Job) {
    setAds([])
    setVarianta('A')
    pornit.current = new Date(j.created_at).getTime()
    setJob(j)
  }

  // A person checks every ad before selecting it (faces of people who did not agree, anything offensive). Ads are crew-only:
  // selected = kept in /admin/ads; not selected = Pending, deleted after 3 days (montaj/worker.py).
  async function publica(a: Ad, approved: boolean) {
    setSaving(a.id)
    const r = await supabase.from('ads').update({ approved }).eq('id', a.id).select('id, approved')
    setSaving(null)
    if (r.error || !r.data?.length) return setErr(`Could not ${approved ? 'select' : 'unselect'} the ad${r.error ? `: ${r.error.message}` : ''}`)
    setAds((xs) => xs.map((x) => (x.id === a.id ? { ...x, approved } : x)))
  }

  const inLucru = job && (job.status === 'queued' || job.status === 'running')
  const secunde = inLucru ? Math.max(0, Math.round((now - pornit.current) / 1000)) : 0
  const song = songs.find((s) => s.id === songId)
  const libere = songs.filter(liberaDePublicat)
  const altele = songs.filter((s) => !liberaDePublicat(s))
  const ad = ads.find((a) => a.variant === varianta) ?? ads[0]
  const hookClip = clips.find((c) => c.id === hookId)
  const autori = (a: Ad) => new Set((a.clip_ids ?? []).map((id) => clips.find((c) => c.id === id)?.handle ?? id)).size
  const numeMuzica = song ? song.title ?? 'Untitled' : songId === '' ? 'the song heard in the clips' : '…'
  const muzicaTest = song ? doarTest(song) || !liberaDePublicat(song) : songId === ''
  const jobSong = job ? songs.find((s) => s.id === job.song_id) : undefined

  return (
    <main className="ps-root">
      <div className="ps-layout">
        <aside className="ps-side">
          <section className="pl-glass ps-panel" aria-labelledby="ps-title">
            <div>
              <h1 id="ps-title" className="ps-title">Make ads</h1>
              <p className="ps-sub">
                PULSE edits 3 ads of 15 s from the crowd clips you approved in Moderation. You check them and select the good
                ones: they stay in <Link to="/admin/ads">Ads</Link>, only for the crew. New footage from the crew? Use{' '}
                <Link to="/admin/ads?tab=upload">Upload footage</Link>.
              </p>
            </div>

            {/* 1 · Music */}
            <div className="ps-group" role="radiogroup" aria-labelledby="ps-track-label">
              <span id="ps-track-label" className="ps-step"><i>1</i> Music under the ad</span>
              {!songs.length && <p className="ps-muted">No music in the database yet.</p>}
              {libere.length > 0 && <small className="ps-muted">Free to publish: made for PULSE with AI, or by Global Records artists from their official channels (allowed for HackStage, Rules Art. 9.1).</small>}
              <div className="ps-tracks">
                {libere.map((s) => (
                  <button key={s.id} type="button" role="radio" aria-checked={s.id === songId}
                    className={`ps-track${s.id === songId ? ' is-on' : ''}`} onClick={() => setSongId(s.id)}>
                    <span className="ps-track-top">
                      <b>{s.title ?? 'Untitled'}</b>
                      <span className="ps-badge ps-badge-ok">Free to publish</span>
                    </span>
                    <small>{DESCRIERE[s.file_name ?? ''] ?? (globalRecords(s) ? `${artistCurat(s)} · Global Records, official channel` : s.bpm ? `${Math.round(s.bpm)} BPM` : 'Festival track')}</small>
                  </button>
                ))}
              </div>
              {altele.length > 0 && (
                <details className="ps-more" open={songId === '' || (!!song && !liberaDePublicat(song))}>
                  <summary>Other music, for tests only</summary>
                  <div className="ps-tracks">
                    <button type="button" role="radio" aria-checked={songId === ''}
                      className={`ps-track${songId === '' ? ' is-on' : ''}`} onClick={() => setSongId('')}>
                      <span className="ps-track-top"><b>Song heard in the clips</b><span className="ps-badge">Test</span></span>
                      <small>If fans filmed an artist, the ad opens with their live sound. Needs the artist's rights to publish.</small>
                    </button>
                    {altele.map((s) => (
                      <button key={s.id} type="button" role="radio" aria-checked={s.id === songId}
                        className={`ps-track${s.id === songId ? ' is-on' : ''}`} onClick={() => setSongId(s.id)}>
                        <span className="ps-track-top"><b>{s.title ?? 'Untitled'}</b><span className="ps-badge">Test</span></span>
                        <small>{DESCRIERE[s.file_name ?? ''] ?? `${artistCurat(s) || 'Artist'}: no broadcast rights.`}</small>
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </div>

            {/* 2 · First shot */}
            <div className="ps-group">
              <span id="ps-open-label" className="ps-step"><i>2</i> First shot</span>
              <div className="ps-seg" role="radiogroup" aria-labelledby="ps-open-label">
                <button type="button" role="radio" className={!alegClip ? 'is-on' : ''} aria-checked={!alegClip} onClick={() => { setAlegClip(false); setHookId('') }}>
                  PULSE picks
                </button>
                <button type="button" role="radio" className={alegClip ? 'is-on' : ''} aria-checked={alegClip} onClick={() => setAlegClip(true)}>
                  I pick a clip
                </button>
              </div>
              {alegClip ? (
                clips.length ? (
                  <div className="ps-clips" role="radiogroup" aria-label="Clip the 3 ads open with">
                    {clips.map((c) => (
                      <button key={c.id} type="button" role="radio" aria-checked={c.id === hookId}
                        className={`ps-clip${c.id === hookId ? ' is-on' : ''}`} onClick={() => setHookId(c.id === hookId ? '' : c.id)}
                        aria-label={`${c.handle ?? 'anonymous'}${c.zone ? `, ${c.zone}` : ''}`}>
                        {c.thumb_url ? <img src={c.thumb_url} alt="" loading="lazy" /> : <span className="ps-clip-ph"><Icon name="film" size={18} /></span>}
                        <small>{c.handle ?? 'anonymous'}</small>
                      </button>
                    ))}
                  </div>
                ) : <small className="ps-muted">No approved clips yet.</small>
              ) : (
                <small className="ps-muted">Each ad opens differently: A on the biggest moment, B on energy, C on atmosphere.</small>
              )}
            </div>

            {/* 3 · How many */}
            <div className="ps-group">
              <span id="ps-count-label" className="ps-step"><i>3</i> How many ads</span>
              <div className="ps-count" role="group" aria-labelledby="ps-count-label">
                <button type="button" aria-label="One ad fewer" disabled={cate <= 1} onClick={() => setCate((n) => Math.max(1, n - 1))}>−</button>
                <output aria-live="polite">{cate}</output>
                <button type="button" aria-label="One ad more" disabled={cate >= MAX_RECLAME} onClick={() => setCate((n) => Math.min(MAX_RECLAME, n + 1))}>+</button>
              </div>
              <small className="ps-muted">
                If fans filmed the artist on this song, PULSE decides how many open with the live singing before the beat drops:
                at least one, never the same clip twice.
              </small>
            </div>

            {/* 4 · Generate */}
            {/* rămâne lipit jos pe ecran: butonul se vede fără scroll, oricât de lungă e lista de piese */}
            <div className="ps-group ps-gen">
              <span className="ps-step"><i>4</i> Generate</span>
              <p className="ps-summary">
                You get <b>{cate} {cate === 1 ? 'ad' : 'ads'} of 15 s</b>{cate > 3 ? ` (${Math.ceil(cate / 3)} rounds of up to 3)` : ''} from <b>{clips.length} approved {clips.length === 1 ? 'clip' : 'clips'}</b>, on{' '}
                <b>{numeMuzica}</b>{alegClip && hookClip ? <>, all opening with <b>{hookClip.handle ?? 'the clip you picked'}</b></> : null}.
                {' '}About {30 * Math.ceil(cate / 3)} seconds.
              </p>
              {muzicaTest && songs.length > 0 && (
                <p className="ps-warn">This music is for tests: these ads cannot be selected.</p>
              )}
              {!clips.length && <p className="ps-warn">No approved clips yet: approve some in <Link to="/admin">Moderation</Link> first.</p>}
              <button className="pl-btn ps-go" onClick={genereaza} disabled={!songs.length || !clips.length || busy || !!inLucru || songId === null}>
                {inLucru ? `${STARE[job!.status]}… ${secunde} s` : `Generate ${cate} ${cate === 1 ? 'ad' : 'ads'}`}
              </button>
              {err && <p className="err" role="alert">{err}</p>}
            </div>
          </section>

          {recent.length > 0 && (
            <section className="pl-glass ps-panel ps-recent" aria-labelledby="ps-recent-title">
              <h2 id="ps-recent-title" className="ps-label">Earlier ads</h2>
              <ul>
                {recent.map((j) => (
                  <li key={j.id}>
                    <button type="button" onClick={() => deschide(j)} className={job?.id === j.id ? 'is-on' : ''} aria-current={job?.id === j.id || undefined}>
                      <span className={`ps-dot ps-${j.status}`} aria-hidden />
                      <span className="ps-recent-name">
                        {new Date(j.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · {j.songs?.title ?? 'Song from the clips'}
                      </span>
                      <span className="ps-muted">{STARE[j.status]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>

        <div className="ps-main">
          {job && job.status !== 'done' && (
            <section className="pl-glass ps-status" aria-live="polite">
              <span className={`ps-pill ps-${job.status}`}>{STARE[job.status]}</span>
              <span className="ps-muted">{jobSong?.title ?? (job.song_id ? 'Music' : 'Choosing the song from the clips')}</span>
              {job.status === 'queued' && secunde > 15 && (
                <p className="ps-hint">Nobody has picked up the job yet. The editor runs on a crew laptop: start <code>montaj/worker.py</code> there.</p>
              )}
              {job.status === 'failed' && <p className="err">{job.error ?? 'Unknown error'}</p>}
            </section>
          )}

          {ad ? (
            <div className="ps-result">
              <figure className="pl-glass ps-preview">
                <div className="ps-video">
                  <video key={ad.id} src={ad.file_url ?? undefined} poster={ad.thumb_url ?? undefined}
                    controls playsInline preload="metadata" aria-label={`Ad ${ad.variant}`} />
                  <span className="ps-video-tag">Ad {ad.variant} · {job?.plan?.variants?.[ad.variant]?.opening === 'live' ? 'Opens live' : VARIANT[ad.variant].name}</span>
                </div>
                <figcaption>
                  <span className={`ps-state${ad.approved ? ' is-live' : ''}`}>{ad.approved ? 'Selected' : 'Pending'}</span>
                  {ad.file_url && (
                    <a className="pl-btn pl-btn-ghost ps-dl" href={ad.file_url} download target="_blank" rel="noreferrer">
                      <Icon name="download" size={16} /> Download
                    </a>
                  )}
                </figcaption>
              </figure>

              <div className="ps-detail">
                <div>
                  <h2 className="ps-h2">Your {ads.length === 1 ? 'ad is' : `${ads.length} ads are`} ready</h2>
                  <p className="ps-muted">
                    {jobSong ? `Music: ${jobSong.title}. ` : ''}Watch each one and select the ones you like: they stay in Ads, for the crew. The rest wait in Pending and are deleted after 3 days.
                  </p>
                  {job?.plan?.live_decision?.why && <p className="ps-muted">Live opening: {job.plan.live_decision.why}.</p>}
                </div>
                <div className="ps-tiles" role="tablist" aria-label="Ads">
                  {ads.map((a) => (
                    <button key={a.id} type="button" role="tab" aria-selected={a.id === ad.id}
                      className={`ps-tile ps-emo-${VARIANT[a.variant].emo}${a.id === ad.id ? ' is-on' : ''}`} onClick={() => setVarianta(a.variant)}>
                      <b>Ad {a.variant}</b>
                      <span>{VARIANT[a.variant].name}</span>
                      <small className={`ps-state${a.approved ? ' is-live' : ''}`}>{a.approved ? 'Selected' : a.is_test ? 'Test' : 'Pending'}</small>
                    </button>
                  ))}
                </div>

                <section className="pl-glass ps-card" aria-labelledby="ps-ad-title">
                  <h3 id="ps-ad-title" className="ps-h3">Ad {ad.variant} · {VARIANT[ad.variant].name}</h3>
                  <p className="ps-muted">{VARIANT[ad.variant].what}</p>
                  {!!ad.clip_ids?.length && (
                    <p className="ps-muted">Made from {ad.clip_ids.length} {ad.clip_ids.length === 1 ? 'clip' : 'clips'} by {autori(ad)} {autori(ad) === 1 ? 'person' : 'people'}.</p>
                  )}
                  {ad.is_test ? (
                    <p className="ps-warn">Made with test music or test clips, so it cannot be selected. Generate again with music marked Free to publish.</p>
                  ) : ad.approved ? (
                    <div className="ps-publish">
                      <p className="ps-muted">Selected: it is in <Link to="/admin/ads">Ads</Link>, only for the crew.</p>
                      <button type="button" className="pl-btn pl-btn-ghost" disabled={saving === ad.id} onClick={() => publica(ad, false)}>Back to pending</button>
                    </div>
                  ) : (
                    <div className="ps-publish">
                      <p className="ps-muted">Before selecting: no close-up faces of people who did not agree, nothing offensive.</p>
                      <button type="button" className="pl-btn" disabled={saving === ad.id} onClick={() => publica(ad, true)}>
                        <Icon name="check" size={16} /> Select
                      </button>
                    </div>
                  )}
                </section>

                <p className="ps-muted ps-note">Edited automatically by PULSE from audience footage.</p>
              </div>
            </div>
          ) : (
            !job && (
              <section className="pl-glass ps-empty">
                <ol className="ps-how">
                  <li><b>Pick the music</b><span>Only tracks marked Free to publish make ads you can select.</span></li>
                  <li><b>Generate</b><span>PULSE cuts 3 different ads from the approved clips, on the beat.</span></li>
                  <li><b>Check and select</b><span>Selected ads stay in Ads, only for the crew. The rest are deleted after 3 days.</span></li>
                </ol>
              </section>
            )
          )}

          {songId && <HartaHook songId={songId} chorus={song?.chorus_s ?? null} />}
        </div>
      </div>
    </main>
  )
}
