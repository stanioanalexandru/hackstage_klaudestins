"""D2 · montaj complet: 3 variante (A explozie, B energie, C atmosfera), tăiate pe beat.

    .venv/bin/python reclame.py [--piesa test-120] [--out media-local/reclame]
"""
import argparse
import json
import time
from pathlib import Path

import beat
import endcard
import selectie
from config import CLIPURI, DURATA, DURATA_FINAL, MOMENTE_JSON, PIESE, PIESE_JSON, RECLAME, VARIANTE
from media import la_cadre, probe, randeaza, thumbnail, verifica


def genereaza(clipuri: list[dict], piesa: dict, dir_piesa: Path, out: Path,
              cale_clip=lambda c: CLIPURI / c["file"], hook_clip=None,
              sponsor: Path | None = None) -> list[dict]:
    """Face cele 3 variante. `clipuri` are forma din momente.json (+ opțional `id`).

    Întoarce [{variant, hook_emotion, clip_ids, file, thumb, secunde}].
    """
    start_piesa, beats = beat.grila(dir_piesa / piesa["file_name"], float(piesa["chorus_s"]), piesa.get("bpm"))
    durate = la_cadre(beat.taieturi(beats))
    momente = selectie.pool(clipuri)
    info = {}

    rezultate = []
    for varianta, emotie in VARIANTE.items():
        t0 = time.time()
        alese = selectie.alege(momente, len(durate), emotie, hook_clip)
        segmente = []
        for m, d in zip(alese, durate):
            f = cale_clip(m["clip"])
            if f not in info:
                info[f] = probe(f)
            segmente.append({"file": f, "start": selectie.fereastra(m, d, info[f]["durata"]),
                             "dur": d, "are_audio": info[f]["are_audio"], "m": m})
        handles = [s["m"]["clip"].get("handle") for s in segmente]
        nume = f"reclama_{varianta}" + ("_sponsor" if sponsor else "")
        png = endcard.deseneaza(handles, out / f"_final_{varianta}.png", logo=sponsor)
        video = randeaza(segmente, dir_piesa / piesa["file_name"], start_piesa,
                         out / f"{nume}.mp4", png, DURATA_FINAL)
        thumb = thumbnail(video, out / f"{nume}.jpg")
        png.unlink(missing_ok=True)
        rezultate.append({
            "variant": varianta,
            "hook_emotion": alese[0]["emotion"],
            "clip_ids": list(dict.fromkeys(s["m"]["clip"].get("id") or s["m"]["clip"]["file"] for s in segmente)),
            "file": video, "thumb": thumb, "secunde": round(time.time() - t0, 1),
            "segmente": [(s["m"]["clip"]["file"], s["m"]["clip"]["zone"], s["m"]["emotion"], round(s["dur"], 2))
                         for s in segmente],
        })
    return rezultate


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--piesa", default=None)
    ap.add_argument("--out", default=str(RECLAME))
    ap.add_argument("--sponsor", default=None, help="PNG cu logo-ul sponsorului (D8): face aceleași reclame cu logo la final")
    a = ap.parse_args()

    clipuri = json.loads(MOMENTE_JSON.read_text())
    piese = json.loads(PIESE_JSON.read_text())
    piesa = next((p for p in piese if p["id"] == a.piesa), piese[0])

    sponsor = Path(a.sponsor) if a.sponsor else None
    for r in genereaza(clipuri, piesa, PIESE, Path(a.out), sponsor=sponsor):
        v = verifica(r["file"], DURATA)
        print(f"\n{r['variant']} · începe cu {r['hook_emotion']} · {r['secunde']} s · ok={v['ok']} · {r['file']}")
        for s in r["segmente"]:
            print("   ", *s)


if __name__ == "__main__":
    main()
