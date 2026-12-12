import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Backdrop, Logo } from '../pages/feed/ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setError(error.message)
  }

  return (
    <div className="pl ps-login">
      <Backdrop />
      <form onSubmit={submit} className="pl-glass ps-login-card">
        <Logo className="ps-login-logo" />
        <h1>Crew sign in</h1>
        <p className="ps-login-sub">Studio and moderation are for the festival crew only.</p>
        <label>
          Email
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <button type="submit" className="pl-btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}
