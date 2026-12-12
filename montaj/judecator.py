"""Judecătorul AI pentru loturile din /admin/ads: decide pe cifre, fără nicio imagine (Art. 9.5).

Fiecare moment bun al lotului e descris doar prin numere: zona, secundele, sunetul, mișcarea mulțimii, creșterea
bruscă, calitatea imaginii și eticheta, medii din `clips.quality.sec`, scrise de analiza. Modelul
(`liquid/d1.3-ultra`, API-ul de decizii de pe OpenRouter, ~0,7 s și sub 0,001 $ pe lot) răspunde:
- pentru fiecare moment: cât de puternic e (slab..puternic) și unde merge (respirație..vârf pe drop);
- pentru A / B / C: cu ce moment începe varianta.
Codul folosește răspunsurile: scoate momentele slabe, iar notele intră în scorul și intensitatea cu care montajul
potrivește momentele pe piesă (`selectie.py`). Fiecare variantă își alege începutul doar dintre momentele cu eticheta
ei (A explozie, B energie, C atmosferă, ca în PLAN.md). Cu un favorit clar decide AI-ul; cu doi favoriți, AI-ul face
scurta listă și câștigă cel cu cifrele mai potrivite variantei; altfel decide regula.
Fără cheie sau dacă modelul nu răspunde: None, iar montajul merge pe regulile de dinainte. Răspunsurile stau în cache.

    .venv/bin/python judecator.py      # încercare pe momente inventate
"""
import hashlib
import json
import os
import sys
import urllib.request
from pathlib import Path

from dotenv import load_dotenv

from config import MEDIA, VARIANTE

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
MODEL = os.environ.get("PULSE_AI_MODEL", "liquid/d1.3-ultra")
URL = "https://openrouter.ai/api/alpha/decisions"
CACHE = MEDIA / "cache" / "judecator"

MAX_MOMENTE = 40       # câte momente îi arătăm (cele mai bune după scorul măsurat)
MAX_INCEPUTURI = 8     # dintre câte alege începutul unei variante (cel mult unul pe clip)
SLAB = 0.3             # putere sub atât: momentul iese din reclame...
MIN_RAMASE = 6         # ...cât timp rămân cel puțin atâtea
FAVORIT = 1.5          # favorit clar: de 1,5 ori mai probabil decât al doilea -> decide AI-ul
SCURTA_LISTA = 0.5     # altfel, dacă primii doi au împreună cel puțin atât, dintre ei câștigă cel cu cifrele mai potrivite
MAX_SCOASE = 1 / 3     # AI-ul scoate cel mult o treime din momente
PONDERE_AI = 0.5       # cât din scorul folosit la montaj vine de la AI (restul: scorul măsurat)

TASK = ("You are the editor of a 15-second vertical ad for a music festival, cut on the beat of a track. "
        "You never see the footage: each moment is described only by measurements from 0 to 1, taken from the "
        "picture and the sound of the crowd. 'sound' is how loud the crowd is, 'crowd motion' is how much people "
        "move (camera movement removed), 'sudden rise' is how sharply sound and motion jump, 'image' is sharpness "
        "and light. A strong ad grabs attention in the first second, builds up, and lands its loudest moments on the drop.")
ZONE = {"main_stage": "main stage", "cafenea": "café", "distractie": "fun zone", "plaja": "beach", "camping": "camping"}
EMO = {"explozie": "explosion (sound and motion jump together)", "energie": "energy (steady loud, moving crowd)",
       "atmosfera": "atmosphere (calm, good image)"}
INCEPUT = {
    "A": "Pick the best opening for variant A: it must open on an explosion, the moment the crowd erupts.",
    "B": "Pick the best opening for variant B: it opens with steady crowd energy, people already moving and loud.",
    "C": "Pick the best opening for variant C: it opens with atmosphere, a calm good-looking shot that sets the scene.",
}


def _medii(clip: dict, m: dict) -> dict | None:
    sec = (clip.get("quality") or {}).get("sec")
    if not sec:
        return None
    a, b = int(m["start_s"]), max(int(m["start_s"]) + 1, int(round(m["end_s"])))
    out = {}
    for k in ("sound", "motion", "rise", "image"):
        v = sec.get(k, [])[a:b]
        out[k] = round(sum(v) / len(v), 2) if v else None
    return out


def descrie(clip: dict, m: dict) -> str:
    """O linie de text, doar numere și etichete. Fără handle, fără nume, fără imagini."""
    s = _medii(clip, m)
    parti = [ZONE.get(clip.get("zone"), clip.get("zone") or "unknown zone"),
             f"{m['start_s']:.1f}-{m['end_s']:.1f} s of a {float(clip.get('duration_s') or 0):.0f} s clip",
             f"label {EMO.get(m['emotion'], m['emotion'])}", f"energy {m['score']:.2f}"]
    if s:
        fara_sunet = any(w.get("code") == "no_sound" for w in (clip.get("quality") or {}).get("warnings", []))
        parti += ["no sound recorded (the ad plays the track anyway)" if fara_sunet else f"sound {s['sound']}",
                  f"crowd motion {s['motion']}", f"sudden rise {s['rise']}", f"image {s['image']}"]
    return ", ".join(parti)


def _intreaba(state: dict, questions: dict, timeout: float = 30.0) -> dict | None:
    corp = {"model": MODEL, "state": state, "questions": questions}
    raw = json.dumps(corp, sort_keys=True, ensure_ascii=False)
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / (hashlib.sha256(raw.encode()).hexdigest()[:24] + ".json")
    if f.exists():
        return json.loads(f.read_text())
    cheie = os.environ.get("OPENROUTER_API_KEY")
    if not cheie:
        print("judecător: lipsește OPENROUTER_API_KEY, rămân regulile", file=sys.stderr)
        return None
    req = urllib.request.Request(URL, data=raw.encode(), method="POST",
                                 headers={"Authorization": f"Bearer {cheie}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            j = json.loads(r.read())
    except Exception as e:  # AI-ul nu oprește niciodată un montaj
        print(f"judecător: apelul a picat ({type(e).__name__}: {e}), rămân regulile", file=sys.stderr)
        return None
    ans = j.get("answers")
    if ans:
        ans["_cost"] = (j.get("usage") or {}).get("cost")
        f.write_text(json.dumps(ans, ensure_ascii=False))
    return ans


def _potrivire_inceput(v: str, clip: dict, m: dict) -> float:
    """Preselecția candidaților pentru începutul variantei, din cifre (AI-ul alege apoi dintre ei)."""
    s = _medii(clip, m)
    if not s or any(x is None for x in s.values()):
        return m["score"]
    if v == "A":
        return s["rise"] + 0.5 * s["sound"] + 0.5 * s["motion"]
    if v == "B":
        return s["sound"] + s["motion"]
    return s["image"] - s["motion"] - 0.5 * s["rise"]


def _mmss(s: float) -> str:
    return f"{int(s // 60)}:{int(s % 60):02d}"


def judeca(clipuri: list[dict]) -> dict | None:
    """Modifică pe loc `clipuri[*]["moments"]` (scoate momentele slabe, adaugă notele AI) și întoarce
    {"hooks": {"A": (clip_id, index_moment), ...}, "plan": {... pentru jobs.plan}}; None = rămân regulile."""
    toate = [(c, m) for c in clipuri for m in (c.get("moments") or [])]
    toate.sort(key=lambda cm: -cm[1]["score"])
    toate = toate[:MAX_MOMENTE]
    if len(toate) < 2:
        return None
    ids = {f"m{i + 1:02d}": cm for i, cm in enumerate(toate)}
    state = {"task": TASK, "moments": {k: descrie(c, m) for k, (c, m) in ids.items()}}

    q = {}
    for k in ids:
        q["s_" + k] = {"type": "score", "instructions": f"How strong is moment {k} for this ad?",
                       "criteria": ["weak: dull or messy, would make the ad look amateur", "strong: a viewer would keep watching"]}
        q["i_" + k] = {"type": "score", "instructions": f"Where in the ad does moment {k} belong?",
                       "criteria": ["a calm breathing shot between peaks", "a peak shot that belongs on the drop"]}
    # începutul fiecărei variante: dintre momentele cu eticheta ei; dacă eticheta are sub 3 momente (pragurile etichetelor
    # sunt fixe, iar pe unele filmări aproape totul iese „energie”), dintre toate, preselectate după ce cere varianta.
    # Cel mult un candidat pe clip, ca AI-ul să compare clipuri diferite, nu bucăți aproape identice din același clip.
    surse = {}
    for v, emo in VARIANTE.items():
        cu_eticheta = [k for k, (c, m) in ids.items() if m["emotion"] == emo]
        pool = cu_eticheta if len(cu_eticheta) >= 3 else list(ids)
        surse[v] = "label" if pool is cu_eticheta else "numbers"
        pool = sorted(pool, key=lambda k: -_potrivire_inceput(v, *ids[k]))
        cand, clipuri_vazute = [], set()
        for k in pool:
            cid = ids[k][0].get("id") or ids[k][0]["file"]
            if cid not in clipuri_vazute:
                cand.append(k)
                clipuri_vazute.add(cid)
            if len(cand) == MAX_INCEPUTURI:
                break
        if len(cand) >= 2:
            q["hook_" + v] = {"type": "choice", "instructions": INCEPUT[v],
                              "criteria": {k: f"{k} is the best opening" for k in cand}}

    ans = _intreaba(state, q)
    if not ans:
        return None

    putere = {k: (ans.get("s_" + k) or {}).get("score") for k in ids}
    if any(p is None for p in putere.values()):
        print("judecător: răspuns incomplet, rămân regulile", file=sys.stderr)
        return None
    for k, (c, m) in ids.items():
        m["ai_putere"] = round(putere[k], 3)
        m["ai_intensitate"] = round((ans.get("i_" + k) or {}).get("score", 0.5), 3)
        m["scor_masurat"] = m["score"]
        m["score"] = round((1 - PONDERE_AI) * m["score"] + PONDERE_AI * putere[k], 3)

    # momentele slabe ies, cele mai slabe întâi, cât timp rămân destule; cel mai bun din fiecare etichetă rămâne
    # mereu (altfel o variantă n-ar mai avea cu ce începe)
    protejate = {max((k for k in ids if ids[k][1]["emotion"] == e), key=lambda k: putere[k], default=None) for e in EMO}
    slabe = sorted((k for k in ids if putere[k] < SLAB and k not in protejate), key=lambda k: putere[k])
    scoase = []
    for k in slabe:
        if len(ids) - len(scoase) <= MIN_RAMASE or len(scoase) + 1 > MAX_SCOASE * len(ids):
            break
        scoase.append(k)
    scoase_ob = {id(ids[k][1]) for k in scoase}
    for c in clipuri:
        c["moments"] = sorted((m for m in (c.get("moments") or []) if id(m) not in scoase_ob), key=lambda m: -m["score"])
    clipuri[:] = [c for c in clipuri if c["moments"]]

    # începuturile: doar cele sigure, și diferite între variante (la egalitate câștigă cea mai sigură)
    hooks, plan_v, luate = {}, {}, set()
    def avans(v):  # cât de clar e favoritul: p1 / p2
        p = sorted(((ans.get("hook_" + v) or {}).get("probabilities") or {}).values(), reverse=True)
        return (p[0] / max(p[1], 1e-6)) if len(p) >= 2 else 0.0
    for v in sorted(INCEPUT, key=lambda v: -avans(v)):
        a = ans.get("hook_" + v) or {}
        if not a:
            plan_v[v] = {"by": "rule", "why": "Fewer than 2 candidates, so the usual rule picked the opening."}
            continue
        prob = a.get("probabilities") or {}
        top = [k for k, _ in sorted(prob.items(), key=lambda kv: -kv[1]) if k in ids and k not in scoase and k not in luate]
        if not top:
            plan_v[v] = {"by": "rule", "why": "The AI's picks were already used, so the usual rule picked the opening."}
            continue
        if avans(v) >= FAVORIT and top[0] == a.get("choice"):
            k, cum = top[0], "clear favourite"
        elif len(top) >= 2 and prob[top[0]] + prob[top[1]] >= SCURTA_LISTA:
            k = max(top[:2], key=lambda k: _potrivire_inceput(v, *ids[k]))
            cum = "shortlist of 2, the numbers broke the tie"
        else:
            plan_v[v] = {"by": "rule", "why": "The AI had no clear favourite, so the usual rule picked the opening."}
            continue
        conf = prob.get(k) or 0
        c, m = ids[k]
        luate.add(k)
        hooks[v] = (c.get("id") or c["file"], c["moments"].index(m))
        s = _medii(c, m) or {}
        detalii = ", ".join(f"{n} {s[x]:.2f}" for n, x in (("sound", "sound"), ("crowd motion", "motion"),
                                                         ("sudden rise", "rise")) if s.get(x) is not None)
        nota = ("" if surse.get(v) == "label" else
                f" Fewer than 3 moments were labelled {EMO[VARIANTE[v]].split(' (')[0]}, so the AI chose from all of them"
                f" by the numbers.")
        plan_v[v] = {"by": "ai", "confidence": round(conf, 2), "lead": round(avans(v), 1),
                     "why": (f"Opens on the {ZONE.get(c.get('zone'), c.get('zone'))} at {_mmss(m['start_s'])}"
                             f" ({m['emotion'] and EMO.get(m['emotion'], m['emotion']).split(' (')[0]}"
                             f"{', ' + detalii if detalii else ''}). AI pick out of {len(prob)} candidates ({cum}).{nota}")}

    plan = {
        "model": MODEL, "cost_usd": ans.get("_cost"),
        "moments_seen": len(ids), "moments_dropped": len(scoase),
        "dropped": [state["moments"][k] for k in scoase],
        "variants": plan_v,
    }
    print(f"judecător: {len(ids)} momente notate, {len(scoase)} scoase, începuturi AI: {sorted(hooks)}", flush=True)
    return {"hooks": hooks, "plan": plan}


if __name__ == "__main__":
    sec = lambda n, base: {"sound": [base] * n, "motion": [base] * n, "rise": [0.1] * n, "image": [0.8] * n, "usable": [1] * n}
    demo = [
        {"id": "c1", "zone": "main_stage", "duration_s": 12, "quality": {"ok": True, "sec": sec(12, 0.85)},
         "moments": [{"start_s": 2.0, "end_s": 5.0, "score": 0.86, "emotion": "explozie"},
                     {"start_s": 7.0, "end_s": 10.0, "score": 0.7, "emotion": "energie"}]},
        {"id": "c2", "zone": "plaja", "duration_s": 15, "quality": {"ok": True, "sec": sec(15, 0.2)},
         "moments": [{"start_s": 1.0, "end_s": 5.0, "score": 0.35, "emotion": "atmosfera"}]},
        {"id": "c3", "zone": "distractie", "duration_s": 10, "quality": {"ok": True, "sec": sec(10, 0.6)},
         "moments": [{"start_s": 3.0, "end_s": 6.0, "score": 0.6, "emotion": "energie"}]},
    ]
    print(json.dumps(judeca(demo), indent=1, ensure_ascii=False))
