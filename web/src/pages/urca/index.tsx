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
  invalid_code: 'This code does not exist. Check your wristband.',
  no_consent: 'Tick the consent box to upload the clip.',
  upload_failed: 'The upload failed. Check your connection and try again.',
  register_failed: 'The clip was uploaded, but we could not register it. Try again.',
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

  // Only for display: how many of the three parts of the form are filled in.
  const parts = [codeOk, zone !== '' && handleOk, file !== null && !fileError && consent]
  const partsDone = parts.filter(Boolean).length

  // Errors that belong to one field are shown next to it; the rest above the button.
  const codeError = error === ERRORS.invalid_code ? error : null
  const consentError = error === ERRORS.no_consent ? error : null
  const formError = error && !codeError && !consentError ? error : null

  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null
    setFile(null)
    setFileError(null)
    setDuration(null)
    if (!f) return
    if (!f.type.startsWith('video/')) return setFileError('Choose a video file.')
    if (f.size > MAX_BYTES) return setFileError(`The clip is ${(f.size / 1024 / 1024).toFixed(0)} MB; maximum 50 MB.`)
    const d = await readDuration(f)
    if (d !== null && d > MAX_SECONDS + 0.5) return setFileError(`The clip is ${Math.round(d)} s long; maximum ${MAX_SECONDS} s.`)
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
        <div className="pu-top">
          <Logo />
          {!revisit && <span className="pu-top-ok"><Icon name="check" size={15} /> Uploaded</span>}
        </div>
        <div className="pu-done">
          <div className="pu-done-head">
            {!revisit && <div className="pu-done-icon"><Icon name="check" size={26} /></div>}
            <div>
              <h1>{revisit ? 'Your clip' : 'Your clip reached us'}</h1>
              <p>Once approved, it appears in the feed as “shot by {doneHandle}”.</p>
            </div>
          </div>
          {clipId && <Progress key={clipId} clipId={clipId} file={revisit ? null : file} />}
          <div className="pu-actions">
            <button type="button" className="pl-btn" onClick={reset}>{revisit ? 'Upload a new clip' : 'Upload another'}</button>
            <Link className="pl-btn pl-btn-ghost" to="/"><Icon name="arrow-left" size={16} /> Back to feed</Link>
          </div>
          {mine.length > 1 && <MyClips clips={mine.filter((c) => c.id !== clipId)} onOpen={open} />}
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
        <span className="pu-count">{partsDone} of 3 ready</span>
      </div>
      <div className="pu-segs" aria-hidden>
        {parts.map((ok, i) => (
          <i key={i} className={ok ? 'is-on' : ''} />
        ))}
      </div>

      <span className="pl-eyebrow">Film. Upload. Get in the ad.</span>
      <h1>Your moment could be in the ad</h1>
      <p className="pu-sub">The best moments end up in the festival’s ad.</p>

      <form onSubmit={submit} className="pu-form">
        <section className="pu-card pl-glass">
          <div className="pu-field">
            <label htmlFor="pu-code">Wristband code</label>
            <input
              id="pu-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
              maxLength={8}
              placeholder="e.g. K7MXR2QP"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="pu-code"
              aria-invalid={(code.length === 8 && !codeOk) || !!codeError}
              aria-describedby="pu-code-help"
            />
            <div id="pu-code-help" aria-live="polite">
              {code.length === 8 && !codeOk && <small className="err">8 characters, no 0, O, 1, I or L.</small>}
              {codeError && <small className="err">{codeError}</small>}
              {code.length < 8 && <small>8 characters, printed on your wristband.</small>}
            </div>
            {codeOk && !codeError && (
              <div className="pu-ok">
                <span className="pu-ok-icon"><Icon name="ticket" size={20} /></span>
                <span>
                  <b>Code {code} looks right</b>
                  <small>We check it when you upload. After that, your votes in the feed count as festival votes.</small>
                </span>
              </div>
            )}
          </div>
        </section>

        <section className="pu-card pl-glass">
          <fieldset className="pu-field">
            <legend>Where did you film it?</legend>
            <div className="pu-zones">
              {ZONES.map((z) => (
                <button
                  key={z.value}
                  type="button"
                  aria-pressed={zone === z.value}
                  className={`pl-chip ${zone === z.value ? 'is-on' : ''}`}
                  onClick={() => setZone(z.value)}
                >
                  {z.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="pu-field">
            <label htmlFor="pu-handle">Your Instagram or TikTok</label>
            <input
              id="pu-handle"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@your_name"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="pu-handle-help"
            />
            <small id="pu-handle-help">Shown in the ad as “shot by {normalizeHandle(handle) || '@…'}”.</small>
          </div>
        </section>

        <section className="pu-card pl-glass">
          <div className="pu-field">
            <span className="pu-label" id="pu-file-label">Your clip</span>
            <label className="pu-file">
              <input
                className="pu-file-input"
                type="file"
                accept="video/*"
                onChange={pickFile}
                aria-labelledby="pu-file-label pu-file-text"
                aria-describedby={fileError ? 'pu-file-err' : undefined}
              />
              <span className={`pu-drop ${file ? 'has-file' : ''}`}>
                <span className="pu-drop-icon"><Icon name={file ? 'check' : 'upload'} size={26} /></span>
                {file ? (
                  <span id="pu-file-text" className="pu-drop-text">
                    <strong>{file.name}</strong>
                    <small>
                      {(file.size / 1024 / 1024).toFixed(1)} MB{duration !== null ? ` · ${duration.toFixed(0)} s` : ''} · tap to change
                    </small>
                  </span>
                ) : (
                  <span id="pu-file-text" className="pu-drop-text">
                    <strong>Choose your clip</strong>
                    <small>Up to {MAX_SECONDS} s and 50 MB, vertical if you can</small>
                  </span>
                )}
              </span>
            </label>
            {fileError && <small id="pu-file-err" className="err" role="alert">{fileError}</small>}
            {!file && (
              <ul className="pu-tips">
                <li><b>Vertical</b>hold it upright</li>
                <li><b>On the drop</b>that’s the energy</li>
                <li><b>With sound</b>it counts in the score</li>
              </ul>
            )}
          </div>

          <div className="pu-field">
            <label className="pu-consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                aria-describedby={consentError ? 'pu-consent-err' : undefined}
              />
              <span>
                I agree that PULSE and the festival may use this clip in the feed and in automatically generated ads.
                The people in the clip know I am filming.
              </span>
            </label>
            {consentError && <small id="pu-consent-err" className="err" role="alert">{consentError}</small>}
          </div>
        </section>

        {formError && <p className="err pu-form-err" role="alert">{formError}</p>}

        <button className="pl-btn pu-primary" type="submit" disabled={!canSend || phase === 'sending'}>
          {phase === 'sending' ? 'Uploading…' : (
            <>
              <Icon name="upload" size={18} /> Upload the clip
            </>
          )}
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
  const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return today ? `today, ${t}` : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${t}`
}

// Clipurile urcate de pe acest telefon: omul revine și vede dacă a intrat în reclamă.
function MyClips({ clips, onOpen }: { clips: MyClip[]; onOpen: (c: MyClip) => void }) {
  return (
    <section className="pu-mine">
      <h2>Your clips</h2>
      <ul>
        {clips.map((c) => (
          <li key={c.id}>
            <button type="button" className="pu-mine-row pl-glass" onClick={() => onOpen(c)}>
              <span className="pu-mine-icon"><Icon name="play" size={16} filled /></span>
              <span>
                <strong>{ZONE_LABEL[c.zone] ?? c.zone}</strong>
                <small>{when(c.at)} · {c.handle}</small>
              </span>
              <em>See the clip’s journey <Icon name="arrow-up-right" size={14} /></em>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
