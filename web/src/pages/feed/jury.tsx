import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { Icon } from './ui'

// Acces pentru juriu fără email și parolă: link-ul din formularul de hand-in, /#jury=<parola contului de juriu>.
// Parola stă doar în link (după #, deci nu ajunge la server și nu e în cod sau în git). Contul de juriu e un cont
// de echipă obișnuit; în folosirea reală fiecare om din echipă se loghează cu contul lui.
export const JURY_EMAIL = 'juriu@pulse-demo.ro'

const KEY_STORE = 'pulse-jury-key'

// Citește cheia din #jury=… o singură dată, o ține pe durata tab-ului și o scoate din bara de adrese.
function takeJuryKey(): string | null {
  const m = window.location.hash.match(/^#jury=(.+)$/)
  if (m) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    let k = m[1]
    try {
      k = decodeURIComponent(k)
    } catch {
      /* rămâne cum a venit */
    }
    sessionStorage.setItem(KEY_STORE, k)
    return k
  }
  return sessionStorage.getItem(KEY_STORE)
}

// Buton „Jury” în bara de navigare publică (feed, upload, ranking). Cu link-ul de juriu: un click.
// Fără link: juriul scrie codul din formularul de hand-in. Se deschide singur când pagina vine cu #jury=.
export function JuryButton({ className }: { className: string }) {
  const [fromLink] = useState(() => window.location.hash.startsWith('#jury='))
  const [key, setKey] = useState(takeJuryKey)
  const [open, setOpen] = useState(fromLink)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const navigate = useNavigate()

  const openGate = async () => {
    const { data } = await supabase.auth.getSession()
    if (data.session?.user.email === JURY_EMAIL) navigate('/studio')
    else setOpen(true)
  }

  const enter = async (password: string) => {
    setBusy(true)
    setErr(null)
    const { error } = await supabase.auth.signInWithPassword({ email: JURY_EMAIL, password })
    setBusy(false)
    if (error) {
      sessionStorage.removeItem(KEY_STORE)
      setKey(null)
      setErr('That jury code did not work. It is in the PULSE hand-in description.')
      return
    }
    sessionStorage.setItem(KEY_STORE, password)
    navigate('/studio')
  }

  return (
    <>
      <button type="button" className={className} onClick={openGate}>
        <span className="pl-tab-icon"><Icon name="shield" size={22} /></span>
        <span className="pl-tab-label">Jury</span>
      </button>
      {open && (
        <div className="pl pl-jury" role="dialog" aria-modal="true" aria-labelledby="pl-jury-title" onClick={() => setOpen(false)}>
          <form
            className="pl-jury-card pl-glass"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault()
              void enter(key ?? code.trim())
            }}
          >
            <div className="pl-jury-head">
              <span className="pl-jury-kicker">Jury access</span>
              <button type="button" className="pl-iconbtn" onClick={() => setOpen(false)} aria-label="Close">
                <Icon name="close" size={18} />
              </button>
            </div>
            <h2 id="pl-jury-title">See how PULSE makes the ads</h2>
            <p>
              Opens the crew tools: Studio, where ads are generated from the crowd&apos;s footage, plus Ads and Moderation.
              In real use, every crew member signs in with their own account.
            </p>
            {!key && (
              <label className="pl-jury-field">
                <span>Jury code (in the hand-in description)</span>
                <input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoFocus required />
              </label>
            )}
            {err && <p className="err" role="alert">{err}</p>}
            <button type="submit" className="pl-btn" disabled={busy || (!key && !code.trim())}>
              {busy ? 'Opening…' : 'Enter Studio as jury'} <Icon name="arrow-up-right" size={14} />
            </button>
            <button type="button" className="pl-jury-skip" onClick={() => setOpen(false)}>
              Watch the public app first
            </button>
          </form>
        </div>
      )}
    </>
  )
}

// Bandă în uneltele echipei (/studio, /admin) cât timp e logat contul de juriu.
export function JuryBanner() {
  const [jury, setJury] = useState(false)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setJury(s?.user.email === JURY_EMAIL))
    return () => data.subscription.unsubscribe()
  }, [])
  if (!jury) return null
  return (
    <p className="pl-jury-banner" role="note">
      <b>Jury demo</b> · In real use, every crew member signs in with their own account.
    </p>
  )
}
