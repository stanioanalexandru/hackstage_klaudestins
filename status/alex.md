# Alex · 13:20
- În lucru: A5 (voturi reale cu QR) și A6 (pitch)
- Gata, pe main: A1 feed, A2 feed pe Supabase, A3 /urca cu upload real, A4 /clasament
- Blocat: nimic
- Am nevoie de la: nimic acum
- De știut: view-urile `clip_scores` și `ad_scores` sunt rulate în Supabase (migrarea 20261212_1300_alex_scores_views.sql); Marian le poate folosi în /admin
- De știut: view-urile respectă RLS (security_invoker): publicul vede doar clipurile aprobate și `ready`
- De știut: clipul meu de test din `clips` are handle @pulse_test și is_test = true
- De știut: testat cap-coadă în browser pe desktop; nu încă pe telefon real, pe date mobile
