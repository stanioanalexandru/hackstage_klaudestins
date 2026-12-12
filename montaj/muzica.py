"""Piese de festival generate cu ElevenLabs Music (music_v1), în locul pieselor sintetice de test.

    .venv/bin/python muzica.py festival-126       # una dintre piesele de mai jos (PIESE)
    .venv/bin/python muzica.py --toate

Piesele cu `sectiuni` se compun pe părți (composition_plan): intro, build cu o pauză scurtă, drop cu un motiv care se
ține minte, apoi a doua parte a drop-ului cu variație. Așa piesa merge ca o melodie, nu ca o buclă.

Fiecare piesă: 30 s, instrumentală, build-up și drop pe la secunda 8. Scriptul măsoară unde cade drop-ul (cel mai mare
salt de volum) și pune `chorus_s` (de unde pornește reclama) cu o măsură (4 beat-uri) înainte: reclama începe pe
finalul build-up-ului și drop-ul pică după ~2 s, ca în povești (povesti.py).
Scrie `media-local/piese/<id>.mp3` și rândul din `piese.json`; `worker.py --piese` le urcă în `songs`.
Cheia: ELEVENLABS_API_KEY în .env. Piesele sunt generate cu AI: se declară (Art. 9.2, 5.2) și nu intră în git.
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

import librosa
import numpy as np
from dotenv import load_dotenv

from config import PIESE, PIESE_JSON

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
API = "https://api.elevenlabs.io/v1/music"

PIESE_NOI = {
    "festival-126": {
        "title": "Main Stage Drop", "bpm": 126,
        "prompt": ("Instrumental only, no vocals, no speech. Euphoric festival main stage EDM, progressive house, "
                   "126 bpm. An 8 second build-up with risers, a snare roll and filtered chords, then a big drop at "
                   "8 seconds: heavy four-on-the-floor kick, wide supersaw lead, crowd-pleasing hook. Keep the full "
                   "drop energy until the end. Clean, loud, modern mix."),
    },
    "apus-122": {
        "title": "Sunset Beach", "bpm": 122,
        "prompt": ("Instrumental only, no vocals, no speech. Melodic house for a summer festival at sunset by the "
                   "sea, 122 bpm, warm and euphoric. An 8 second build with warm pads and a rising arpeggio, then "
                   "the drop at 8 seconds: deep groovy bassline, punchy kick, bright plucked melody. Keep the groove "
                   "to the end. Clean modern mix."),
    },
    # piese compuse pe părți: drop la secunda 10, deci reclama (de la chorus_s, o măsură înainte) prinde finalul
    # build-ului, drop-ul și schimbarea de la secunda 20, la jumătatea reclamei
    "drop-124": {
        "title": "Hands Up Tonight", "bpm": 124,
        "stiluri": ["festival EDM", "big room house", "124 bpm", "euphoric", "catchy synth lead hook",
                    "wordless chopped vocal hook", "loud modern mix", "instrumental"],
        "fara": ["spoken words", "lyrics", "lo-fi", "ambient", "slow tempo"],
        "sectiuni": [
            ("Intro", 4000, ["filtered piano chords", "wordless vocal chop teaser", "soft claps"]),
            ("Build", 6000, ["rising synth riser", "accelerating snare roll", "pitch rising", "filter opening",
                             "one beat of silence right before the drop"]),
            ("Drop", 10000, ["huge drop", "heavy four-on-the-floor kick", "catchy supersaw lead melody",
                             "chopped vocal hook answering the lead", "pumping sidechain bass"]),
            ("Drop variation", 10000, ["the same hook one octave higher", "extra percussion and claps",
                                       "crash and fill every four bars", "full energy to the end"]),
        ],
    },
    "groove-122": {
        "title": "Front Row", "bpm": 122,
        "stiluri": ["afro house", "tech house groove", "122 bpm", "hypnotic", "catchy marimba and synth hook",
                    "wordless vocal chants", "punchy modern mix", "instrumental"],
        "fara": ["spoken words", "lyrics", "slow tempo", "orchestral"],
        "sectiuni": [
            ("Intro", 4000, ["shakers and congas", "deep filtered bass", "distant vocal chant"]),
            ("Build", 6000, ["percussion building up", "riser", "vocal chant getting louder", "short break before the drop"]),
            ("Drop", 10000, ["rolling bassline", "punchy kick", "catchy marimba melody hook", "call and response vocal chops"]),
            ("Drop variation", 10000, ["hook with a new counter melody", "open hi-hats", "tom fills", "keeps the groove"]),
        ],
    },
    "apus-120": {
        "title": "Golden Hour", "bpm": 120,
        "stiluri": ["melodic house", "summer festival sunset", "120 bpm", "warm and emotional",
                    "memorable plucked melody", "airy wordless vocal", "clean modern mix", "instrumental"],
        "fara": ["spoken words", "lyrics", "aggressive", "dubstep"],
        "sectiuni": [
            ("Intro", 4000, ["warm pads", "soft arpeggio", "ocean-like texture"]),
            ("Build", 6000, ["arpeggio rising", "white noise riser", "snare roll", "breath before the drop"]),
            ("Drop", 10000, ["deep groovy bassline", "punchy kick", "bright plucked melody hook", "airy vocal oohs"]),
            ("Drop variation", 10000, ["melody with a second harmony", "string swell", "percussion fills", "uplifting"]),
        ],
    },
}


def genereaza(pid: str) -> dict:
    p = PIESE_NOI[pid]
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key:
        sys.exit("Lipsește ELEVENLABS_API_KEY din .env")
    if "sectiuni" in p:
        body = {"model_id": "music_v1", "composition_plan": {
            "positive_global_styles": p["stiluri"], "negative_global_styles": p["fara"],
            "sections": [{"section_name": n, "positive_local_styles": st, "negative_local_styles": [],
                          "duration_ms": ms, "lines": []} for n, ms, st in p["sectiuni"]]}}
    else:
        body = {"prompt": p["prompt"], "music_length_ms": 30000, "model_id": "music_v1"}
    req = urllib.request.Request(API, data=json.dumps(body).encode(), method="POST",
                                 headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            audio = r.read()
    except urllib.error.HTTPError as e:   # doar motivul, niciodată cererea (cheia e în header)
        sys.exit(f"ElevenLabs a refuzat ({e.code}): {e.read()[:300].decode(errors='replace')}")
    PIESE.mkdir(parents=True, exist_ok=True)
    f = PIESE / f"{pid}.mp3"
    f.write_bytes(audio)
    drop = gaseste_drop(f, sum(ms for _, ms, _ in p["sectiuni"][:2]) / 1000 if "sectiuni" in p else None)
    rand = {"id": pid, "title": p["title"], "artist": "PULSE (generată cu AI, ElevenLabs)", "file_name": f.name,
            "chorus_s": round(max(0.0, drop - 4 * 60 / p["bpm"]), 2), "drop_s": round(drop, 2), "bpm": p["bpm"]}
    piese = json.loads(PIESE_JSON.read_text()) if PIESE_JSON.exists() else []
    piese = [x for x in piese if x["id"] != pid] + [rand]
    PIESE_JSON.write_text(json.dumps(piese, ensure_ascii=False, indent=2))
    print(f"{pid}: {f} ({len(audio) // 1024} KB), drop la {drop:.2f} s", flush=True)
    return rand


def gaseste_drop(f: Path, cam: float | None = None) -> float:
    """Secunda unde volumul sare cel mai tare față de secundele dinainte (4–22 s; cu `cam`, ±2 s în jurul lui), pe un beat."""
    y, sr = librosa.load(str(f), sr=22050, mono=True)
    rms = librosa.feature.rms(y=y, hop_length=512)[0]
    t = librosa.times_like(rms, sr=sr, hop_length=512)
    db = 20 * np.log10(rms + 1e-9)
    best, at = -1e9, 8.0
    lo, hi = (cam - 2, cam + 2) if cam else (4, 22)
    for i in np.where((t >= lo) & (t <= hi))[0]:
        inainte = db[(t >= t[i] - 2) & (t < t[i])].mean()
        dupa = db[(t >= t[i]) & (t < t[i] + 2)].mean()
        if dupa - inainte > best:
            best, at = dupa - inainte, float(t[i])
    onsets = librosa.onset.onset_detect(y=y, sr=sr, units="time", backtrack=True)
    if len(onsets):
        at = float(onsets[np.abs(onsets - at).argmin()])
    return at


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("id", nargs="?", choices=list(PIESE_NOI))
    ap.add_argument("--toate", action="store_true")
    a = ap.parse_args()
    for pid in (PIESE_NOI if a.toate else [a.id] if a.id else ap.error("dă un id sau --toate")):
        genereaza(pid)
