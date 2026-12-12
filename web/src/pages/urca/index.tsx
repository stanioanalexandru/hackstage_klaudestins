import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { getSavedCode, looksLikeCode, saveCode } from '../feed/api'
import type { Zone } from '../feed/types'
import { Backdrop, Icon, Logo, TabBar } from '../feed/ui'
import Progress from './Progress'
import { MAX_BYTES, MAX_SECONDS, ZONES, myClips, normalizeHandle, readDuration, rememberClip, uploadClip, type MyClip, type UploadError } from './api'
import './urca.css'

type Phase = 'form' | 'sending' | 'done'

const ERRORS: Record<UploadError, string> = {
  invalid_code: 'Codul nu există. Verifică brățara.',
  no_consent: 'Bifează acordul ca să poți urca clipul.',
  upload_failed: 'Upload-ul a picat. Verifică rețeaua și mai încearcă.',
  register_failed: 'Clipul s-a urcat, dar nu l-am putut înregistra. Mai încearcă.',
}

export default function Urca() {
  const [code, setCode] = useState(() => getSavedCode() ?? '')
  const [zone, setZone] = useState<Zone | ''>('')
  const [handle, setHandle] = useState('')
  const [consent, setConsent] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [duration, setDuration] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('form')
  const [clipId, setClipId] = useState<string | null>(null)
  const [doneHandle, setDoneHandle] = useState('')
  const [revisit, setRevisit] = useState(false) // deschis din „Clipurile tale”, nu imediat după upload
  const [mine, setMine] = useState<MyClip[]>(() => myClips())

  const codeOk = looksLikeCode(code)
  const handleOk = normalizeHandle(handle).length > 1
  const canSend = codeOk && zone !== '' && handleOk && consent && file !== null && !fileError

  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null
    setFile(null)
    setFileError(null)
    setDuration(null)
    if (!f) return
    if (!f.type.startsWith('video/')) return setFileError('Alege un fișier video.')
    if (f.size > MAX_BYTES) return setFileError(`Clipul are ${(f.size / 1024 / 1024).toFixed(0)} MB; maximum 50 MB.`)
    const d = await readDuration(f)
    if (d !== null && d > MAX_SECONDS + 0.5) return setFileError(`Clipul are ${Math.round(d)} s; maximum ${MAX_SECONDS} s.`)
    setDuration(d)
    setFile(f)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!canSend || !file || !zone) return
    setError(null)
    setPhase('sending')
    const res = await uploadClip({ code, zone, handle: normalizeHandle(handle), consent, file })
    if (res.ok) {
      saveCode(code) // același cod face votul din feed vot de festival
      const h = normalizeHandle(handle)
      if (res.clipId) rememberClip({ id: res.clipId, handle: h, zone, at: new Date().toISOString() })
      setMine(myClips())
      setClipId(res.clipId ?? null)
      setDoneHandle(h)
      setRevisit(false)
      setPhase('done')
    } else {
      setError(ERRORS[res.error ?? 'upload_failed'])
      setPhase('form')
    }
  }

  function reset() {
    setFile(null)
    setDuration(null)
    setConsent(false)
    setRevisit(false)
    setPhase('form')
  }

  function open(c: MyClip) {
    setClipId(c.id)
    setDoneHandle(c.handle)
    setRevisit(true)
    setPhase('done')
    window.scrollTo(0, 0)
  }

  if (phase === 'done') {
    return (
      <main className="pl pu-root">
        <Backdrop />
        <TabBar />
        <div className="pu-done">
          {!revisit && <div className="pu-done-icon"><Icon name="check" size={38} /></div>}
          <h1>{revisit ? 'Clipul tău' : 'Clipul a ajuns la noi'}</h1>
          <p>După ce e aprobat, apare în feed cu „filmat de {doneHandle}”.</p>
          {clipId && <Progress key={clipId} clipId={clipId} file={revisit ? null : file} />}
          <button className="pl-btn pu-primary" onClick={reset}>{revisit ? 'Urcă un clip nou' : 'Mai urcă un clip'}</button>
          {mine.length > 1 && <MyClips clips={mine.filter((c) => c.id !== clipId)} onOpen={open} />}
          <Link className="pu-link" to="/"><Icon name="arrow-left" size={16} /> Înapoi la feed</Link>
        </div>
      </main>
    )
  }

  return (
    <main className="pl pu-root">
      <Backdrop />
      <TabBar />
      <div className="pu-top">
        <Logo />
      </div>
      <span className="pl-eyebrow">Filmează. Urcă. Intră în reclamă.</span>
      <h1>Urcă un clip</h1>
      <p className="pu-sub">Cele mai bune momente ajung în reclama festivalului.</p>

      <form onSubmit={submit} className="pu-form">
        <label className="pu-field">
          <span>Codul de pe brățară</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
            maxLength={8}
            placeholder="ex. K7MXR2QP"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="pu-code"
          />
          {code.length === 8 && !codeOk && <small className="err">8 caractere, fără 0, O, 1, I sau L.</small>}
        </label>

        <fieldset className="pu-field">
          <span>Unde ai filmat?</span>
          <div className="pu-zones">
            {ZONES.map((z) => (
              <button
                key={z.value}
                type="button"
                className={`pl-chip ${zone === z.value ? 'is-on' : ''}`}
                onClick={() => setZone(z.value)}
              >
                {z.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="pu-field">
          <span>Numele tău pe Instagram / TikTok</span>
          <input
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="@numele_tau"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
          />
          <small>Apare în reclamă: „filmat de {normalizeHandle(handle) || '@…'}”.</small>
        </label>

        <label className="pu-field">
          <span>Clipul</span>
          <input className="pu-file-input" type="file" accept="video/*" onChange={pickFile} />
          <span className={`pu-drop ${file ? 'has-file' : ''}`}>
            <Icon name={file ? 'check' : 'upload'} size={26} />
            {file ? (
              <>
                <strong>{file.name}</strong>
                <small>
                  {(file.size / 1024 / 1024).toFixed(1)} MB{duration !== null ? ` · ${duration.toFixed(0)} s` : ''} · apasă ca să schimbi
                </small>
              </>
            ) : (
              <>
                <strong>Alege clipul din telefon</strong>
                <small>maximum 30 s și 50 MB, de preferat vertical</small>
              </>
            )}
          </span>
          {fileError && <small className="err">{fileError}</small>}
        </label>

        <label className="pu-consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Sunt de acord ca PULSE și festivalul să folosească acest clip în feed și în reclame generate automat.
            Oamenii din clip știu că filmez.
          </span>
        </label>

        {error && <p className="err">{error}</p>}

        <button className="pl-btn pu-primary" type="submit" disabled={!canSend || phase === 'sending'}>
          {phase === 'sending' ? 'Se urcă…' : 'Urcă clipul'}
        </button>
      </form>

      {mine.length > 0 && <MyClips clips={mine} onOpen={open} />}
    </main>
  )
}

const ZONE_LABEL = Object.fromEntries(ZONES.map((z) => [z.value, z.label])) as Record<Zone, string>

function when(iso: string): string {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  const t = d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
  return today ? `azi, ${t}` : `${d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}, ${t}`
}

// Clipurile urcate de pe acest telefon: omul revine și vede dacă a intrat în reclamă.
function MyClips({ clips, onOpen }: { clips: MyClip[]; onOpen: (c: MyClip) => void }) {
  return (
    <section className="pu-mine">
      <h2>Clipurile tale</h2>
      <ul>
        {clips.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => onOpen(c)}>
              <Icon name="play" size={16} />
              <span>
                <strong>{ZONE_LABEL[c.zone] ?? c.zone}</strong>
                <small>{when(c.at)} · {c.handle}</small>
              </span>
              <em>Vezi drumul clipului</em>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
