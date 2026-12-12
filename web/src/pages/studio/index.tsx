import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Icon } from '../feed/ui'
import HartaHook from './HartaHook'
import './studio.css'

type Song = { id: string; title: string | null; artist: string | null; bpm: number | null; chorus_s: number | null }
type Clip = { id: string; handle: string | null; zone: string | null; e_score: number | null }
type Job = { id: string; song_id: string | null; hook_clip_id: string | null; status: 'queued' | 'running' | 'done' | 'failed'; error: string | null; created_at: string }
type Ad = { id: string; variant: 'A' | 'B' | 'C'; hook_emotion: string | null; file_url: string | null; thumb_url: string | null; is_test: boolean | null; clip_ids: string[] | null }

// DB values stay in Romanian (contract); only the labels are English.
const EMOTIE: Record<string, string> = { explozie: 'Explosion', energie: 'Energy', atmosfera: 'Atmosphere' }
const DESCHIDE: Record<string, string> = { explozie: 'opens with an explosion', energie: 'opens with energy', atmosfera: 'opens with atmosphere' }
const STARE: Record<Job['status'], string> = { queued: 'Queued', running: 'Rendering', done: 'Done', failed: 'Failed' }

const minSec = (s: number) => {
  const t = Math.round(s)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

export default function Studio() {
  const [songs, setSongs] = useState<Song[]>([])
  const [clips, setClips] = useState<Clip[]>([])
  const [songId, setSongId] = useState('')
  const [hookId, setHookId] = useState('')
  const [alegClip, setAlegClip] = useState(false)
  const [job, setJob] = useState<Job | null>(null)
  const [ads, setAds] = useState<Ad[]>([])
  const [varianta, setVarianta] = useState<Ad['variant']>('A')
  const [recent, setRecent] = useState<(Job & { songs?: { title: string | null } | null })[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const pornit = useRef<number>(0)

  const incarcaRecente = useCallback(async () => {
    const { data } = await supabase.from('jobs').select('*, songs(title)').order('created_at', { ascending: false }).limit(5)
    setRecent((data as typeof recent) ?? [])
  }, [])

  useEffect(() => {
    ;(async () => {
      const [s, c] = await Promise.all([
        supabase.from('songs').select('id, title, artist, bpm, chorus_s').order('title'),
        supabase.from('clips').select('id, handle, zone, e_score')
          .eq('approved', true).eq('hidden', false).eq('status', 'ready')
          .order('e_score', { ascending: false }).limit(50),
      ])
      if (s.error) setErr(`Could not load the tracks: ${s.error.message}`)
      setSongs(s.data ?? [])
      setClips(c.data ?? [])
      incarcaRecente()
    })()
  }, [incarcaRecente])

  // urmărim job-ul până e gata, apoi citim reclamele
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
    setBusy(true)
    const { data, error } = await supabase.from('jobs')
      .insert({ song_id: songId || null, hook_clip_id: hookId || null }).select().single()
    setBusy(false)
    if (error) return setErr(`Could not create the job: ${error.message}`)
    pornit.current = Date.now()
    setJob(data as Job)
  }

  function deschide(j: Job) {
    setAds([])
    pornit.current = new Date(j.created_at).getTime()
    setJob(j)
  }

  function modDeschidere(clip: boolean) {
    setAlegClip(clip)
    if (!clip) setHookId('')
  }

  const inLucru = job && (job.status === 'queued' || job.status === 'running')
  const secunde = inLucru ? Math.max(0, Math.round((now - pornit.current) / 1000)) : 0
  const song = songs.find((s) => s.id === songId)
  const ad = ads.find((a) => a.variant === varianta) ?? ads[0]
  const handle = (id: string) => clips.find((c) => c.id === id)?.handle ?? 'clip'

  return (
    <main className="ps-root">
      <div className="ps-layout">
        <aside className="ps-side">
          <section className="pl-glass ps-panel" aria-labelledby="ps-title">
            <div>
              <h1 id="ps-title" className="ps-title">Studio</h1>
              <p className="ps-sub">Press Generate and get 3 ads of 15 s. The track comes from your clips: if a fan filmed an artist, the ad opens with them.</p>
            </div>

            <div className="ps-group" role="group" aria-labelledby="ps-track-label">
              <span id="ps-track-label" className="ps-label">Track</span>
              {!songs.length && <p className="ps-muted">No tracks in the database.</p>}
              <div className="ps-tracks">
                {songs.length > 0 && (
                  <button
                    type="button"
                    className={`ps-track${!songId ? ' is-on' : ''}`}
                    aria-pressed={!songId}
                    onClick={() => setSongId('')}
                  >
                    <b>Automatic</b>
                    <small>the song heard in your approved clips; with several artists, each run takes the next one</small>
                  </button>
                )}
                {songs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`ps-track${s.id === songId ? ' is-on' : ''}`}
                    aria-pressed={s.id === songId}
                    onClick={() => setSongId(s.id)}
                  >
                    <b>{s.title ?? 'Untitled'}{s.artist ? ` · ${s.artist}` : ''}</b>
                    <small>
                      chorus {s.chorus_s != null ? minSec(s.chorus_s) : '?'}{s.bpm ? ` · ${Math.round(s.bpm)} BPM` : ''}
                    </small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ps-group">
              <span id="ps-open-label" className="ps-label">Opening shot</span>
              <div className="ps-seg" role="group" aria-labelledby="ps-open-label">
                <button type="button" className={!alegClip ? 'is-on' : ''} aria-pressed={!alegClip} onClick={() => modDeschidere(false)}>
                  By emotion
                </button>
                <button type="button" className={alegClip ? 'is-on' : ''} aria-pressed={alegClip} onClick={() => modDeschidere(true)}>
                  Pick a clip
                </button>
              </div>
              {alegClip ? (
                <label className="ps-field">
                  <span className="ps-sr">Opening clip</span>
                  <select value={hookId} onChange={(e) => setHookId(e.target.value)}>
                    <option value="">Automatic: each variant opens with its emotion</option>
                    {clips.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.handle ?? 'anonymous'} · {c.zone ?? '?'} · score {c.e_score?.toFixed(2) ?? '?'}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <small className="ps-muted">Each variant opens with its own emotion: explosion, energy, atmosphere.</small>
              )}
            </div>

            <p className="ps-muted ps-count">{clips.length} approved clips can go into the cut.</p>

            <button className="pl-btn ps-go" onClick={genereaza} disabled={!songs.length || busy || !!inLucru}>
              {inLucru ? `${STARE[job!.status]}… ${secunde} s` : 'Generate 3 ads'}
            </button>
            {err && <p className="err" role="alert">{err}</p>}
          </section>

          {recent.length > 0 && (
            <section className="pl-glass ps-panel ps-recent" aria-labelledby="ps-recent-title">
              <h2 id="ps-recent-title" className="ps-label">Recent runs</h2>
              <ul>
                {recent.map((j) => (
                  <li key={j.id}>
                    <button type="button" onClick={() => deschide(j)} className={job?.id === j.id ? 'is-on' : ''} aria-current={job?.id === j.id || undefined}>
                      <span className={`ps-dot ps-${j.status}`} aria-hidden />
                      <span className="ps-recent-name">
                        {j.songs?.title ?? 'Automatic'} · {new Date(j.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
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
          {job && (
            <section className="pl-glass ps-status" aria-live="polite">
              <span className={`ps-pill ps-${job.status}`}>{STARE[job.status]}</span>
              <span className="ps-muted">
                job {job.id.slice(0, 8)} · {job.song_id ? (songs.find((s) => s.id === job.song_id)?.title ?? 'track') : 'finding the track'}
              </span>
              {job.status === 'queued' && secunde > 15 && (
                <p className="ps-hint">The job is waiting in the queue. Rendering runs on David's laptop: <code>montaj/worker.py</code>.</p>
              )}
              {job.status === 'failed' && <p className="err">{job.error ?? 'Unknown error'}</p>}
            </section>
          )}

          {ad ? (
            <div className="ps-result">
              <figure className="pl-glass ps-preview">
                <div className="ps-video">
                  <video
                    key={ad.id}
                    src={ad.file_url ?? undefined}
                    poster={ad.thumb_url ?? undefined}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={`Variant ${ad.variant}`}
                  />
                  <span className="ps-video-tag">
                    {ad.variant} · {DESCHIDE[ad.hook_emotion ?? ''] ?? `opens with ${ad.hook_emotion ?? '?'}`}
                  </span>
                </div>
                <figcaption>
                  {ad.is_test ? <span className="pl-test">Test data</span> : <span />}
                  {ad.file_url && (
                    <a className="pl-btn pl-btn-ghost ps-dl" href={ad.file_url} download target="_blank" rel="noreferrer">
                      <Icon name="download" size={16} /> Download
                    </a>
                  )}
                </figcaption>
              </figure>

              <div className="ps-detail">
                <h2 className="ps-h2">{ads.length} {ads.length === 1 ? 'variant' : 'variants'} ready</h2>
                <div className="ps-tiles" role="group" aria-label="Variants">
                  {ads.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`ps-tile ps-emo-${a.hook_emotion ?? 'none'}${a.id === ad.id ? ' is-on' : ''}`}
                      aria-pressed={a.id === ad.id}
                      onClick={() => setVarianta(a.variant)}
                    >
                      <b>{a.variant}</b>
                      <span className={`pl-emo pl-emo-${a.hook_emotion ?? ''}`}>{EMOTIE[a.hook_emotion ?? ''] ?? a.hook_emotion ?? '?'}</span>
                      {a.is_test && <span className="pl-test">Test</span>}
                    </button>
                  ))}
                </div>

                {!!ad.clip_ids?.length && (
                  <section className="pl-glass ps-card">
                    <h3 className="ps-h3">Variant {ad.variant}, clips in order</h3>
                    <ol className="ps-cut">
                      {ad.clip_ids.map((id, i) => (
                        <li key={`${id}-${i}`}>{handle(id)}</li>
                      ))}
                    </ol>
                  </section>
                )}

                <p className="ps-muted ps-note">Edited automatically by PULSE from audience footage.</p>
              </div>
            </div>
          ) : (
            !job && (
              <section className="pl-glass ps-empty">
                <Icon name="film" size={28} />
                <p><b>No ads yet.</b> Pick a track and press Generate 3 ads. The 3 variants appear here.</p>
              </section>
            )
          )}

          {songId && <HartaHook songId={songId} chorus={song?.chorus_s ?? null} />}
        </div>
      </div>
    </main>
  )
}
