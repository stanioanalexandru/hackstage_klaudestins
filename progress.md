# PULSE · progres pe task-uri

Instantaneu la 12:15, din `status/*.md` de pe branch-uri și din `git log`. Sursa de adevăr rămâne fișierul de status al fiecăruia; aici e doar vederea de ansamblu. Îl actualizează Marian.

Legendă: ✅ gata, pe main · 🔄 în lucru · ⚠️ parțial / blocat · ⏳ de făcut · ❓ neverificat

## Pe scurt

| Om | Gata | În lucru | Urmează | Așteaptă de la |
| --- | --- | --- | --- | --- |
| Marian | K1 parțial, M1, M2, M3, M5 | K1 deploy Vercel | M4 import camere, M6 set demo | David: clipuri reale + filmare de 2 min |
| David | K2, D1, D2, D3 | D4 `/studio` | D5 pre-randare | Alex: răspuns muzică (Art. 9.1) |
| Alex | A1, A2, A3, A4, README | A6 pitch (lipsește QR) | A5 voturi la mese (17:15) | Marian: URL Vercel pentru QR |

**Drumul critic acum:** URL-ul Vercel (K1). Deblochează QR-ul lui Alex, testul pe telefon și T2.

## Marian · analiza și platforma

| ID | Task | Stare | Note |
| --- | --- | --- | --- |
| K1 | Supabase + Vercel, invitații | 🔄 | Supabase gata; deploy Vercel în lucru |
| M1 | Schelet `web/`, rute, client Supabase | ✅ | Fără deploy încă (vezi K1) |
| M2 | Schema, `register_clip`, `cast_vote`, coduri | ✅ | Rulată în Supabase |
| M3 | `analiza/`: H.264 9:16, thumbnail, scor, momente | ✅ | Worker: `analiza/.venv/bin/python analiza/worker.py` |
| M4 | Import din camere, reglare ponderi | ⏳ | Așteaptă filmarea lungă de la David |
| M5 | `/admin`: aprobă, ascunde, fixează | ✅ | |
| M6 | Set demo marcat `is_test` | ⏳ | După T3 |
| M7–M8 | P1: analiza v2, anti-bot | ⏳ | După 20:00 |

## David · montajul

| ID | Task | Stare | Note |
| --- | --- | --- | --- |
| K2 | ffmpeg instalat | ✅ | |
| K3 | 15 clipuri + 2–3 piese de test | ⚠️ | Doar date sintetice (`montaj/date_test.py`); lipsesc clipuri și piese reale |
| D1 | Montaj simplu 15 s | ✅ | |
| D2 | 3 variante după etichetă, pe beat | ✅ | |
| D3 | Legat de Supabase: `jobs` → 3 rânduri în `ads` | ✅ | ~18 s pe job |
| D4 | `/studio` | 🔄 | Build trece, se testează în browser |
| D5 | Pre-randare + timp de generare | ⏳ | După T3 |
| D6–D8 | P1: sync pe piesă, hartă hook, sponsor | ⏳ | După 20:00 |

## Alex · aplicația și clasamentul

| ID | Task | Stare | Note |
| --- | --- | --- | --- |
| K4 | Întrebări organizatori (jurizare, camere, muzică) | ⚠️ | Deschis; David așteaptă răspunsul despre muzică |
| A1 | Feed pe date inventate | ✅ | |
| A2 | Feed pe Supabase, vot, vizionări | ✅ | |
| A3 | `/urca` cu upload real | ✅ | |
| A4 | `/clasament` | ✅ | View-uri `clip_scores`, `ad_scores` rulate |
| A5 | Minimum 20 de votanți reali | ⏳ | La 17:15 |
| A6 | Pitch, script, README | 🔄 | Lipsește doar QR-ul |
| A7–A8 | P1: TUS, Thompson sampling | ⏳ | După 20:00 |

## Toată echipa

| ID | Task | Stare | Note |
| --- | --- | --- | --- |
| T0 | Plan + roluri confirmate | ✅ | |
| T1 | Sync 1: toți rulează main local | ❓ | Toți au adus main în branch; rularea locală nu e confirmată |
| T2 | Cap-coadă: telefon → upload → analiză → aprobare → feed → vot | ❓ | Toate piesele sunt pe main; niciun clip real nu a trecut încă prin tot fluxul |
| T3 | Merge final, main publicat | ⏳ | 17:45 |
| T4 | Video de rezervă, test iPhone + Android | ⏳ | 18:45 |
| T5–T8 | Repetiții, jurizare, demo de noapte, predare | ⏳ | |
