import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import Login from './Login'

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

  if (loading) return <main>Se încarcă…</main>
  if (!session) return <Login />
  return (
    <>
      <button onClick={() => supabase.auth.signOut()} style={{ position: 'fixed', top: 8, right: 8 }}>Ieșire</button>
      {children}
    </>
  )
}
