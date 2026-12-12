"""Textele reclamei: cârligul de la început, cuvântul de pe drop și îndemnul de la final.

Biblioteca e scrisă de mână, după tiparele care țin oamenii în primele 2 secunde (research, 12.12.2026):
buclă de curiozitate („wait for it”, „watch the crowd at 0:04”), FOMO („see what you missed”), POV, contrast
(„some festivals you watch. this one you live.”), plus ce se vede în reclamă (noapte, apus, mulțime, scenă).
Fără cifre și fără „sold out” inventate: nu afirmăm nimic ce nu știm.

Cine alege: `liquid/d1.3-ultra` (API-ul de decizii OpenRouter, ca în decizie.py) primește doar textul cârligelor
și o descriere în cuvinte a reclamei (teme, piesă, deschidere), niciodată imagini. AI-ul **alege** din listă, nu
scrie: textul rămâne mereu unul verificat. Fără cheie, fără internet sau la eroare: regula de mai jos (etichete
comune cu reclama + noroc), la fel de variată. Ultimele cârlige folosite stau deoparte, ca reclamele să nu semene.

`|` în text = a doua parte intră pe beat-ul următor. `{drop}` = secunda drop-ului din reclamă („0:04”).
"""
from __future__ import annotations

import json
import os
import random
import urllib.request

from config import MEDIA

# (text, familie, etichete): etichetele spun la ce reclamă se potrivește; „orice” merge peste tot
CARLIGE = [
    # FOMO
    ("SEE WHAT|YOU MISSED", "fomo", {"orice"}),
    ("YOU HAD TO|BE THERE", "fomo", {"orice"}),
    ("THIS IS WHAT|YOU SKIPPED", "fomo", {"orice"}),
    ("YOUR FRIENDS WERE HERE.|WERE YOU?", "fomo", {"multime"}),
    ("DON'T HEAR ABOUT IT|ON MONDAY", "fomo", {"orice"}),
    ("EVERYONE'S STILL|TALKING ABOUT THIS", "fomo", {"multime"}),
    ("YOU WEREN'T HERE.|HERE'S WHAT HAPPENED", "fomo", {"orice"}),
    ("IMAGINE MISSING|THIS", "fomo", {"scena", "multime"}),
    # POV
    ("POV: YOU|STAYED HOME", "pov", {"orice"}),
    ("POV: FRONT ROW|WHEN IT DROPS", "pov", {"scena"}),
    ("POV: YOU SAID|\"JUST ONE MORE SONG\"", "pov", {"noapte"}),
    ("POV: YOU'RE WATCHING|FROM YOUR COUCH", "pov", {"orice"}),
    ("POV: THE BASS HITS|AND EVERYONE JUMPS", "pov", {"multime"}),
    ("POV: GOLDEN HOUR|ON THE DANCEFLOOR", "pov", {"apus", "zi", "plaja"}),
    # curiozitate (plata vine chiar pe drop)
    ("WAIT|FOR THE DROP", "curiozitate", {"orice"}),
    ("WATCH THE CROWD|AT {drop}", "curiozitate", {"multime"}),
    ("NOBODY WAS READY|FOR THIS", "curiozitate", {"orice"}),
    ("THE MOMENT|EVERYONE FILMED", "curiozitate", {"multime", "scena"}),
    ("KEEP WATCHING.|IT GETS LOUDER", "curiozitate", {"orice"}),
    ("3 SECONDS.|THEN THIS", "curiozitate", {"orice"}),
    # contrast
    ("SOME FESTIVALS YOU WATCH.|THIS ONE YOU LIVE", "contrast", {"orice"}),
    ("MOST NIGHTS END.|THIS ONE DIDN'T", "contrast", {"noapte"}),
    ("NOT A MOVIE.|JUST ANOTHER NIGHT HERE", "contrast", {"orice"}),
    ("FILMED BY THE CROWD.|NOT A CAMERA CREW", "contrast", {"multime"}),
    ("NO FILTERS.|JUST THIS CROWD", "contrast", {"multime"}),
    ("THE SUN WENT DOWN.|THE VOLUME WENT UP", "contrast", {"apus", "noapte"}),
    # atmosferă: ce se vede
    ("SOME NIGHTS|YOU CAN'T EXPLAIN", "atmosfera", {"noapte"}),
    ("NOBODY WANTED|TO GO HOME", "atmosfera", {"noapte", "multime"}),
    ("3 A.M. AND|NOBODY'S LEAVING", "atmosfera", {"noapte"}),
    ("FROM SUNSET|TO SUNRISE", "atmosfera", {"apus", "noapte"}),
    ("GOLDEN HOUR|HITS DIFFERENT HERE", "atmosfera", {"apus", "zi", "plaja"}),
    ("SUMMER,|AT FULL VOLUME", "atmosfera", {"zi", "plaja", "orice"}),
    ("THE NIGHT|THE SKY LIT UP", "atmosfera", {"artificii"}),
    ("ONE BEAT.|THOUSANDS OF HANDS", "atmosfera", {"multime"}),
    ("EVERY PHONE|IN THE AIR", "atmosfera", {"multime", "scena"}),
    ("THIS IS WHAT|SUMMER SOUNDS LIKE", "atmosfera", {"orice"}),
    # amintire
    ("REMEMBER|THIS FEELING?", "amintire", {"orice"}),
    ("SAVE THIS|FOR NEXT SUMMER", "amintire", {"orice"}),
    ("SEND THIS TO|WHO YOU'RE GOING WITH", "amintire", {"orice"}),
    ("THE WEEKEND|YOU'LL TALK ABOUT", "amintire", {"orice"}),
]

# cuvântul mare de pe drop: plata cârligului, 1–2 cuvinte
DROP = [
    ("LOUDER", {"orice"}), ("HANDS UP", {"multime", "scena"}), ("ALL NIGHT", {"noapte"}), ("NO SLEEP", {"noapte"}),
    ("FEEL THAT?", {"orice"}), ("TOGETHER", {"multime"}), ("RIGHT HERE", {"orice"}), ("ONE MORE", {"orice"}),
    ("LET GO", {"orice"}), ("TURN IT UP", {"orice"}), ("THIS.", {"orice"}), ("JUMP", {"multime"}),
    ("SKY HIGH", {"artificii"}), ("GOLDEN", {"apus", "zi"}), ("NOW.", {"orice"}), ("FULL VOLUME", {"orice"}),
]

# rândul mic de deasupra lui „BUY YOUR TICKET NOW”, legat de familia cârligului (închide bucla deschisă la început)
INDEMN = {
    "fomo": ["DON'T MISS IT AGAIN", "NEXT TIME, BE THERE", "DON'T HEAR ABOUT IT LATER"],
    "pov": ["DON'T WATCH IT FROM HOME", "YOUR TURN", "NEXT POV IS YOURS"],
    "curiozitate": ["NOW FEEL IT LIVE", "IT HITS HARDER IN PERSON", "THE NEXT DROP IS YOURS"],
    "contrast": ["COME LIVE IT", "BE IN THE NEXT ONE", "FILM THE NEXT ONE YOURSELF"],
    "atmosfera": ["YOUR SPOT IS WAITING", "THIS SUMMER IS YOURS", "SEE YOU ON THE FRONT ROW"],
    "amintire": ["BRING YOUR PEOPLE", "SAME TIME NEXT YEAR?", "MAKE YOUR OWN"],
}
PASTILA = ["TICKETS ON SALE", "LINK IN BIO", "TICKETS · LINK IN BIO"]
CTA = "BUY YOUR|TICKET NOW"

URL, MODEL = "https://openrouter.ai/api/alpha/decisions", os.environ.get("PULSE_AI_MODEL", "liquid/d1.3-ultra")
RECENTE = MEDIA / "cache" / "carlige_recente.json"
TINE_MINTE = 12                     # câte cârlige recente stau deoparte
DESPRE = {"A": "explosive, the drop and the crowd jumping", "B": "high energy, stage and crowd together",
          "C": "cinematic, atmosphere, from day to night"}
ARATA = {"scena": "the stage and the DJ/artist", "multime": "the crowd dancing", "lumini": "stage lights",
         "artificii": "fireworks", "apus": "sunset", "plaja": "the beach", "zi": "daytime", "parc": "rides",
         "noapte": "night"}


def _recente() -> list[str]:
    try:
        return json.loads(RECENTE.read_text())
    except (OSError, ValueError):
        return []


def _tine_minte(texte: list[str]) -> None:
    try:
        RECENTE.parent.mkdir(parents=True, exist_ok=True)
        RECENTE.write_text(json.dumps((_recente() + texte)[-TINE_MINTE:]))
    except OSError:
        pass


def _ai(candidati: list[int], continut: dict[str, set], extra: dict) -> dict[str, dict] | None:
    """{varianta: {index: probabilitate}} de la modelul de decizie, sau None."""
    cheie = os.environ.get("OPENROUTER_API_KEY")
    if not cheie:
        return None
    criterii = {f"H{i:02d}": CARLIGE[i][0].replace("|", " ").replace("{drop}", extra["drop"]) for i in candidati}
    intrebari = {}
    for v, tags in continut.items():
        vede = ", ".join(ARATA[t] for t in sorted(tags) if t in ARATA) or "festival moments"
        intrebari[v] = {"type": "choice", "criteria": criterii, "instructions": (
            f"Pick the on-screen hook for the first 2 seconds of ad {v} ({DESPRE.get(v, '')}). The ad shows: {vede}. "
            "It must make a festival-goer stop scrolling, match what is on screen, and feel premium, not cheesy.")}
    corp = {"model": MODEL, "questions": intrebari, "state": {
        "task": "15-second vertical ad for a music festival, made from fans' phone clips, sold to people who did not go.",
        "structure": f"hook text 0-2 s over a stage shot, the festival name, then the drop at {extra['drop']} with fast cuts, "
                     "and 'buy your ticket now' at the end", "song": extra.get("piesa") or "festival track"}}
    cerere = urllib.request.Request(URL, json.dumps(corp).encode(),
                                    {"Authorization": f"Bearer {cheie}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(cerere, timeout=8) as r:
            rasp = json.load(r)["answers"]
        return {v: {int(k[1:]): p for k, p in (rasp[v].get("probabilities") or {rasp[v]["choice"]: 1.0}).items()}
                for v in continut}
    except Exception as e:
        print(f"  cârligele: d1.3 nu a răspuns ({type(e).__name__}), aleg local", flush=True)
        return None


def alege(continut: dict[str, set], seed: str, drop_s: float | None = None, piesa: str | None = None,
          ai: bool = True) -> dict[str, dict]:
    """Textele fiecărei variante: {v: {carlig, familie, drop, indemn, pastila, cta, ales_de}}.

    `continut`: {varianta: etichete} cu ce se vede în reclamă (scena, multime, noapte, apus, ...).
    Fiecare variantă primește alt cârlig, alt cuvânt pe drop și alt îndemn.
    """
    rng = random.Random(seed)
    drop = f"0:{int(round(drop_s)):02d}" if drop_s else "0:04"
    recente = set(_recente())
    candidati = [i for i, (t, _, _) in enumerate(CARLIGE) if t not in recente]
    if len(candidati) < 3 * len(continut):
        candidati = list(range(len(CARLIGE)))
    if not drop_s:                                         # „at 0:04” doar când știm unde e drop-ul
        candidati = [i for i in candidati if "{drop}" not in CARLIGE[i][0]]

    def potrivire(i, tags):
        e = CARLIGE[i][2]
        return len(e & tags) + (0.4 if "orice" in e else 0)

    sanse = _ai(candidati, continut, {"drop": drop, "piesa": piesa}) if ai else None
    out, luate, familii, drop_luate, indemn_luate = {}, set(), [], set(), set()
    for v, tags in continut.items():
        tags = set(tags) | {"orice"}
        ramase = [i for i in candidati if i not in luate] or candidati

        def scor(i):
            s = potrivire(i, tags) + rng.random() * 0.9      # norocul ține reclamele diferite între loturi
            if CARLIGE[i][1] in familii:
                s -= 0.8                                      # altă familie decât variantele de dinainte
            if sanse:
                s += 3 * sanse.get(v, {}).get(i, 0)
            return s
        i = max(ramase, key=scor)
        luate.add(i)
        text, familie, _ = CARLIGE[i]
        familii.append(familie)
        cuv = max((d for d in DROP if d[0] not in drop_luate),
                  key=lambda d: len(d[1] & tags) + rng.random() * 1.2)[0]
        drop_luate.add(cuv)
        ind = [x for x in INDEMN[familie] if x not in indemn_luate] or INDEMN[familie]
        indemn = rng.choice(ind)
        indemn_luate.add(indemn)
        out[v] = {"carlig": text.replace("{drop}", drop), "familie": familie, "drop": cuv, "indemn": indemn,
                  "pastila": rng.choice(PASTILA), "cta": CTA,
                  "ales_de": "d1.3" if sanse and max(sanse.get(v, {0: 0}).values()) > 0 else "regula"}
    _tine_minte([CARLIGE[i][0] for i in luate])
    return out


def continut(segmente_teme: list[str], tipuri: list[str]) -> set:
    """Etichetele unei reclame din temele pe secundă (povești) sau din tipurile momentelor (scena.py)."""
    harta = {"artist": "scena", "distractie": "parc", "peisaj": "zi"}
    tags = {t for t in segmente_teme if t} | {harta.get(t, t) for t in tipuri if t}
    noapte = sum(t in ("scena", "lumini", "artificii", "multime") for t in segmente_teme)
    if {"lumini", "artificii"} & tags or (segmente_teme and noapte >= len(segmente_teme) * 0.6):
        tags.add("noapte")
    return tags & {"scena", "multime", "lumini", "artificii", "apus", "plaja", "zi", "parc", "noapte"}
