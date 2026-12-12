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
