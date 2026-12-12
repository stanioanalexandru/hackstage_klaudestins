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
```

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
