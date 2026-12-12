"""Ce se întâmplă în fiecare moment: artist pe scenă, mulțime, distracție, peisaj sau altceva (mâncare, cineva care vorbește).

Fără fețe și fără internet: imaginea e micșorată la 64 px lățime și blurată înainte de clasificare, deci nicio față nu
mai poate fi recunoscută, iar clasificatoarele sunt cele din macOS și rulează pe laptop. Sunetul clipului ajută mult:
cântatul, strigătele mulțimii și vorbitul se aud clar. Pe alt sistem decât macOS întoarce None și montajul merge ca înainte.

Regula din `potrivite`: pe piesa unui artist nu apare alt artist cântând, iar „altceva” nu intră în reclamă.
"""
import json
import platform
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

from config import MEDIA

TIPURI = ("artist", "multime", "distractie", "peisaj", "altceva")
SCENA = ("spotlight", "performance", "concert", "entertainer", "singer", "theater", "musical_instrument", "microphone")
PARC = ("ferris_wheel", "amusement_park", "roller_coaster")
MANCARE = ("food", "utensil", "tableware", "grill", "cooking", "meat", "restaurant", "pizza")
STRIGATE = ("crowd", "cheering", "battle_cry", "booing", "screaming", "shout", "applause", "children_shouting")
SURSA = Path(__file__).with_name("scena.swift")
LUCRU = MEDIA / "scena"


def unealta() -> Path | None:
    """Compilează o singură dată scena.swift; None dacă nu suntem pe macOS sau lipsește compilatorul."""
    if platform.system() != "Darwin":
        return None
    bin_ = LUCRU / "scena"
    if not bin_.exists() or bin_.stat().st_mtime < SURSA.stat().st_mtime:
        LUCRU.mkdir(parents=True, exist_ok=True)
        try:
            subprocess.run(["swiftc", "-O", str(SURSA), "-o", str(bin_)], check=True, capture_output=True)
        except (OSError, subprocess.CalledProcessError):
            return None
    return bin_


def semnale(clip: Path) -> dict | None:
    """{"vaz": [etichete pe fiecare secundă], "aud": [{t, l}]}; ținut minte pe disc."""
    cache = LUCRU / f"{clip.stem}_{clip.stat().st_size}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    bin_ = unealta()
    if not bin_:
        return None
    with tempfile.TemporaryDirectory() as d:
        try:
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(clip), "-vf",
                            "fps=1,scale=64:-2:flags=area,gblur=sigma=0.9,scale=384:-2:flags=bicubic", "-q:v", "3", f"{d}/%04d.jpg"],
                           check=True, capture_output=True)
            cadre = sorted(Path(d).glob("*.jpg"))
            vaz = json.loads(subprocess.run([bin_, "imagini", *map(str, cadre)], check=True, capture_output=True).stdout)
            aud = []
            if not subprocess.run(["ffmpeg", "-v", "error", "-i", str(clip), "-vn", "-ac", "1", "-ar", "16000", f"{d}/s.wav"],
                                  capture_output=True).returncode:
                aud = json.loads(subprocess.run([bin_, "sunet", f"{d}/s.wav"], check=True, capture_output=True).stdout)
        except (OSError, subprocess.CalledProcessError, ValueError):
            return None
        out = {"vaz": [vaz.get(c.name, {}) for c in cadre], "aud": aud}
    cache.write_text(json.dumps(out))
    return out


def medie(liste: list[dict]) -> Counter:
    c = Counter()
    for l in liste:
        for k, v in l.items():
            c[k] += v / len(liste)
    return c


def masura(s: dict, a: float, b: float) -> dict:
    """Semnalele din [a, b], amestecate cu media clipului, ca un cadru ciudat să nu schimbe verdictul."""
    v = medie(s["vaz"][int(a):max(int(a) + 1, round(b))] or s["vaz"]), medie(s["vaz"])
    w = [x["l"] for x in s["aud"]]
    u = medie([x["l"] for x in s["aud"] if a - 2 < x["t"] < b] or w), medie(w)
    vaz = lambda *k: max(0.6 * v[0][x] + 0.4 * v[1][x] for x in k)
    aud = lambda *k: max(0.6 * u[0][x] + 0.4 * u[1][x] for x in k)
    return {"oameni": vaz("people"), "scena": vaz(*SCENA), "parc": vaz(*PARC), "mancare": vaz(*MANCARE), "gloata": vaz("crowd"),
            "cer": vaz("sky"), "noapte": vaz("night_sky") - vaz("blue_sky"), "apus": vaz("sunset_sunrise"),
            "apa": vaz("water_body"), "cantat": aud("singing", "rapping"), "strigate": aud(*STRIGATE), "vorba": aud("speech")}


def tip(m: dict) -> str:
    if m["mancare"] >= 0.08 or (m["vorba"] >= 0.6 and m["strigate"] < 0.5):
        return "altceva"
    if m["parc"] >= 0.04:
        return "distractie"
    if m["strigate"] >= 0.4:
        return "multime"
    if m["cantat"] >= 0.35 and (m["scena"] >= 0.04 or m["oameni"] >= 0.3):
        return "artist"
    if m["cantat"] >= 0.35 and m["noapte"] >= 0.08 and m["oameni"] >= 0.08:      # noaptea, oameni și cântat: mai bine nu riscăm
        return "artist"
    if m["gloata"] >= 0.08:
        return "multime"
    return "peisaj"


def eticheteaza(momente: list[dict], cale_clip) -> None:
    """Scrie m["tip"] pe fiecare moment. Un `scena` pus de om pe clip sau pe moment are prioritate."""
    for m in momente:
        pus = m.get("scena") or m["clip"].get("scena")
        if pus in TIPURI:
            m["tip"] = pus
        elif s := semnale(Path(cale_clip(m["clip"]))):
            x = masura(s, m["start_s"], m["end_s"])
            m["tip"] = tip(x)
            # clasificatorul din macOS aproape nu vede scena; dacă analiza are teme pe secundă (analiza/teme.py,
            # model local), ele decid ce se vede: cântat + scenă = artist; cântat peste mulțime = publicul cântă
            tema = ((m["clip"].get("quality") or {}).get("sec") or {}).get("tema")
            if tema and m["tip"] in ("artist", "multime", "peisaj"):
                bucata = [t for t in tema[int(m["start_s"]):max(int(m["start_s"]) + 1, round(m["end_s"]))] if t]
                pe_scena = bucata.count("scena") / max(1, len(bucata))
                if x["cantat"] >= 0.35 and pe_scena >= 0.5:
                    m["tip"] = "artist"
                elif m["tip"] == "artist" and pe_scena < 0.2:
                    m["tip"] = "multime" if bucata.count("multime") >= len(bucata) / 2 else "peisaj"


def potrivite(momente: list[dict], piesa_id, minim: int = 3) -> list[dict]:
    """Momentele care au ce căuta într-o reclamă pe piesa asta.

    Afară: alt artist care cântă, clipurile recunoscute pe altă piesă și „altceva”. Regula cu artistul e ultima la care
    se renunță: dacă rămân mai puțin de `minim` clipuri, reintră întâi „altceva”, apoi toate.
    """
    pe_piesa = lambda m: m["clip"].get("song_id") is not None and m["clip"]["song_id"] == piesa_id
    # un artist într-un moment = tot clipul afară: celelalte momente din el au de obicei același artist cântând
    cu_artist = {m["cheie"][0] for m in momente if m.get("tip") == "artist"}
    alt_artist = lambda m: not pe_piesa(m) and (m["cheie"][0] in cu_artist or m["clip"].get("song_id") is not None)
    fara_artist = [m for m in momente if not alt_artist(m)]
    curat = [m for m in fara_artist if m.get("tip") != "altceva" or pe_piesa(m)]
    for lista in (curat, fara_artist):
        if len({m["cheie"][0] for m in lista}) >= minim:
            return lista
    return momente
