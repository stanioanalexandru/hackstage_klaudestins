"""Câte reclame dintr-un job încep live (artistul cântă din telefon, apoi piesa de studio intră pe beat).

Un model mic de decizie, fără AI extern, care rulează în ~1 ms:

1. **Ce se poate.** Fiecare deschidere live are nevoie de alt clip filmat pe piesa aleasă: două reclame care încep cu
   același clip nu mai sunt variante diferite. Plafonul e numărul de clipuri live distincte (și numărul de reclame cerut).
2. **Ce a mers.** Din feed știm, pentru fiecare reclamă, câte vizionări au ținut ≥ 3 s (`ad_scores.hooked_views`).
   Le grupăm după cum a început reclama (`live` sau `scena`, scris în `jobs.plan.variants.*.opening`). Thompson
   sampling pe Beta(1 + ținute, 1 + pierdute) dă P(live ține mai bine decât scena). Fără date: 0,5.
3. **Decizia.** k = round(n × P), cel puțin 1 când există un clip live (cerința: măcar o reclamă cu hook-ul cântat),
   cel mult plafonul de la 1. Reclamele live sunt cele cu cel mai bun moment live; restul încep cu scena, ca înainte.

Așa, la început (fără date) jumătate dintre reclame pornesc live; pe măsură ce publicul se uită, proporția urmează ce
ține oamenii, dar nu coboară sub una și nu repetă același clip.
"""
import random

ESANTIOANE = 4000


def p_live(istoric: dict | None, seed: int = 0) -> float:
    """P(live ține publicul mai bine decât scena). istoric = {"live": [ținute, vizionări], "scena": [...]}."""
    istoric = istoric or {}
    (hl, vl), (hs, vs) = istoric.get("live", (0, 0)), istoric.get("scena", (0, 0))
    if not vl and not vs:
        return 0.5
    r = random.Random(seed)
    castiga = sum(r.betavariate(1 + hl, 1 + vl - hl) > r.betavariate(1 + hs, 1 + vs - hs) for _ in range(ESANTIOANE))
    return castiga / ESANTIOANE


def decide(candidati: dict, n: int, istoric: dict | None = None) -> tuple[list[str], dict]:
    """candidati = {varianta: deschidere din sunet.deschideri}. Întoarce (variantele care încep live, motivul)."""
    if not candidati:
        return [], {"k": 0, "n": n, "why": "No clip was filmed on this song, so every ad opens on the scene."}
    # cel mai bun candidat pe variantă, apoi fără același clip de două ori
    ordine = sorted(candidati, key=lambda v: -candidati[v]["m"]["score"])
    distincte, clipuri = [], set()
    for v in ordine:
        c = candidati[v]["m"]["cheie"][0]
        if c not in clipuri:
            distincte.append(v)
            clipuri.add(c)
    p = p_live(istoric)
    k = max(1, min(round(n * p), len(distincte), n))
    alese = distincte[:k]
    vl, vs = ((istoric or {}).get(t, (0, 0))[1] for t in ("live", "scena"))
    why = (f"{k} of {n} ads open live: {len(distincte)} different clip{'s' if len(distincte) != 1 else ''} filmed on this song"
           + (f"; live openings held viewers better with probability {p:.0%} ({vl} live views, {vs} scene views)" if vl or vs
              else "; no feed data yet, so half open live (at least one)"))
    return alese, {"k": k, "n": n, "p_live": round(p, 3), "distinct_clips": len(distincte), "why": why}


def istoric_din_feed(sb) -> dict:
    """Ținute / vizionări pe tip de început, din reclamele reale care au intrat în feed."""
    out = {"live": [0, 0], "scena": [0, 0]}
    try:
        joburi = {j["id"]: (j.get("plan") or {}).get("variants") or {}
                  for j in sb.table("jobs").select("id, plan").not_.is_("plan", "null").execute().data}
        scoruri = sb.table("ad_scores").select("job_id, variant, views, hooked_views, is_test").execute().data
    except Exception:
        return out
    for s in scoruri:
        tip = (joburi.get(s["job_id"]) or {}).get(s["variant"], {}).get("opening")
        if tip in out and not s.get("is_test"):
            out[tip][0] += int(s.get("hooked_views") or 0)
            out[tip][1] += int(s.get("views") or 0)
    return out


if __name__ == "__main__":                        # verificare rapidă: python decizie_live.py
    m = lambda c, s: {"m": {"cheie": (c, 0), "score": s}}
    assert decide({}, 3)[0] == []
    assert len(decide({"A": m("x", .9), "B": m("x", .8), "C": m("x", .7)}, 3)[0]) == 1          # un singur clip live
    assert len(decide({"A": m("x", .9), "B": m("y", .8), "C": m("z", .7)}, 3)[0]) == 2          # fără date: jumătate
    assert len(decide({"A": m("x", .9), "B": m("y", .8), "C": m("z", .7)}, 3, {"live": [90, 100], "scena": [20, 100]})[0]) == 3
    assert len(decide({"A": m("x", .9), "B": m("y", .8), "C": m("z", .7)}, 3, {"live": [10, 100], "scena": [80, 100]})[0]) == 1
    assert len(decide({"A": m("x", .9)}, 1)[0]) == 1
    print("decizie_live ok")
