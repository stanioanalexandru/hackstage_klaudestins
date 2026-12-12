# Alex · 14:50
- În lucru: nimic nou; următoarea îmbunătățire de produs
- Gata, pe main: A1, A2, A3, A4, ecranul de după upload, /clasament?ecran=1, README, pitch/ fără QR, kit Magenta, `TabBar` (bara de jos nouă pe feed, /urca, /clasament), A8 (Thompson sampling: feed-ul pune mai sus varianta care ține publicul; /clasament și ecranul mare arată „Varianta B e cea mai bună cu X%”); /urca: drumul clipului (momentul redat în buclă, aprobat, locul în clasament, „ești în reclama B, 78% șanse”) și „Clipurile tale”; feed: clipul se vede întreg, la raportul lui (9:16 rămâne 9:16), și nimic nu mai stă peste el (pe telefon barele sunt deasupra și dedesubt; pe laptop navigarea e un dock în stânga, info în stânga clipului, Vote în dreapta)
- Blocat: nimic
- De știut: serverul vechi de pe :5180 (pornit la 11:42) nu vede cheile noi din `.env` și arată datele de test; trebuie repornit (`npm run dev` în `web/`)
- Am nevoie de la: David, motorul de selecție cu `liquid/d1.3-ultra` (OpenRouter, fără model de rezervă): `judecator.py` e verificat cu modelul real pe `date_test.py` (3 variante, ~4,5 s fiecare), ți-l trimite Alex; în `reclame.py` se schimbă un singur apel. Fără cheie sau dacă modelul pică, rămâne selecția de acum
- Am nevoie de la: David, `OPENROUTER_API_KEY` în `.env` pe laptopul tău (cheia o ai de la Alex, nu în git și nu în `web/`)
- De știut: kitul vizual e în `web/src/pages/feed/theme.css` + `ui.tsx` (Icon, Backdrop, Logo, TabBar, StaffShell); /clasament are jos linkul „Echipa festivalului: Studio”
- De știut: `clip_progress(clip_id)` (migrarea 20261212_1219), `clip_scores` și `ad_scores` sunt rulate în Supabase
- De știut: clipurile mele de test au handle @pulse_test și is_test = true; aplicația rulează local până la final (fără Vercel); K4 e încă deschis
