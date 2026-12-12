# Marian · 12:05
- În lucru: M1 schelet `web/`, M2 schema `supabase/`, M3 `analiza/` (în paralel)
- Gata, pe main: schelet `web/` (M1, fără deploy încă)
- Blocat: M2 așteaptă rularea SQL în Supabase; deploy Vercel
- Am nevoie de la: nimic deocamdată
- De știut: stil = CSS simplu (fără Tailwind); fiecare pagină e `web/src/pages/<nume>/index.tsx` cu `export default`
- De știut: clientul Supabase e în `web/src/lib/supabase.ts` (`import { supabase } from '../../lib/supabase'`)
- De știut: `.env` folosește cheile noi Supabase: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (web), `SUPABASE_SECRET_KEY` (doar montaj/analiza, fost service_role). Vezi `.env.example`
