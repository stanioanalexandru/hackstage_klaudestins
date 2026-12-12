"""Alege și ordonează momentele pentru o variantă de reclamă.

Reguli (PLAN.md):
- varianta începe cu eticheta ei (A explozie, B energie, C atmosfera);
  dacă nu există, cu următorul moment ca scor;
- maximum 2 clipuri pe zonă;
- cu nivelurile piesei: fiecare segment ia un moment pe măsura piesei din acel loc (`potriveste`);
- fără ele: `energie` la mijloc, `atmosfera` ca respirație între vârfuri, `explozie` în hook sau final.
"""
from config import MAX_PE_ZONA, POTRIVIRE


def pool(clipuri: list[dict]) -> list[dict]:
    """Toate momentele, cu datele clipului atașate, sortate după scor."""
    out = []
    for c in clipuri:
        for k, m in enumerate(c.get("moments") or []):
            out.append({**m, "clip": c, "cheie": (c.get("id") or c["file"], k)})
    return sorted(out, key=lambda m: -m["score"])


def alege(momente: list[dict], n: int, emotie_hook: str, hook_clip=None, evita=(),
          niveluri: list[float] | None = None, folosite: dict | None = None, hook_cheie=None) -> list[dict]:
    """`hook_clip`: id-ul clipului cerut ca început (jobs.hook_clip_id); altfel cel mai bun cu eticheta.
    `hook_cheie`: momentul exact ales ca început de judecătorul AI (`judecator.py`); are întâietate.

    `niveluri`: cât de puternică e piesa în fiecare segment (beat.niveluri).
    `folosite`: cheie → în câte variante dinainte apare momentul.
    """
    if not momente:
        raise ValueError("nu am niciun moment")
    din_clip = [m for m in momente if hook_clip is not None and m["cheie"][0] == hook_clip]
    surse = din_clip or [m for m in momente if m["cheie"][0] not in evita] or momente   # alt început decât variantele dinainte
    hook = (next((m for m in momente if hook_cheie is not None and m["cheie"] == hook_cheie), None)
            or next((m for m in surse if m["emotion"] == emotie_hook), None) or rezerva(surse, emotie_hook))
    if niveluri:
        return potriveste(momente, hook, niveluri, folosite or {})
    ales = [hook]
    zone = {hook["clip"]["zone"]: {hook["cheie"][0]}}   # zonă → clipurile distincte folosite
    clipuri = {hook["cheie"][0]}

    def ia(conditie):
        for m in momente:
            if len(ales) >= n:
                return
            if m in ales or not conditie(m):
                continue
            ales.append(m)
            zone.setdefault(m["clip"]["zone"], set()).add(m["cheie"][0])
            clipuri.add(m["cheie"][0])

    # „maximum 2 clipuri pe zonă”: un alt moment dintr-un clip deja ales nu consumă locul
    zona_ok = lambda m: (m["cheie"][0] in zone.get(m["clip"]["zone"], set())
                         or len(zone.get(m["clip"]["zone"], set())) < MAX_PE_ZONA)
    clip_nou = lambda m: m["cheie"][0] not in clipuri
    ia(lambda m: clip_nou(m) and zona_ok(m))   # clip nou, zonă cu loc
    ia(zona_ok)                                 # alt moment din același clip
    if len({m["clip"]["zone"] for m in momente}) < 3:   # aproape totul dintr-o zonă: limita n-are sens
        ia(clip_nou)
        ia(lambda m: True)
    baza = list(ales)
    i = 1 if len(baza) > 1 else 0
    while len(ales) < n:                        # prea puține momente: repetăm
        ales.append(baza[i % len(baza)])
        i += 1
    rest = ordoneaza(ales[1:])
    k = EMOTII_ORDINE.index(emotie_hook) if emotie_hook in EMOTII_ORDINE else 0
    if k and len(rest) > 2:                     # mijlocul diferă de la o variantă la alta
        mijloc, final = rest[:-1], rest[-1:]
        k = k * max(1, len(mijloc) // 3) % len(mijloc)
        rest = mijloc[k:] + mijloc[:k] + final
    return [hook] + rest


def intensitati(momente: list[dict]) -> dict:
    """Cheie → cât de intens e momentul, 0–1: locul lui după scor între celelalte + eticheta."""
    scoruri = [m["score"] for m in momente]
    out = {}
    for m in momente:
        loc = (sum(s < m["score"] for s in scoruri) + 0.5 * scoruri.count(m["score"])) / len(scoruri)
        out[m["cheie"]] = 0.5 * loc + 0.5 * POTRIVIRE["eticheta"].get(m["emotion"], 0.5)
        if "ai_intensitate" in m:   # judecătorul AI a spus unde merge momentul (respirație..vârf): jumătate din decizie
            out[m["cheie"]] = 0.5 * out[m["cheie"]] + 0.5 * m["ai_intensitate"]
    return out


def potriveste(momente: list[dict], hook: dict, niveluri: list[float], folosite: dict) -> list[dict]:
    """Alege pentru fiecare segment momentul cu intensitatea cea mai apropiată de nivelul piesei.

    Segmentele cele mai puternice și cele mai calme aleg primele. Fără același clip la rând, fără momente
    repetate și maximum MAX_PE_ZONA clipuri pe zonă, cât timp mai are din ce alege; un clip deja folosit
    e doar penalizat, ca varietatea să nu aducă un clip calm pe drop.
    """
    intens = intensitati(momente)
    plan = [hook] + [None] * (len(niveluri) - 1)
    aparitii = {hook["cheie"]: 1}
    clipuri = {hook["cheie"][0]: 1}
    zone = {hook["clip"]["zone"]: {hook["cheie"][0]}}
    medie = sum(niveluri) / len(niveluri)
    limita_zona = len({m["clip"]["zone"] for m in momente}) >= 3   # aproape totul dintr-o zonă: limita n-are sens

    for i in sorted(range(1, len(plan)), key=lambda i: -abs(niveluri[i] - medie)):
        vecini = {plan[j]["cheie"][0] for j in (i - 1, i + 1) if 0 <= j < len(plan) and plan[j]}

        def rang(m):
            clip, zona = m["cheie"][0], zone.get(m["clip"]["zone"], set())
            return (clip in vecini,                                        # același clip de două ori la rând
                    aparitii.get(m["cheie"], 0),                           # moment repetat
                    limita_zona and clip not in zona and len(zona) >= MAX_PE_ZONA)         # zonă plină

        def valoare(m):
            apropiere = 1 - abs(intens[m["cheie"]] - niveluri[i])
            return (POTRIVIRE["tip"].get(m.get("tip"), 0) * niveluri[i] + POTRIVIRE["pondere"] * apropiere + (1 - POTRIVIRE["pondere"]) * m["score"]
                    - POTRIVIRE["repetare"] * (folosite.get(m["cheie"], 0) + clipuri.get(m["cheie"][0], 0)))

        m = min(momente, key=lambda m: (rang(m), -valoare(m)))
        plan[i] = m
        aparitii[m["cheie"]] = aparitii.get(m["cheie"], 0) + 1
        clipuri[m["cheie"][0]] = clipuri.get(m["cheie"][0], 0) + 1
        zone.setdefault(m["clip"]["zone"], set()).add(m["cheie"][0])
    return plan


EMOTII_ORDINE = ["explozie", "energie", "atmosfera"]


def rezerva(momente: list[dict], emotie: str) -> dict:
    """Nu există niciun moment cu eticheta cerută: variantele trebuie să rămână diferite.

    explozie → cel mai puternic moment; energie → cel mai bun dintr-un alt clip decât primul;
    atmosfera → cel mai calm (scorul cel mai mic).
    """
    if emotie == "atmosfera":
        return momente[-1]
    if emotie == "energie":
        return next((m for m in momente if m["cheie"][0] != momente[0]["cheie"][0]), momente[0])
    return momente[0]


def ordoneaza(rest: list[dict]) -> list[dict]:
    """Lucrează pe poziții, nu pe obiecte: același moment poate apărea de mai multe ori."""
    idx = list(range(len(rest)))
    final = next((i for i in idx if rest[i]["emotion"] == "explozie"), None)
    varfuri = [i for i in idx if rest[i]["emotion"] != "atmosfera" and i != final]
    calme = [i for i in idx if rest[i]["emotion"] == "atmosfera"]
    ordine = []
    while varfuri or calme:
        if varfuri:
            ordine.append(varfuri.pop(0))
        if calme:
            ordine.append(calme.pop(0))
    if final is not None:
        ordine.append(final)
    out = [rest[i] for i in ordine]
    # evităm același clip de două ori la rând
    for i in range(1, len(out)):
        if out[i]["cheie"][0] == out[i - 1]["cheie"][0]:
            for j in range(i + 1, len(out)):
                if out[j]["cheie"][0] != out[i - 1]["cheie"][0]:
                    out[i], out[j] = out[j], out[i]
                    break
    return out


def fereastra(m: dict, dur: float, durata_clip: float) -> float:
    """De unde tăiem `dur` secunde din moment: de la începutul lui, sau centrat dacă e mai scurt."""
    lung = m["end_s"] - m["start_s"]
    start = m["start_s"] if lung >= dur else m["start_s"] - (dur - lung) / 2
    return max(0.0, min(start, durata_clip - dur))
