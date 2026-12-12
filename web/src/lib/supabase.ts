import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  console.warn('PULSE: lipsesc VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY din .env; folosesc valori de umplutură.')
}

export const supabase = createClient(url || 'http://localhost:54321', key || 'placeholder-anon-key')
