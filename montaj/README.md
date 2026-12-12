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

## Potrivirea clipurilor cu piesa

1. **Energia** (`beat.niveluri` + `selectie.potriveste`): măsurăm cât de puternică e piesa în fiecare segment (volum + forța atacurilor) și alegem momentul cu intensitatea cea mai apropiată. Pe drop intră explozie / energie, pe părțile calme atmosferă. Începutul rămâne al variantei (A / B / C). Cu puține clipuri, regulile de varietate pot aduce și momente mai puțin potrivite.
2. **Mișcarea** (`miscare.pe_beat`): tăietura se mută în interiorul momentului, ca mișcarea cea mai puternică să cadă pe beat. Dacă mișcarea e uniformă, rămâne cum era.

Reglajele sunt în `config.POTRIVIRE`. `reclame.py --fara-potrivire` face montajul de dinainte, pentru comparație. Pragurile sunt reglate pe piese sintetice; se verifică din nou pe piesele reale.
