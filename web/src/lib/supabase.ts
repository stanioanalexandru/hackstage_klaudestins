import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.SUPABASE_URL
const key = import.meta.env.SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  console.warn('PULSE: lipsesc SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY din .env; folosesc valori de umplutură.')
}

export const supabase = createClient(url || 'http://localhost:54321', key || 'placeholder-anon-key')
