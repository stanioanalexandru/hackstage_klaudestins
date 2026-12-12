"""D6 · recunoaște piesa și secunda din piesă pentru fiecare clip, apoi face un montaj
sincronizat din mai multe unghiuri: piesa curge continuu, unghiul se schimbă pe beat.

Recunoașterea compară chroma (cele 12 note) din sunetul clipului cu fiecare piesă din bibliotecă,
la fiecare decalaj posibil. Merge și când sunetul e filmat din public (boxe, ecou, oameni).

    .venv/bin/python sincron.py recunoaste [--supabase]   # scrie song_id + song_offset_s
    .venv/bin/python sincron.py montaj [--supabase] [--piesa <id>] [--sponsor logo.png]
    .venv/bin/python sincron.py test                      # verifică pe clipurile de concert de test
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np

import beat
import endcard
from config import DURATA, DURATA_FINAL, MEDIA, PIESE, PIESE_JSON, RECLAME, STIL

TEXT_SINCRON = "Același refren,\nfilmat din tot publicul"
from media import la_cadre, probe, randeaza, verifica

SR, HOP = 22050, 512
PRAG_SCOR = 0.38               # corelația minimă: piesa corectă 0,40–0,80 (0,48 pe o filmare reală), piesă greșită până la 0,32
MARJA = 0.10                   # cât trebuie să bată piesa câștigătoare a doua piesă
CONCERT = MEDIA / "concert"


def audio(path: Path, sr: int = SR) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(sr),
                          "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def chroma(y: np.ndarray) -> np.ndarray:
    c = librosa.feature.chroma_cqt(y=y, sr=SR, hop_length=HOP)
    c = c - c.mean(axis=1, keepdims=True)             # scoatem „culoarea” constantă a sălii
    return c / (np.linalg.norm(c, axis=0, keepdims=True) + 1e-9)


_cache: dict = {}


def chroma_piesa(path: Path) -> np.ndarray:
    if path not in _cache:
        _cache[path] = chroma(librosa.load(str(path), sr=SR, mono=True)[0])
    return _cache[path]


def potrivire(c_clip: np.ndarray, c_piesa: np.ndarray):
    """Corelația medie dintre clip și piesă la fiecare decalaj; întoarce (secunda, scor)."""
    n = c_clip.shape[1]
    if n < 20 or c_piesa.shape[1] < n:
        return None
    scor = sum(np.correlate(c_piesa[b], c_clip[b], mode="valid") for b in range(12)) / n
    k = int(scor.argmax())
    return k * HOP / SR, float(scor[k])


def recunoaste(clip: Path, biblioteca: list[dict]):
    """biblioteca: [{id, path, ...}] → (piesa, secunda, scor, marja față de a doua piesă) sau None."""
    c = chroma(audio(clip))
    rez = sorted(((p, *r) for p in biblioteca if (r := potrivire(c, chroma_piesa(p["path"])))),
                 key=lambda x: -x[2])
    if not rez:
        return None
    marja = rez[0][2] - (rez[1][2] if len(rez) > 1 else 0.0)
    if rez[0][2] < PRAG_SCOR or marja < MARJA:
        return None
    return (*rez[0], marja)


# ---------- montajul din mai multe unghiuri ----------

def fereastra_piesei(clipuri: list[dict], piesa: dict, durata_piesa: float) -> float:
    """Alege secunda de start (cele 15 s) unde avem cele mai multe unghiuri; preferă refrenul."""
    best, best_s = -1.0, 0.0
    for s in np.arange(0, max(0.01, durata_piesa - DURATA), 0.25):
        acoperire = 0.0
        for t in np.arange(s, s + DURATA, 0.5):
            k = sum(1 for c in clipuri if c["song_offset_s"] <= t < c["song_offset_s"] + c["durata"])
            acoperire += min(k, 2) + (0.25 if k else -2)        # fără niciun unghi e penalizat tare
        if piesa.get("chorus_s") is not None and s >= float(piesa["chorus_s"]) - 0.5:
            acoperire += 3
        if acoperire > best:
            best, best_s = acoperire, float(s)
    return best_s


def plan_unghiuri(clipuri: list[dict], start: float, durate: list[float]) -> list[dict]:
    """Pentru fiecare segment de pe beat alege un unghi care filmează exact acel moment din piesă."""
    segmente, t, folosit, ultim = [], start, {}, None
    for d in durate:
        a, b = t, t + d
        acopera = [c for c in clipuri if c["song_offset_s"] <= a + 0.05 and c["song_offset_s"] + c["durata"] >= b - 0.05]
        if not acopera:                                   # niciun unghi complet: cel mai acoperitor
            acopera = sorted(clipuri, key=lambda c: -max(0, min(b, c["song_offset_s"] + c["durata"]) - max(a, c["song_offset_s"])))[:1]
        alt = [c for c in acopera if c["file"] != ultim] or acopera
        c = min(alt, key=lambda c: (folosit.get(c["file"], 0), -(c["song_offset_s"] + c["durata"] - b)))
        start_clip = min(max(0.0, a - c["song_offset_s"]), max(0.0, c["durata"] - d))
        segmente.append({"file": c["path"], "start": start_clip, "dur": d, "are_audio": c["are_audio"], "clip": c})
        folosit[c["file"]] = folosit.get(c["file"], 0) + 1
        ultim, t = c["file"], b
    return segmente


def montaj(clipuri: list[dict], piesa: dict, out: Path, sponsor: Path | None = None,
           stil: dict | None = STIL, text: str | None = TEXT_SINCRON) -> dict:
    """clipuri: [{file, path, handle, song_offset_s, durata, are_audio}] toate pe aceeași piesă."""
    durata_piesa = librosa.get_duration(path=str(piesa["path"]))
    s = fereastra_piesei(clipuri, piesa, durata_piesa)
    start, beats = beat.grila(piesa["path"], s, piesa.get("bpm"))
    durate = la_cadre(beat.taieturi_ritm(beats, stil["ritm"]) if stil else beat.taieturi(beats))
    segmente = plan_unghiuri(clipuri, start, durate)
    png = endcard.deseneaza([x["clip"].get("handle") for x in segmente], out.with_suffix(".png"), logo=sponsor)
    txt = endcard.text_ecran(text, out.with_suffix(".text.png")) if text else None
    randeaza(segmente, piesa["path"], start, out, png, DURATA_FINAL, stil=stil, text_png=txt)
    for x in (png, txt):
        if x:
            x.unlink(missing_ok=True)
    return {"file": out, "start_piesa": round(start, 2),
            "unghiuri": [(x["clip"]["file"], round(x["dur"], 2), round(x["start"], 2)) for x in segmente]}


# ---------- surse de date ----------

def biblioteca_locala() -> list[dict]:
    return [{**p, "path": PIESE / p["file_name"]} for p in json.loads(PIESE_JSON.read_text())]


def clipuri_concert_locale() -> list[dict]:
    lista = json.loads((CONCERT / "concert.json").read_text())
    for c in lista:
        c["path"] = CONCERT / c["file"]
    return lista


def cmd_test():
    bib = biblioteca_locala()
    erori = []
    for c in clipuri_concert_locale():
        r = recunoaste(c["path"], bib)
        adevar = c["adevar_song_offset_s"]
        if r is None:
            print(f"{c['file']}: NERECUNOSCUT (adevăr {adevar} s)")
            erori.append(None)
            continue
        p, sec, scor, inc = r
        erori.append(abs(sec - adevar))
        print(f"{c['file']}: {p['id']} la {sec:.2f} s (adevăr {adevar} s, eroare {abs(sec - adevar) * 1000:.0f} ms,"
              f" scor {scor:.2f}, marjă {inc:.2f})")
    # clipurile obișnuite (doar public, fără piesă) nu trebuie recunoscute
    from config import CLIPURI
    fals = [f.name for f in sorted(CLIPURI.glob("clip0*.mp4"))[:5] if recunoaste(f, bib)]
    print("clipuri fără piesă recunoscute greșit:", fals or "niciunul")
    ok = all(e is not None and e < 0.1 for e in erori) and not fals
    print("RECUNOAȘTERE", "OK" if ok else "PICĂ")

    clipuri = []
    for c in clipuri_concert_locale():
        p, sec, _, _ = recunoaste(c["path"], bib)
        pr = probe(c["path"])
        clipuri.append({**c, "song_offset_s": sec, "durata": pr["durata"], "are_audio": pr["are_audio"], "piesa": p})
    piesa = clipuri[0]["piesa"]
    r = montaj(clipuri, piesa, RECLAME / "sincron_test.mp4")
    v = verifica(r["file"], DURATA)
    print(f"montaj: piesa de la {r['start_piesa']} s, ok={v['ok']}")
    for u in r["unghiuri"]:
        print("   ", *u)
    schimbari = sum(1 for a, b in zip(r["unghiuri"], r["unghiuri"][1:]) if a[0] != b[0])
    print(f"unghiul se schimbă de {schimbari} ori din {len(r['unghiuri']) - 1} tăieturi")
    return ok and v["ok"]


def cmd_supabase(recunoaste_doar: bool, piesa_id: str | None, sponsor: Path | None):
    import worker
    sb = worker.client()
    piese = sb.table("songs").select("*").execute().data
    for p in piese:
        p["path"] = worker.fisier_piesa(sb, p)
    rows = (sb.table("clips").select("id, handle, zone, proxy_url, song_id, song_offset_s, is_test")
            .eq("approved", True).eq("hidden", False).eq("status", "ready").execute().data)
    for c in rows:
        if not c.get("proxy_url"):
            continue
        c["file"] = f"{c['id']}.mp4"
        c["path"] = worker.descarca(c["proxy_url"], worker.CACHE / "clipuri" / c["file"])
        if c.get("song_id") is None:
            r = recunoaste(c["path"], piese)
            if r:
                p, sec, _, inc = r
                sb.table("clips").update({"song_id": p["id"], "song_offset_s": round(sec, 2)}).eq("id", c["id"]).execute()
                c["song_id"], c["song_offset_s"] = p["id"], sec
                print(f"{c['handle']}: {p['title']} la {sec:.1f} s (marjă {inc:.2f})")
    if recunoaste_doar:
        return
    pe_piesa = {}
    for c in rows:
        if c.get("song_id"):
            pe_piesa.setdefault(c["song_id"], []).append(c)
    if not pe_piesa:
        sys.exit("niciun clip recunoscut pe o piesă")
    sid = piesa_id or max(pe_piesa, key=lambda k: len(pe_piesa[k]))
    piesa = next(p for p in piese if p["id"] == sid)
    clipuri = []
    for c in pe_piesa[sid]:
        pr = probe(c["path"])
        clipuri.append({**c, "durata": pr["durata"], "are_audio": pr["are_audio"]})
    r = montaj(clipuri, piesa, RECLAME / f"sincron_{sid[:8]}.mp4", sponsor)
    print(r["file"], verifica(r["file"], DURATA))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("comanda", choices=["recunoaste", "montaj", "test"])
    ap.add_argument("--supabase", action="store_true")
    ap.add_argument("--piesa", default=None)
    ap.add_argument("--sponsor", default=None)
    a = ap.parse_args()
    if a.comanda == "test":
        sys.exit(0 if cmd_test() else 1)
    if not a.supabase:
        sys.exit("pe date locale folosește `test`; pe date reale adaugă --supabase")
    cmd_supabase(a.comanda == "recunoaste", a.piesa, Path(a.sponsor) if a.sponsor else None)


if __name__ == "__main__":
    main()
