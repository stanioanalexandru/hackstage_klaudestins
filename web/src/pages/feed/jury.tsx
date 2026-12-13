import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { Icon } from './ui'

// Acces pentru juriu fără email și parolă: link-ul din formularul de hand-in, /#jury=<parola contului de juriu>.
// Parola stă doar în link (după #, deci nu ajunge la server și nu e în cod sau în git). Contul de juriu e un cont
// de echipă obișnuit; în folosirea reală fiecare om din echipă se loghează cu contul lui.
export const JURY_EMAIL = 'juriu@pulse-demo.ro'

// Citește cheia din #jury=… o singură dată și o scoate din bara de adrese, ca să nu rămână pe ecran.
function takeJuryKey(): string | null {
  const m = window.location.hash.match(/^#jury=(.+)$/)
  if (!m) return null
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  try {
    return decodeURIComponent(m[1])
  } catch {
    return m[1]
  }
}

export function JuryGate() {
  const [key] = useState(takeJuryKey)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState(key !== null)
  const navigate = useNavigate()
  if (!open || !key) return null

  const enter = async () => {
    setBusy(true)
    setErr(null)
    const { error } = await supabase.auth.signInWithPassword({ email: JURY_EMAIL, password: key })
    setBusy(false)
    if (error) setErr('This jury link is not active. Use the crew sign-in at /studio instead.')
    else navigate('/studio')
  }

  return (
    <div className="pl-jury" role="dialog" aria-modal="true" aria-labelledby="pl-jury-title">
      <div className="pl-jury-card pl-glass">
        <span className="pl-jury-kicker">Jury access</span>
        <h2 id="pl-jury-title">See how PULSE makes the ads</h2>
        <p>
          One click opens the crew tools: Studio, where ads are generated from the crowd&apos;s footage, and Moderation.
          In real use, every crew member signs in with their own account.
        </p>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="pl-jury-actions">
          <button type="button" className="pl-btn" onClick={enter} disabled={busy}>
            {busy ? 'Opening…' : 'Enter Studio as jury'} <Icon name="arrow-up-right" size={14} />
          </button>
          <button type="button" className="pl-jury-skip" onClick={() => setOpen(false)}>
            Watch the feed first
          </button>
        </div>
      </div>
    </div>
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
