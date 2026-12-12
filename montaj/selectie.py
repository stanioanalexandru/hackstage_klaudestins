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


def alege(momente: list[dict], n: int, emotie_hook: str, hook_clip=None) -> list[dict]:
    """`hook_clip`: id-ul clipului cerut ca început (jobs.hook_clip_id); altfel cel mai bun cu eticheta."""
    if not momente:
        raise ValueError("nu am niciun moment")
    din_clip = [m for m in momente if hook_clip is not None and m["cheie"][0] == hook_clip]
    surse = din_clip or momente
    hook = next((m for m in surse if m["emotion"] == emotie_hook), surse[0])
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
    return [hook] + ordoneaza(ales[1:])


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
