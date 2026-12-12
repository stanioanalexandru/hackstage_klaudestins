"""Montaj pe povești: fiecare variantă spune o idee, pe teme, și o duce până la capăt.

Temele vin din analiză (`analiza/teme.py`, model local): `quality.sec.tema` = ce se vede în fiecare secundă.
O poveste e un șir de acte; fiecare act cere una sau mai multe teme. Ideea continuă:
- un „fir” pe temă: când povestea revine la o temă, continuă același clip de unde a rămas (artistul își continuă
  piesa, mulțimea continuă să sară), în loc să sară la un cadru fără legătură;
- un fir trece la alt clip din aceeași temă abia după ~`MAX_FIR` secunde, ca să nu stea prea mult pe un cadru;
- doar secundele trecute prin poarta de calitate (`sec.usable`).

A · Drop-ul: scena și luminile în build, mulțimea explodează pe drop, artificiile la final.
B · Scena și publicul: scena și mulțimea alternează, fiecare continuă de unde a rămas.
C · Din zori până la drop: ziua (parc, plajă), apusul dacă există, scena, mulțimea noaptea.

Rulează după regulile din scena.py (David): un clip cu alt artist care cântă sau cu „altceva” nu intră în povești.
"""
from __future__ import annotations

POVESTI = {
    "A": {"titlu": "The drop", "acte": [
        (0.13, ["lumini", "scena"], True),    # build-up: înainte de drop (piesa pornește cu ~2 s înainte)
        (0.45, ["multime"]),                  # drop: mulțimea sare
        (0.70, ["scena", "multime"], True),   # artistul și publicul
        (1.00, ["artificii", "multime"]),     # finalul
    ]},
    "B": {"titlu": "Stage and crowd", "acte": [
        (1.00, ["scena", "multime"], True),
    ]},
    "C": {"titlu": "From day to the last drop", "acte": [
        (0.30, ["zi", "parc", "plaja"]),       # fără mâncare: scena.py o scoate din reclame
        (0.50, ["apus", "plaja"]),
        (0.72, ["scena", "lumini"]),
        (1.00, ["multime", "artificii"]),
    ]},
}
TEXT = {
    "A": "Când pică drop-ul\nși tot festivalul sare",
    "B": "Scena și publicul,\nîn aceeași secundă",
    "C": "Din zori\npână la ultimul drop",
}
NUME = {"scena": "stage", "artificii": "fireworks", "multime": "crowd", "lumini": "lights", "parc": "rides",
        "plaja": "beach", "apus": "sunset", "mancare": "food", "zi": "daytime"}
# o temă fără clipuri: cea mai apropiată
VECINI = {
    "lumini": ["scena", "artificii", "multime"], "scena": ["lumini", "multime"], "multime": ["scena", "lumini"],
    "artificii": ["lumini", "multime", "scena"], "apus": ["plaja", "zi", "parc"], "plaja": ["apus", "zi"],
    "zi": ["parc", "plaja", "apus"], "parc": ["zi", "lumini"],
}
NOAPTE = {"lumini", "scena", "multime", "artificii"}
MAX_FIR = 3.0      # secunde continue dintr-un clip, apoi firul trece la alt clip din aceeași temă
MIN_BUCATA = 2     # secunde la rând cu aceeași temă, ca să conteze ca bucată
MIN_TEMA_CLIP = 0.3  # o temă care acoperă mai puțin din clip e de obicei o etichetă rătăcită (un carusel „scenă”)
MIN_ACOPERIRE = 3  # câte teme din poveste trebuie să existe în lot (altfel montajul vechi)


def bucati(clipuri: list[dict]) -> dict[str, list[dict]]:
    """temă -> bucăți [{clip, tema, a, b, energie}]: secunde la rând cu aceeași temă, toate folosibile."""
    out: dict[str, list[dict]] = {}
    for c in clipuri:
        sec = (c.get("quality") or {}).get("sec") or {}
        tema = sec.get("tema")
        if not tema:
            continue
        n = len(tema)
        bun = sec.get("usable") or [1] * n
        mis, sun = sec.get("motion") or [0] * n, sec.get("sound") or [0] * n
        i = 0
        while i < n:
            j = i
            while j < n and tema[j] == tema[i] and bun[j]:
                j += 1
            parte = tema.count(tema[i]) / n if tema[i] else 0
            if tema[i] and bun[i] and j - i >= MIN_BUCATA and parte >= MIN_TEMA_CLIP:
                e = sum(mis[i:j]) / (j - i) + sum(sun[i:j]) / (j - i)
                out.setdefault(tema[i], []).append({"clip": c, "tema": tema[i], "a": float(i), "b": float(j),
                                                    "energie": e / 2})
            i = max(j, i + 1)
    return out


def se_poate(clipuri: list[dict]) -> bool:
    teme = bucati(clipuri)
    return len(teme) >= MIN_ACOPERIRE


def _cheie(c):
    return c.get("id") or c["file"]


def _liber(buc, uz, d):
    """Primul start din bucată de unde `d` secunde nu repetă ce s-a mai folosit din clip (în orice variantă)."""
    folosit = sorted(uz.get(_cheie(buc["clip"]), []))
    t = buc["a"]
    for a, b in folosit:
        if t + d <= a + 0.1:
            break
        if b > t and a < t + d:
            t = b
    return t if t + d <= buc["b"] + 0.25 else None


def monteaza(clipuri: list[dict], varianta: str, durate: list[float], evita=(),
             uz: dict | None = None, scena_intai: bool = False) -> tuple[list[dict], dict]:
    """Segmentele unei variante: [{clip, start, dur, tema}] + planul ei (pentru jobs.plan).

    `evita`: clipurile cu care încep celelalte variante (fiecare reclamă începe altfel).
    `uz`: clip -> [(a, b)] secunde deja puse în reclame (comun pentru variante): nu se repetă aceleași cadre.
    `scena_intai`: primul cadru (cel lung, de sub cârlig) e scena sau luminile, dacă lotul le are.
    """
    uz = {} if uz is None else uz
    in_alte = {k: sum(b - a for a, b in v) for k, v in uz.items()}
    teme = bucati(clipuri)
    poveste = POVESTI[varianta]
    total = sum(durate)
    fire: dict[str, dict] = {}            # temă -> {buc, t (cursor în clip), folosit (secunde continue)}
    in_reclama: dict = {}                 # clip -> secunde folosite în reclama asta
    segmente, t, ordine_act = [], 0.0, {}

    def disponibile(tema):
        for x in [tema] + VECINI.get(tema, []):
            if teme.get(x):
                return x
        return None

    def bucata_noua(tema, d, prima):
        cand = [(b, _liber(b, uz, d)) for b in teme[tema]]
        cand = [(b, st) for b, st in cand if st is not None]
        if not cand:
            return None, None

        def scor(bs):
            b, st = bs
            k = _cheie(b["clip"])
            s = min(b["b"] - st, 6) / 10 + (b["energie"] if tema in NOAPTE else 1 - b["energie"])
            s -= in_reclama.get(k, 0) / 2             # alt clip decât cele din reclama asta
            s -= in_alte.get(k, 0) / 8                # și, dacă se poate, decât cele din celelalte variante
            if prima and k in evita:
                s -= 2
            return s
        return max(cand, key=scor)

    for i, d in enumerate(durate):
        mijloc = (t + d / 2) / total
        act = next(a for a in poveste["acte"] if mijloc <= a[0] + 1e-6)
        alterneaza = len(act) > 2 and act[2]
        dorite = [x for x in (disponibile(tm) for tm in act[1]) if x]
        if not dorite:
            dorite = [max(teme, key=lambda k: len(teme[k]))]
        dorite = list(dict.fromkeys(dorite))
        if scena_intai and i == 0:
            dorite = [x for x in ("scena", "lumini") if teme.get(x)][:1] or dorite
        k_act = ordine_act.get(id(act), 0)
        if alterneaza:
            tema = dorite[k_act % len(dorite)]
        else:
            # rămâne pe tema curentă cât firul ei mai are; altfel următoarea temă din act
            tema = dorite[0]
            if segmente and segmente[-1]["tema"] in dorite:
                tema = segmente[-1]["tema"]
                f = fire.get(tema)
                if f and f["folosit"] >= MAX_FIR and len(dorite) > 1:
                    tema = dorite[(dorite.index(tema) + 1) % len(dorite)]
        ordine_act[id(act)] = k_act + 1

        f = fire.get(tema)
        continua = f and f["t"] + d <= f["buc"]["b"] + 0.25 and f["folosit"] < MAX_FIR
        if not continua:
            buc, st = bucata_noua(tema, d, prima=not segmente)
            if buc is None:   # tot ce avea tema e folosit: bucata cea mai lungă, de la început
                buc = max(teme[tema], key=lambda b: b["b"] - b["a"])
                st = buc["a"]
            f = fire[tema] = {"buc": buc, "t": st, "folosit": 0.0}
        dur_clip = float(f["buc"]["clip"].get("duration_s") or f["buc"]["b"])
        start = max(0.0, min(f["t"], dur_clip - d))
        segmente.append({"clip": f["buc"]["clip"], "start": start, "dur": d, "tema": tema,
                         "continua": bool(continua)})
        f["t"] = start + d
        f["folosit"] += d
        k = _cheie(f["buc"]["clip"])
        in_reclama[k] = in_reclama.get(k, 0) + d
        uz.setdefault(k, []).append((start, start + d))
        t += d

    # firul poveștii, pentru admin: temele în ordine, fără repetări la rând
    fir = [s["tema"] for s in segmente]
    pasi = [x for i, x in enumerate(fir) if not i or x != fir[i - 1]]
    plan = {"story": poveste["titlu"], "themes": pasi,
            "continued_cuts": sum(s["continua"] for s in segmente), "cuts": len(segmente)}
    return segmente, plan
