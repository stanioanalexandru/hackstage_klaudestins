import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import Login from './Login'
import { StaffShell } from '../pages/feed/ui'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (loading) return <div className="pl ps-login"><p className="ps-login-sub">Loading…</p></div>
  if (!session) return <Login />
  return <StaffShell onSignOut={() => supabase.auth.signOut()}>{children}</StaffShell>
}
