# analiza · energia mulțimii din clipuri

Local, fără fețe și fără unelte AI: ffmpeg + OpenCV + numpy. Cere `ffmpeg` în PATH sau în `~/.local/bin`.

```bash
python3 -m venv analiza/.venv && analiza/.venv/bin/pip install -r analiza/requirements.txt
analiza/.venv/bin/python analiza/selftest.py            # clipuri sintetice, trebuie să scrie OK
analiza/.venv/bin/python analiza/analyze.py clip.mov    # proxy + JSON {duration_s, e_score, moments}
analiza/.venv/bin/python analiza/worker.py [--once]     # coada din Supabase: uploaded -> ready
```

Worker-ul citește `SUPABASE_URL` și `SUPABASE_SECRET_KEY` (sau vechiul `SUPABASE_SERVICE_ROLE_KEY`) din `.env` (rădăcina repo-ului), ia originalul din `uploads`, urcă `clips/<id>.mp4` și `clips/<id>.jpg` în `media`, scrie `proxy_url`, `thumb_url`, `duration_s`, `e_score`, `moments`. La eroare pune `failed`.

Ponderile, pragurile fixe de normalizare și regulile pentru etichete (`explozie`, `energie`, `atmosfera`) sunt în capul lui `analyze.py`.

## Import din camere, set demo, revizie
- Import camere (M4): `analiza/.venv/bin/python analiza/importa.py camera filmare.mp4 --zona main_stage [--test] [--asteapta]`. Taie în bucăți de max 30 s, `source=camera`; le analizează `worker.py`.
- Set demo (M6): `analiza/.venv/bin/python analiza/importa.py demo <folder> --zona plaja`. Clipuri `is_test=true`, analizate și aprobate. Ștergere: `analiza/.venv/bin/python analiza/importa.py sterge-demo [--da]` (doar rândurile `demo/` și `camera/` cu `is_test`).
- Revizie momente: `analiza/.venv/bin/python analiza/revizie.py <clip_id...> | --ultimele N` scrie `media-local/revizie.html`. O deschideți voi în browser; nu trimitem cadre în unelte AI (Art. 9.5).

## Poarta de calitate și loturile din /admin/ads
- `analyze.py` dă fiecărui clip `quality`: o secundă e folosibilă doar dacă nu e neagră, arsă, neclară sau zguduită (pragurile `GATE_*` din capul fișierului). Momentele unui clip bun vin doar din secunde folosibile; un clip fără 3 s folosibile la rând e respins (`ok: false`, cu motivele), iar montajul nu-l folosește. Reglat pe filmări reale de stoc și variante stricate din ele; de verificat pe filmări reale de festival.
- `worker.py`: un clip dintr-un lot (`batch_id`) mai lung de 33 s se taie în bucăți de 30 s. Când tot lotul e analizat, worker-ul creează job-ul de montaj (`jobs.batch_id`) dacă lotul are minimum 4 momente bune; altfel lotul e `failed`, cu motivul.
- Cere migrarea `supabase/migrations/20261212_1520_alex_ads_maker.sql`. Fără ea, worker-ul merge ca înainte (fără `quality` și fără loturi).
