import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { Icon } from './ui'

// Acces pentru juriu, fără cod: butonul „Jury” cere contul de juriu prin jury_login() (Supabase) și se loghează cu el.
// Parola nu e în cod sau în git: stă în tabelul jury_access. După jurizare, `delete from jury_access` închide accesul.
// În folosirea reală fiecare om din echipă se loghează cu contul lui.
export const JURY_EMAIL = 'juriu@pulse-demo.ro'

// Buton „Jury” în bara de navigare publică (feed, upload, ranking): un click și juriul e în Studio.
export function JuryButton({ className }: { className: string }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const navigate = useNavigate()

  const enter = async () => {
    setBusy(true)
    setErr(null)
    const { data: s } = await supabase.auth.getSession()
    if (s.session?.user.email === JURY_EMAIL) return navigate('/studio')
    const { data, error } = await supabase.rpc('jury_login')
    const acc = Array.isArray(data) ? (data[0] as { email: string; password: string } | undefined) : undefined
    const login = acc && !error ? await supabase.auth.signInWithPassword(acc) : null
    setBusy(false)
    if (!login || login.error) setErr('Jury access is closed right now.')
    else navigate('/studio')
  }

  return (
    <>
      <button type="button" className={className} onClick={enter} disabled={busy} aria-label="Jury: open the crew Studio">
        <span className="pl-tab-icon"><Icon name="shield" size={22} /></span>
        <span className="pl-tab-label">{busy ? 'Opening' : 'Jury'}</span>
      </button>
      {err && (
        <p className="pl-jury-err pl-glass" role="alert" onClick={() => setErr(null)}>
          {err}
        </p>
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
