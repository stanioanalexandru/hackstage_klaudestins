# Marian · 12:15
- În lucru: K1 deploy Vercel; urmează M4 import din camere
- Gata, pe main: M1 schelet `web/` (fără deploy), M2 schema rulată în Supabase, M3 `analiza/` (worker: uploaded → ready), M5 `/admin` (aprobă, ascunde, fixează)
- Blocat: nimic
- Am nevoie de la: David, clipurile de test (K3) și o filmare lungă de 2 min pentru M4
- De știut: stil = CSS simplu (fără Tailwind); fiecare pagină e `web/src/pages/<nume>/index.tsx` cu `export default`
- De știut: clientul Supabase e în `web/src/lib/supabase.ts` (`import { supabase } from '../../lib/supabase'`)
- De știut: `.env` folosește cheile noi Supabase: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (web), `SUPABASE_SECRET_KEY` (doar montaj/analiza, fost service_role). Vezi `.env.example`
- De știut: worker-ul de analiză: `analiza/.venv/bin/python analiza/worker.py` (trebuie să ruleze ca clipurile să devină `ready`). Clipuri sub 3 s dau un moment mai scurt de 3 s
