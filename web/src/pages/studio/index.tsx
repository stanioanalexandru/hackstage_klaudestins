import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import HartaHook from './HartaHook'
import './studio.css'

type Song = { id: string; title: string | null; artist: string | null; bpm: number | null; chorus_s: number | null }
type Clip = { id: string; handle: string | null; zone: string | null; e_score: number | null }
type Job = { id: string; song_id: string; hook_clip_id: string | null; status: 'queued' | 'running' | 'done' | 'failed'; error: string | null; created_at: string }
type Ad = { id: string; variant: 'A' | 'B' | 'C'; hook_emotion: string | null; file_url: string | null; thumb_url: string | null; is_test: boolean | null; clip_ids: string[] | null }

const EMOTIE: Record<string, string> = { explozie: 'Explozie', energie: 'Energie', atmosfera: 'Atmosferă' }
const STARE: Record<Job['status'], string> = { queued: 'În coadă', running: 'Se montează', done: 'Gata', failed: 'A eșuat' }

export default function Studio() {
  const [songs, setSongs] = useState<Song[]>([])
  const [clips, setClips] = useState<Clip[]>([])
  const [songId, setSongId] = useState('')
  const [hookId, setHookId] = useState('')
  const [job, setJob] = useState<Job | null>(null)
  const [ads, setAds] = useState<Ad[]>([])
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
      if (s.error) setErr(`Nu pot citi piesele: ${s.error.message}`)
      setSongs(s.data ?? [])
      setSongId((id) => id || s.data?.[0]?.id || '')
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
      .insert({ song_id: songId, hook_clip_id: hookId || null }).select().single()
    setBusy(false)
    if (error) return setErr(`Nu pot crea job-ul: ${error.message}`)
    pornit.current = Date.now()
    setJob(data as Job)
  }

  function deschide(j: Job) {
    setAds([])
    pornit.current = new Date(j.created_at).getTime()
    setJob(j)
  }

  const inLucru = job && (job.status === 'queued' || job.status === 'running')
  const secunde = inLucru ? Math.max(0, Math.round((now - pornit.current) / 1000)) : 0
  const song = songs.find((s) => s.id === songId)

  return (
    <main className="ps-root">
      <h1 className="ps-title">Studio</h1>
      <p className="ps-sub">Alegi piesa, apeși „Generează reclame” și primești 3 variante de 15 s, fiecare cu alt început.</p>

      <section className="ps-card">
        <label className="ps-field">
          <span>Piesa</span>
          <select value={songId} onChange={(e) => setSongId(e.target.value)} disabled={!songs.length}>
            {!songs.length && <option>Nu există piese în baza de date</option>}
            {songs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title ?? 'Fără titlu'}{s.artist ? ` · ${s.artist}` : ''}
              </option>
            ))}
          </select>
          {song && (
            <small>Refrenul începe la {song.chorus_s ?? '?'} s{song.bpm ? ` · ${Math.round(song.bpm)} BPM` : ''}</small>
          )}
        </label>

        <label className="ps-field">
          <span>Primul plan (hook)</span>
          <select value={hookId} onChange={(e) => setHookId(e.target.value)}>
            <option value="">Automat: fiecare variantă începe cu eticheta ei</option>
            {clips.map((c) => (
              <option key={c.id} value={c.id}>
                {c.handle ?? 'anonim'} · {c.zone ?? '?'} · scor {c.e_score?.toFixed(2) ?? '?'}
              </option>
            ))}
          </select>
          <small>{clips.length} clipuri aprobate pot intra în montaj</small>
        </label>

        <button className="ps-go" onClick={genereaza} disabled={!songId || busy || !!inLucru}>
          {inLucru ? `${STARE[job!.status]}… ${secunde} s` : 'Generează reclame'}
        </button>
        {err && <p className="err">{err}</p>}
      </section>

      {job && (
        <section className="ps-status">
          <span className={`ps-pill ps-${job.status}`}>{STARE[job.status]}</span>
          <span className="ps-muted">job {job.id.slice(0, 8)}</span>
          {job.status === 'queued' && secunde > 15 && (
            <p className="ps-hint">Job-ul stă în coadă. Montajul rulează pe laptopul lui David: <code>montaj/worker.py</code>.</p>
          )}
          {job.status === 'failed' && <p className="err">{job.error ?? 'Eroare necunoscută'}</p>}
        </section>
      )}

      {ads.length > 0 && (
        <section className="ps-grid">
          {ads.map((a) => (
            <figure key={a.id} className="ps-ad">
              <video src={a.file_url ?? undefined} poster={a.thumb_url ?? undefined} controls playsInline preload="metadata" />
              <figcaption>
                <strong>Varianta {a.variant}</strong>
                <span>începe cu {EMOTIE[a.hook_emotion ?? ''] ?? a.hook_emotion}</span>
                {a.is_test && <span className="ps-test">date de test</span>}
                {a.file_url && <a href={a.file_url} download target="_blank" rel="noreferrer">Descarcă</a>}
              </figcaption>
            </figure>
          ))}
        </section>
      )}
      {ads.length > 0 && <p className="ps-muted ps-note">Montaj generat automat de PULSE din filmările publicului.</p>}

      {songId && <HartaHook songId={songId} chorus={song?.chorus_s ?? null} />}

      {recent.length > 0 && (
        <section className="ps-recent">
          <h2>Ultimele generări</h2>
          <ul>
            {recent.map((j) => (
              <li key={j.id}>
                <button onClick={() => deschide(j)} className={job?.id === j.id ? 'ps-active' : ''}>
                  <span className={`ps-dot ps-${j.status}`} />
                  {j.songs?.title ?? 'piesă'} · {new Date(j.created_at).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}
                  <span className="ps-muted"> · {STARE[j.status]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
