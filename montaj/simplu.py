"""D1 · montaj simplu: cele mai bune 5 momente × 3 s + piesa de la refren.

    .venv/bin/python simplu.py [--piesa test-120] [--out media-local/reclame/simplu.mp4]
"""
import argparse
import json

from config import CLIPURI, MOMENTE_JSON, PIESE, PIESE_JSON, RECLAME
from media import la_cadre, probe, randeaza, verifica

N, DUR = 5, 3.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--piesa", default=None, help="id din piese.json (implicit prima)")
    ap.add_argument("--out", default=str(RECLAME / "simplu.mp4"))
    a = ap.parse_args()

    clipuri = json.loads(MOMENTE_JSON.read_text())
    piese = json.loads(PIESE_JSON.read_text())
    piesa = next((p for p in piese if p["id"] == a.piesa), piese[0])

    # cel mai bun moment din fiecare clip, apoi primele 5 după scor
    candidati = []
    for c in clipuri:
        if c["moments"]:
            m = max(c["moments"], key=lambda m: m["score"])
            candidati.append((m["score"], c, m))
    candidati.sort(key=lambda x: -x[0])
    alese = candidati[:N]

    segmente = []
    for (_, c, m), d in zip(alese, la_cadre([DUR] * len(alese))):
        f = CLIPURI / c["file"]
        p = probe(f)
        start = max(0.0, min(m["start_s"], p["durata"] - d))
        segmente.append({"file": f, "start": start, "dur": d, "are_audio": p["are_audio"]})
        print(f"{c['file']:12} {c['zone']:11} {m['emotion']:9} {m['score']:.2f}  de la {start:.1f}s")

    from pathlib import Path
    out = randeaza(segmente, PIESE / piesa["file_name"], piesa["chorus_s"], Path(a.out))
    v = verifica(out, durata=sum(s["dur"] for s in segmente))
    print(out, v)


if __name__ == "__main__":
    main()
