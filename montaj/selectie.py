"""Alege și ordonează momentele pentru o variantă de reclamă.

Reguli (PLAN.md):
- varianta începe cu eticheta ei (A explozie, B energie, C atmosfera);
  dacă nu există, cu următorul moment ca scor;
- maximum 2 clipuri pe zonă;
- `energie` la mijloc, `atmosfera` ca respirație între vârfuri, `explozie` în hook sau final.
"""
from config import MAX_PE_ZONA


def pool(clipuri: list[dict]) -> list[dict]:
    """Toate momentele, cu datele clipului atașate, sortate după scor."""
    out = []
    for c in clipuri:
        for k, m in enumerate(c.get("moments") or []):
            out.append({**m, "clip": c, "cheie": (c.get("id") or c["file"], k)})
    return sorted(out, key=lambda m: -m["score"])


def alege(momente: list[dict], n: int, emotie_hook: str, hook_clip=None, evita=()) -> list[dict]:
    """`hook_clip`: id-ul clipului cerut ca început (jobs.hook_clip_id); altfel cel mai bun cu eticheta."""
    if not momente:
        raise ValueError("nu am niciun moment")
    din_clip = [m for m in momente if hook_clip is not None and m["cheie"][0] == hook_clip]
    surse = din_clip or [m for m in momente if m["cheie"][0] not in evita] or momente   # alt început decât variantele dinainte
    hook = next((m for m in surse if m["emotion"] == emotie_hook), None) or rezerva(surse, emotie_hook)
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
