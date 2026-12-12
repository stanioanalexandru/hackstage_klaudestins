"""Poarta de la final: o reclamă care pică nu ajunge în `ads` (ideea din `qa.py` din marketing-agency,
pe ce contează la noi: 15 s, 9:16, H.264, se aude, fără ecran negru și fără imagine înghețată în montaj).

    .venv/bin/python qa.py reclama_A.mp4 [...]     # scrie PASS / FAIL cu motivele
"""
import json
import re
import subprocess
import sys

from config import DURATA, DURATA_FINAL

TOLERANTA_S = 0.5      # durata poate ieși cu atât peste sau sub 15 s (cadre, AAC)
LINISTE_DB = -35.0     # vârful sub atât: practic fără sunet
NEGRU_MAX_S = 0.5      # ecran negru mai lung de atât în reclamă
INGHETAT_MAX_S = 1.5   # imagine înghețată mai lungă de atât, înainte de cadrul de final (care stă pe loc intenționat)


def _probe(path: str) -> dict:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path],
                       capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def _filtre(path: str) -> str:
    """Un singur pas prin fișier: volumul, ecranul negru și imaginea înghețată (textul de la stderr)."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-i", path,
                        "-vf", "blackdetect=d=0.2:pix_th=0.08,freezedetect=n=0.002:d=0.8",
                        "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True)
    return r.stderr


def verifica(path: str) -> list[str]:
    """Problemele reclamei, în română; listă goală = trece."""
    try:
        j = _probe(path)
    except Exception as e:
        return [f"fișierul nu se poate citi: {e}"]
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), None)
    if not v:
        return ["nu are imagine"]
    probleme = []
    dur = float(j["format"].get("duration") or 0)
    if abs(dur - DURATA) > TOLERANTA_S:
        probleme.append(f"durata {dur:.1f} s, trebuie {DURATA:.0f} s")
    if v["codec_name"] != "h264":
        probleme.append(f"codec {v['codec_name']}, trebuie H.264")
    w, h = int(v["width"]), int(v["height"])
    if abs(w / h - 9 / 16) > 0.01:
        probleme.append(f"{w}x{h}, nu e 9:16")
    if not any(s["codec_type"] == "audio" for s in j["streams"]):
        probleme.append("nu are sunet")

    err = _filtre(path)
    m = re.search(r"max_volume: (-?[\d.]+|-inf) dB", err)
    if m and (m.group(1) == "-inf" or float(m.group(1)) < LINISTE_DB):
        probleme.append(f"nu se aude (vârf {m.group(1)} dB)")
    final = dur - DURATA_FINAL - 0.3           # cadrul de final (blurat și întunecat, sau „filmat de”) e intenționat
    negru = sum(max(0.0, min(float(e), final) - float(s))
                for s, e in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", err))
    if negru > NEGRU_MAX_S:
        probleme.append(f"ecran negru {negru:.1f} s")
    starts = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", err)]
    durs = [float(x) for x in re.findall(r"freeze_duration: ([\d.]+)", err)]
    for s, d in zip(starts, durs):
        d_in = min(s + d, final) - s           # doar partea de înainte de final
        if d_in > INGHETAT_MAX_S:
            probleme.append(f"imagine înghețată {d_in:.1f} s la {s:.1f} s")
    return probleme


if __name__ == "__main__":
    rau = 0
    for f in sys.argv[1:]:
        p = verifica(f)
        rau += bool(p)
        print(("FAIL " if p else "PASS ") + f + ("".join(f"\n  - {x}" for x in p)))
    sys.exit(1 if rau else 0)
