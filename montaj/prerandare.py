"""D5 · pre-randează reclamele finale local (planul B pentru demo) și măsoară timpii.

Ia clipurile aprobate și piesele din Supabase (aceleași date ca în demo), face cele 3 variante
pentru fiecare piesă în media-local/finale/<piesă>/ și scrie timpii în media-local/finale/timpi.md.

    .venv/bin/python prerandare.py            # date din Supabase
    .venv/bin/python prerandare.py --local    # date din media-local/ (momente.json, piese.json)
"""
import argparse
import json
import re
import time
import unicodedata
from datetime import datetime

import reclame
from config import CLIPURI, DURATA, MEDIA, MOMENTE_JSON, PIESE, PIESE_JSON
from media import verifica

FINALE = MEDIA / "finale"


def slug(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "piesa"


def date_supabase():
    import worker
    sb = worker.client()
    t0 = time.time()
    clipuri = worker.clipuri_aprobate(sb)
    for c in clipuri:
        c["file"] = f"{c['id']}.mp4"
        worker.descarca(c["proxy_url"], worker.CACHE / "clipuri" / c["file"])
    piese = sb.table("songs").select("*").execute().data
    for p in piese:
        p["_dir"] = worker.fisier_piesa(sb, p).parent
    return clipuri, piese, lambda c: worker.CACHE / "clipuri" / c["file"], time.time() - t0


def date_locale():
    clipuri = json.loads(MOMENTE_JSON.read_text())
    piese = json.loads(PIESE_JSON.read_text())
    for p in piese:
        p["_dir"] = PIESE
    return clipuri, piese, lambda c: CLIPURI / c["file"], 0.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--local", action="store_true")
    a = ap.parse_args()

    clipuri, piese, cale, t_desc = date_locale() if a.local else date_supabase()
    print(f"{len(clipuri)} clipuri, {len(piese)} piese; descărcare {t_desc:.1f} s")
    randuri = []
    for p in piese:
        out = FINALE / slug(p.get("title") or p["file_name"])
        t0 = time.time()
        rez = reclame.genereaza(clipuri, p, p["_dir"], out, cale_clip=cale)
        total = time.time() - t0
        for r in rez:
            v = verifica(r["file"], DURATA)
            randuri.append((p.get("title"), r["variant"], r["hook_emotion"], r["secunde"], v["ok"], r["file"]))
            print(f"  {p.get('title')} · {r['variant']} · {r['hook_emotion']} · {r['secunde']} s · ok={v['ok']}")
        print(f"  {p.get('title')}: 3 variante în {total:.1f} s → {out}")
        randuri.append((p.get("title"), "total", "", round(total, 1), all(x[4] for x in randuri[-3:]), out))

    FINALE.mkdir(parents=True, exist_ok=True)
    md = [f"# Timpi de generare · {datetime.now():%H:%M}", "",
          f"Sursă: {'local' if a.local else 'Supabase'} · {len(clipuri)} clipuri · descărcare {t_desc:.1f} s", "",
          "| Piesă | Variantă | Început | Secunde | Verificat |", "| --- | --- | --- | --- | --- |"]
    md += [f"| {t} | {v} | {e} | {s} | {'da' if ok else 'NU'} |" for t, v, e, s, ok, _ in randuri]
    (FINALE / "timpi.md").write_text("\n".join(md) + "\n")
    print(f"timpi scriși în {FINALE / 'timpi.md'}")


if __name__ == "__main__":
    main()
