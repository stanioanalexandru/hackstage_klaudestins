# Marian · 11:58
- În lucru: M3 `analiza/` (selftest OK, merge cap-coadă pe un clip de test); K1 deploy Vercel
- Gata, pe main: M1 schelet `web/` (fără deploy), M2 schema rulată în Supabase (tabele, bucket-uri `uploads`/`media`, `register_clip`, `cast_vote`, 50 coduri)
- Blocat: nimic
- Am nevoie de la: nimic deocamdată
- De știut: stil = CSS simplu (fără Tailwind); fiecare pagină e `web/src/pages/<nume>/index.tsx` cu `export default`
- De știut: clientul Supabase e în `web/src/lib/supabase.ts` (`import { supabase } from '../../lib/supabase'`)
- De știut: `.env` folosește cheile noi Supabase: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (web), `SUPABASE_SECRET_KEY` (doar montaj/analiza, fost service_role). Vezi `.env.example`
