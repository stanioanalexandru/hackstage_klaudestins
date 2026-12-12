# Marian · 12:45
- În lucru: M7 pe branch `marian/m7` (așteaptă acordul pentru `tags` în `moments`); K1 deploy la final
- Gata, pe main: M1, M2, M3, M5, M8 (limite la vot, rulat în Supabase), M4 `analiza/importa.py camera`, M6 `analiza/importa.py demo`
- Blocat: nimic
- Am nevoie de la: David și Alex, acord pentru câmpul nou `tags` în `clips.moments` (M7); oricine, filmări reale pentru reglaj
- De știut: stil = CSS simplu (fără Tailwind); fiecare pagină e `web/src/pages/<nume>/index.tsx` cu `export default`
- De știut: clientul Supabase e în `web/src/lib/supabase.ts` (`import { supabase } from '../../lib/supabase'`)
- De știut: `.env` folosește cheile noi Supabase: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (web), `SUPABASE_SECRET_KEY` (doar montaj/analiza, fost service_role). Vezi `.env.example`
- De știut: worker-ul de analiză: `analiza/.venv/bin/python analiza/worker.py` (trebuie să ruleze ca clipurile să devină `ready`). Clipuri sub 3 s dau un moment mai scurt de 3 s
- De știut: cont de test pentru /admin și /studio: `admin@pulse-demo.ro`; parola o cereți de la Marian (nu e în git)
