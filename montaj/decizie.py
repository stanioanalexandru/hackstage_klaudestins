"""Alegerea cadrelor cu un model de decizie (liquid/d1.3-ultra, prin OpenRouter).

Modelul primește doar cifre și etichete despre fiecare moment (mișcare, energie, claritate, tipul scenei), niciodată
imagini, sunet, nume sau handle-uri. Fără OPENROUTER_API_KEY, fără internet sau la orice eroare întoarce None, iar
montajul folosește alegerea locală (selectie.py).
"""
import json
import os
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

URL, MODEL = "https://openrouter.ai/api/alpha/decisions", "liquid/d1.3-ultra"
PE_CERERE, ASTEPTARE = 5, 20                # întrebări pe cerere (limita de context), secunde
TEMA = {"A": "explosive, strongest motion", "B": "high energy, crowd and rides, inviting",
        "C": "cinematic, beautiful, sets the scene, smoother"}
ARATA = {"multime": "festival crowd dancing and shouting", "distractie": "amusement rides",
         "peisaj": "festival place, rides or scenery, no performer", "artist": "performer on stage",
         "altceva": "food or someone talking"}


def intreaba(corp: dict, cheie: str) -> dict:
    cerere = urllib.request.Request(URL, json.dumps(corp).encode(),
                                    {"Authorization": f"Bearer {cheie}", "Content-Type": "application/json"})
    for incercare in range(3):                                           # Wi-Fi-ul mai pică o secundă: reîncercăm
        try:
            with urllib.request.urlopen(cerere, timeout=ASTEPTARE) as r:
                return json.load(r)["answers"]
        except urllib.error.HTTPError:
            raise                                                        # cheie expirată sau limită atinsă: nu ajută
        except OSError:
            if incercare == 2:
                raise
            time.sleep(1 + incercare)


def alege(momente: list[dict], hook: dict, niveluri: list[float], durate: list[float], varianta: str,
          folosite: dict, dupa_hook: set, live: bool) -> list[dict] | None:
    """Planul [hook, ...] sau None. `folosite`: cheie → în câte variante dinainte apare momentul.
    `dupa_hook`: clipurile care au deschis deja partea a doua în altă variantă (se completează aici)."""
    cheie = os.environ.get("OPENROUTER_API_KEY")
    cand = [m for m in momente if m["cheie"][0] != hook["cheie"][0]]
    if not cheie or len({m["cheie"][0] for m in cand}) < 3 or not niveluri:
        return None
    coduri = {f"M{i:02d}": m for i, m in enumerate(cand)}
    miscari = sorted(m.get("motion", m["score"]) for m in cand)
    clipuri = {c: f"c{i}" for i, c in enumerate(dict.fromkeys(m["cheie"][0] for m in cand))}

    def descrie(m):
        rang = sum(x < m.get("motion", m["score"]) for x in miscari) / len(miscari)
        return (f"clip {clipuri[m['cheie'][0]]}; motion {rang:.2f}; energy score {m['score']}; build-up {m.get('rise', 0)}; "
                f"image quality {m.get('quality', 0.5)}; shows: {ARATA.get(m.get('tip'), 'unknown')}")

    criterii, intrebari, t = {k: descrie(m) for k, m in coduri.items()}, {}, durate[0]
    for i in range(1, len(niveluri)):
        drop = "This is the shot right on the bass drop, it must hit the hardest, ideally the crowd. " if i == 1 and live else ""
        intrebari[f"s{i:02d}"] = {"type": "choice", "criteria": criterii, "instructions": (
            f"{drop}Pick the shot for seconds {t:.1f}-{t + durate[i]:.1f}. Music intensity here is {niveluri[i]:.2f} "
            "(0 calm, 1 full drop). Shot motion should match it; prefer good image quality.")}
        t += durate[i]
    stare = {"task": "Edit a 15-second vertical festival ad, cut on the beat."
                     + (" It opens with a fan's concert clip with live sound, then the studio song drops." if live else ""),
             "variant": TEMA[varianta], "music_intensity_per_shot": [round(x, 2) for x in niveluri]}
    chei = list(intrebari)
    grupe = [chei[a:a + PE_CERERE] for a in range(0, len(chei), PE_CERERE)]
    try:
        with ThreadPoolExecutor(max_workers=len(grupe)) as ex:
            bucati = list(ex.map(lambda g: intreaba({"model": MODEL, "state": stare, "questions": {k: intrebari[k] for k in g}}, cheie), grupe))
        rasp = {k: v for b in bucati for k, v in b.items()}
        sanse = {i: rasp[f"s{i:02d}"].get("probabilities") or {rasp[f"s{i:02d}"]["choice"]: 1.0} for i in range(1, len(niveluri))}
    except Exception as e:
        print(f"  d1.3 nu a răspuns ({type(e).__name__}: {str(e)[:80]}), aleg local", flush=True)
        return None

    plan, aparitii = [hook] + [None] * (len(niveluri) - 1), {}
    for i in [1] + sorted(range(2, len(plan)), key=lambda i: -max(sanse[i].values())):      # întâi alegerile cele mai sigure
        vecini = {plan[j]["cheie"][0] for j in (i - 1, i + 1) if 0 <= j < len(plan) and plan[j]}

        def rang(k):
            m, clip = coduri[k], coduri[k]["cheie"][0]
            return (clip in vecini, sum(p is m for p in plan), aparitii.get(clip, 0) >= 2, i == 1 and clip in dupa_hook,
                    -sanse[i].get(k, 0) * 0.5 ** aparitii.get(clip, 0) * 0.5 ** folosite.get(m["cheie"], 0))
        m = plan[i] = coduri[min(coduri, key=rang)]
        aparitii[m["cheie"][0]] = aparitii.get(m["cheie"][0], 0) + 1
    dupa_hook.add(plan[1]["cheie"][0])
    return plan
