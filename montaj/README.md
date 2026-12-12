# montaj/ · David

Transformă momentele din `clips.moments` în reclame de 15 s, 9:16, H.264.

```bash
brew install ffmpeg
cd montaj
uv venv --python 3.13 .venv && uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python date_test.py   # clipuri + piese de TEST în media-local/ (is_test = true)
.venv/bin/python simplu.py      # D1: 5 momente × 3 s + piesa de la refren → media-local/reclame/simplu.mp4
.venv/bin/python reclame.py     # D2: variantele A/B/C pe beat → media-local/reclame/reclama_{A,B,C}.mp4
.venv/bin/python worker.py      # D3: ia job-urile din Supabase și scrie în `ads` (vezi --help)
.venv/bin/python prerandare.py  # D5: planul B, reclamele finale în media-local/finale/ + timpi.md
.venv/bin/python date_test.py --camera  # filmare de TEST de 2 min, 16:9 (pentru M4)
.venv/bin/python reclame.py --sponsor logo.png   # D8: aceleași variante, cu logo-ul sponsorului la final
.venv/bin/python sincron.py test                 # D6: recunoaște piesa + secunda pe clipurile de concert de test
.venv/bin/python sincron.py recunoaste --supabase # D6: scrie clips.song_id și song_offset_s
.venv/bin/python sincron.py montaj --supabase     # D6: montaj din mai multe unghiuri, piesa curge continuu
.venv/bin/python selftest.py    # verifică potrivirea clipurilor cu piesa, pe date generate
.venv/bin/python qa.py reclama_A.mp4             # poarta de la final: 15 s, 9:16, H.264, se aude, fără negru sau imagine înghețată
```

**Ads maker (/admin/ads).** Montajul folosește doar clipurile care au trecut poarta de calitate (`clips.quality.ok`, scrisă de analiza). Un job cu `batch_id` ia clipurile lotului, fără aprobare manuală. Fiecare reclamă trece prin `qa.py`: ce pică nu se urcă, iar motivul rămâne în `jobs.error`. La un clip trecut prin poartă, repetarea unui moment rămâne în interiorul momentului.

**Judecătorul AI (`judecator.py`, doar la loturi).** Momentele bune, descrise doar prin cifre din `clips.quality.sec`, merg la `liquid/d1.3-ultra` (API-ul de decizii OpenRouter, `OPENROUTER_API_KEY`, alt model cu `PULSE_AI_MODEL`). Un singur apel pe lot (~0,7 s, sub 0,001 $) dă: puterea fiecărui moment (sub 0,3 iese, maximum o treime, cel mai bun din fiecare etichetă rămâne), unde merge (respirație sau vârf, jumătate din intensitatea cu care se potrivește pe piesă) și începutul fiecărei variante: dintre momentele cu eticheta ei (sub 3: dintre toate, preselectate după cifre), cel mult un candidat pe clip. Cu un favorit clar (de 1,5 ori al doilea) decide AI-ul; cu doi favoriți (împreună >= 50%) câștigă dintre ei cel cu cifrele mai potrivite; altfel regula. Verificat local pe 17 TikTok-uri Nibiru (nu urcate nicăieri): AI-ul a ales toate cele 3 începuturi. Fără cheie sau la eroare: regulile de dinainte. Deciziile și motivele merg în `jobs.plan`; răspunsurile stau în `media-local/cache/judecator/`.

- `media-local/clipuri/momente.json`: `[{"file", "zone", "handle", "moments": [...]}]`, ca în `PLAN.md`.
- `media-local/piese/piese.json`: aceleași câmpuri ca tabelul `songs` (`id`, `title`, `artist`, `file_name`, `chorus_s`, `bpm`).
- Clipurile și piesele din `date_test.py` sunt sintetice. Se înlocuiesc cu cele reale, cu aceleași fișiere JSON.

## Stilul reclamelor

Reclamele imită TikTok-urile festivalului (două clipuri primite de la organizatori, folosite doar ca referință; nu intră în reclame și nici în git):

| Ce am văzut în referințe | Ce face motorul (`config.STIL`) |
| --- | --- |
| Început foarte rapid: o tăietură la ~0,5 s în primele secunde, apoi 1–2 s | `ritm`: primele 4 tăieturi pe câte un beat, apoi la 2 beat-uri, apoi la o măsură |
| Un mesaj scurt, alb, bold, pe 2 rânduri, la ~2/3 din ecran, tot clipul | `TEXT_VARIANTE`: alt mesaj pentru A / B / C, până la cadrul de final |
| Lumină caldă de apus, culori saturate | `culoare`: contrast, saturație, balans cald, vignetă ușoară |
| Cadre care se mișcă tot timpul (dronă, pan) | `zoom`: 7% înăuntru / în afară pe fiecare cadru, alternativ |
| Sunet tare, ca pe TikTok | `lufs`: -14 LUFS |

`reclame.py --fara-stil` face montajul vechi, fără efecte. Trei variante se randează în paralel în ~10 s.

### Fără sigla TikTok (`sigla.py`)

La cererea organizatorilor, sigla TikTok („♪ TikTok” sau nota deasupra cuvântului, plus @cont) nu apare în reclame. `sigla.py` caută cuvântul „TikTok” (`sigla_tiktok.png`, 5 mărimi, 2 cadre/s) și ține doar pozițiile care stau pe loc cel puțin 3 cadre, cu litere albe. Cu o siglă confirmată, o caută și pe cealaltă parte cu prag mic, pentru alb pe cer deschis. Zona o dau pixelii care rămân albi lângă cuvânt; în `media.randeaza`, `delogo` o umple doar cât timp sigla e acolo. O detecție durează ~2 s pe clip și se păstrează în `media-local/cache/sigla/`; randarea nu durează mai mult. Verificat pe 10 clipuri Nibiru (toate găsite) și pe 43 de clipuri fără TikTok, rămase neatinse.

### Forma premium: cârlig, drop, „buy your ticket now” (`carlige.py`, `texte.py`)

- **0 – ~2,5 s:** primul cadru e lung și arată scena (artistul, DJ-ul, luminile; `reclame.deschidere`, iar la povești `scena_intai`). Peste el apare cârligul, în două părți pe beat, apoi numele festivalului (`PULSE_FESTIVAL`, implicit NIBIRU). Totul se dizolvă și artistul rămâne singur ~0,5 s.
- **Drop-ul** (`drop_din_sunet`, între 2,6 și 6,5 s; fără drop la ~3,6 s) închide primul cadru. De aici tăieturile vin pe fiecare beat (`STIL.ritm_drop`), cu un cuvânt mare, magenta, pe drop.
- **Ultimele 2 s:** imaginea se blurează ușor și se întunecă puțin (`media.randeaza(fundal_final=...)`, `BLUR_FINAL` = 7; era 26, iar organizatorii au cerut să arate normal). Peste ea apar rândul mic din `INDEMN`, „BUY YOUR TICKET NOW” și o pastilă cu numele festivalului.
- **Textele** sunt o bibliotecă scrisă de mână: 40 de cârlige în 6 familii (FOMO, POV, curiozitate, contrast, atmosferă, amintire), 16 cuvinte pentru drop și 18 îndemnuri. Am pornit de la tiparele care țin oamenii în primele 2 s. Nu folosim cifre și nici „sold out” inventat. `liquid/d1.3-ultra` **alege** cârligul după ce se vede în fiecare variantă (teme, piesă), într-un apel de ~1 s, și nu scrie text nou. Fără cheie se alege după regulă: etichete comune cu reclama plus noroc. Variantele primesc cârlige din familii diferite, iar ultimele 12 cârlige folosite stau deoparte (`media-local/cache/carlige_recente.json`). Alegerea se vede în `jobs.plan.variants.*.copy`.
- Fonturile kitului aplicației (Unbounded, Manrope, licență OFL) sunt în `fonturi/`. Patru feluri de intrare a textului (litere, cuvinte, mașină de scris, din blur) se schimbă de la o variantă la alta. `qa.py` nu mai socotește ca ecran negru finalul întunecat intenționat.

## Potrivirea clipurilor cu piesa

1. **Energia** (`beat.niveluri` + `selectie.potriveste`): măsurăm cât de puternică e piesa în fiecare segment (volum + forța atacurilor) și alegem momentul cu intensitatea cea mai apropiată. Pe drop intră explozie / energie, pe părțile calme atmosferă. Începutul rămâne al variantei (A / B / C). Cu puține clipuri, regulile de varietate pot aduce și momente mai puțin potrivite.
2. **Mișcarea** (`miscare.pe_beat`): tăietura se mută în interiorul momentului, ca mișcarea cea mai puternică să cadă pe beat. Dacă mișcarea e uniformă, rămâne cum era.

Reglajele sunt în `config.POTRIVIRE`. `reclame.py --fara-potrivire` face montajul de dinainte, pentru comparație. Pragurile sunt reglate pe piese sintetice; se verifică din nou pe piesele reale.

## Live → piesa originală (`sunet.py`)

Dacă un clip aprobat e filmat chiar pe piesa aleasă în Studio, reclama poate începe cu el și cu sunetul din telefon (~4,5 s, rotunjit la măsură). Dacă refrenul (`songs.chorus_s`) e în clip, schimbarea cade fix pe el. Câte variante încep așa decide `decizie_live.py` (mai jos). Pe beat intră piesa de studio, exact din secunda la care ajunsese cântarea. Celelalte clipuri de la aceeași piesă rămân sincronizate cu ea; sunetul restului de clipuri e oprit.

- Worker-ul ascultă singur clipurile aprobate și scrie `clips.song_id` + `song_offset_s` (recunoașterea din `sincron.py`). Recunoaște doar piesele din tabelul `songs`.
- La intrarea piesei și la drop-uri: bas întărit o măsură, o lovitură joasă și sunet înfundat cu un beat înainte. Reglajele sunt în `config.SUNET`.
- Fără niciun clip pe piesa aleasă, reclama pornește de la refren, ca înainte, cu aceleași efecte la drop.
- Schimbarea se ancorează pe atacul real al basului de lângă `chorus_s` (`beat.atac_bas`), deci refrenul poate fi trecut cu aproximație de ±0,3 s.
- Verificat pe o filmare reală din public: piesa recunoscută (scor 0,48; prag 0,38), aliniere de ~3 ms. Dacă artistul cântă live în alt tempo sau altă tonalitate decât pe disc, piesa poate să nu fie recunoscută sau să alunece față de imagine.

### Câte reclame și câte încep live (`decizie_live.py`)

- **Câte reclame:** omul alege în Studio (1–9) sau în Ads maker (1–3). Un job face 1–3 variante, în ordinea A, B, C (`jobs.ads_count`, `batches.ads_count`, implicit 3); peste 3, Studio pornește mai multe job-uri. `reclame.genereaza(reclame=n)`.
- **Câte încep live:** k = round(n × P), cel puțin 1 când există un clip live, cel mult numărul de clipuri live distincte (același clip nu deschide două variante). P = probabilitatea ca începutul live să țină publicul peste 3 s mai bine decât scena, din Thompson Sampling pe Beta(1 + ținute, 1 + pierdute) din `ad_scores` (doar reclame reale), grupate după `jobs.plan.variants.*.opening`. Fără date, P = 0,5. Restul variantelor încep cu scena, ca înainte.
- Decizia și motivul se scriu la fiecare job în `jobs.plan.live_decision` și apar în Studio și Ads maker. Verificat: pe „Doar Noi” (4 clipuri live, 3 distincte), 3 cerute → 2 live + 1 scenă, 2 cerute → 1 + 1; toate 15 s, 9:16, H.264, cu sunet, `qa.py` PASS. `python decizie_live.py` rulează verificările modelului.

## Tranziții (`tranzitii.py`)

Între clipuri, pe beat: whip stânga/dreapta/sus/jos, zoom, rotire, plus tăieturi simple cu un mic puls. La intrarea piesei și la drop-uri: blitz, lovitură de zoom și cutremur. Fiecare variantă are altă ordine (`SECVENTE`). Blitzul apare cel mult o dată pe secundă (epilepsie fotosensibilă). Adaugă ~3 s la randare; `reclame.py --fara-tranzitii` le oprește.

## Ce se întâmplă în clip (`scena.py`)

Fiecare moment primește un tip: `artist`, `multime`, `distractie`, `peisaj` sau `altceva` (mâncare, cineva care vorbește la cameră). Pe piesa unui artist nu apare alt artist cântând, iar `altceva` nu intră în reclamă. Dacă rămân mai puțin de 3 clipuri, se renunță întâi la regula pentru `altceva`, apoi la cea cu artistul.

- **Fără fețe, fără internet:** un cadru pe secundă, micșorat la 64 px lățime și blurat, plus sunetul clipului, trec prin clasificatoarele din macOS, pe laptop. Nu detectăm și nu recunoaștem persoane.
- Un om poate corecta: câmpul `scena` pe clip sau pe moment are prioritate (încă nu există în bază sau în admin).
- Merge doar pe macOS cu `swiftc`; în rest montajul rulează ca înainte, fără regulă.
- Pragurile sunt reglate pe 17 clipuri, fără verificare pe altele. Muzica pusă peste clip (TikTok) poate păcăli partea de sunet.

## Piesele în Supabase

`worker.py --piese` urcă piesele din `media-local/piese/piese.json` în bucket-ul privat `piese` și scrie rândul în `songs`. Nu au link public; le descarcă doar worker-ul, cu cheia secretă.

## Alegerea cadrelor cu d1.3 (`decizie.py`)

Dacă în `.env` există `OPENROUTER_API_KEY`, cadrele de după început le alege `liquid/d1.3-ultra`. Primește doar cifre și etichete (mișcare, energie, claritate, tipul scenei), fără imagini, sunet sau handle-uri. Fără cheie, fără internet sau la eroare rămâne alegerea locală. Costă ~0,004 $ pentru 3 reclame.

Când sunt cel puțin 5 clipuri reale aprobate (job din /studio; loturile din /admin/ads folosesc doar clipurile lotului), worker-ul nu mai folosește clipurile de test (`is_test`). Reclamele cu început live nu au text pe ecran.

## Povești pe teme (`povesti.py`, ads maker)

Când clipurile au tema fiecărei secunde (`analiza/teme.py`, model local MobileCLIP2-S0: scenă, mulțime, artificii, lumini, parc, plajă, apus, zi), fiecare variantă spune o idee:
- **A · Drop-ul:** lumini și scenă în build, mulțimea pe drop, artificiile la final.
- **B · Scena și publicul:** scena și mulțimea alternează.
- **C · Din zori până la drop:** ziua (parc, plajă), apoi scena și mulțimea noaptea.

Ideea continuă: când povestea revine la o temă, reia același clip de unde a rămas, iar după ~3 s trece la alt clip din aceeași temă. Aceleași cadre nu se repetă între variante, iar poveștile folosesc doar secundele trecute prin poarta de calitate.

Rulează după regulile din `scena.py`: un clip cu alt artist care cântă sau cu „altceva” nu intră deloc. Cu un clip filmat chiar pe piesa aleasă, începutul live din `sunet.py` rămâne ca înainte, fără poveste. Fără teme (clipuri vechi, fără model), montajul merge cum era.

Verificat local pe 17 TikTok-uri Nibiru (nu urcate nicăieri): 3 reclame QA PASS, aproximativ 8–9 din 14 tăieturi continuă același cadru.
Piesele de festival se generează cu `muzica.py` (ElevenLabs music_v1, instrumentale, generate cu AI: se declară).

## Piesa aleasă automat (`piesa_auto.py`)

În Studio, „Automatic” e implicit: job-ul pleacă fără `song_id`, iar worker-ul alege piesa și o scrie înapoi în job.

1. Ascultă clipurile aprobate și le compară cu piesele din `songs`.
2. Dacă se aude un artist, reclama e pe piesa lui și începe cu clipul lui. Cu mai mulți artiști, fiecare Generate o ia pe cea cu cele mai puține reclame până atunci.
3. Dacă nu se aude niciunul, ia o piesă generată (ElevenLabs). Nu pune piesa unui artist peste clipuri în care nu cântă.

Un clip de început ales de om hotărăște și piesa. Toți workerii de montaj trebuie să ruleze codul nou: cei vechi pică la job-urile fără `song_id`.

Finalul reclamei e curat: fără „filmat de @handle” (se reactivează cu `HANDLE_IN_RECLAMA` în `config.py`). Pe ultimele 2 secunde apare text doar dacă muzica e generată cu AI, dacă montajul e un lot ales de AI sau dacă e reclamă cu sponsor.

Reclamele nu intră singure în feed (`ads.approved = false`): le vede doar echipa. Publicul vede una doar după „Approve” în `/admin/ads`.
