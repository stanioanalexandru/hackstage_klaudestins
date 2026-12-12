import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

// true doar pentru conturile din tabelul `staff`. Cât nu știm sau dacă verificarea pică: false, ca pentru public.
function useStaff(): boolean {
  const [staff, setStaff] = useState(false)
  useEffect(() => {
    let stop = false
    let userId: string | null = null
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      const id = session?.user.id ?? null
      if (id === userId) return
      userId = id
      setStaff(false)
      if (!id) return
      // în afara callback-ului: supabase-js se blochează dacă îi cerem ceva chiar din el
      setTimeout(async () => {
        const { data: ok } = await supabase.rpc('is_staff')
        if (!stop && userId === id) setStaff(ok === true)
      }, 0)
    })
    return () => {
      stop = true
      data.subscription.unsubscribe()
    }
  }, [])
  return staff
}

// Reclamele se văd doar în varianta pentru echipă (`?crew=1`, din bara Crew) și doar cu cont de echipă.
// Pagina publică nu le arată niciodată, nici în browserul în care e logată echipa.
export function useCrewView(): boolean {
  const [params] = useSearchParams()
  const staff = useStaff()
  return staff && params.has('crew')
}
