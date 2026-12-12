"""D2 · montaj complet: 3 variante (A explozie, B energie, C atmosfera), tăiate pe beat.

    .venv/bin/python reclame.py [--piesa test-120] [--out media-local/reclame]
"""
import argparse
import shutil
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import beat
import decizie
import endcard
import miscare
import povesti
import scena
import selectie
import texte as texte_beat
import sunet
import tranzitii
from config import (CLIPURI, DURATA, DURATA_FINAL, HANDLE_IN_RECLAMA, MOMENTE_JSON, PIESE, PIESE_JSON, RECLAME, STIL, SUNET,
                    TEXT_VARIANTE, VARIANTE)
from media import la_cadre, probe, randeaza, thumbnail, verifica


def genereaza(clipuri: list[dict], piesa: dict, dir_piesa: Path, out: Path,
              cale_clip=lambda c: CLIPURI / c["file"], hook_clip=None,
              sponsor: Path | None = None, stil: dict | None = STIL,
              texte: dict | None = TEXT_VARIANTE, potrivire: bool = True, efecte: bool = True,
              scene: bool = True, hooks: dict | None = None, eticheta: str | None = None,
              pe_povesti: bool = True) -> list[dict]:
    """Face cele 3 variante. `clipuri` are forma din momente.json (+ opțional `id`).

    `potrivire`: momentele urmează energia piesei, iar mișcarea din ele cade pe beat. Dacă un clip are `song_id` /
    `song_offset_s` pe piesa aleasă, reclama începe cu sunetul lui live, apoi continuă piesa de studio (sunet.py).

    `scene`: alege doar momentele care se potrivesc cu piesa (scena.py).
    `efecte`: tranziții pe beat între clipuri (tranzitii.py).
    `hooks`: {varianta: cheie moment} ales de judecătorul AI; `eticheta`: textul mic de pe cadrul de final.
    `pe_povesti`: când clipurile au teme pe secundă (analiza/teme.py), fiecare variantă e o poveste (povesti.py),
    construită doar din clipurile rămase după regulile din scena.py.

    Întoarce [{variant, hook_emotion, clip_ids, file, thumb, secunde}].
    """
    cale_piesa = dir_piesa / piesa["file_name"]
    momente = selectie.pool(clipuri)
    if scene:                                        # fără alt artist pe piesa asta, fără mâncare și vorbit la cameră
        scena.eticheteaza(momente, cale_clip)
        cerut = [m for m in momente if hook_clip and m["cheie"][0] == hook_clip]      # începutul cerut de om rămâne
        toate = momente
        bune = scena.potrivite(momente, piesa.get("id"))
        momente = bune + [m for m in cerut if m not in bune]
        # pentru povești: un clip cu alt artist sau „altceva” în vreun moment stă deoparte cu totul
        scos = {m["cheie"][0] for m in toate if m not in momente}
    else:
        scos = set()
    # probe o singură dată
    info = {f: probe(f) for f in {cale_clip(m["clip"]) for m in momente}}
    clipuri = [c for c in clipuri if cale_clip(c) in info]
    for c in clipuri:
        c["durata"] = info[cale_clip(c)]["durata"]

    def timp(start: float, cu_live: bool, capat: float | None = None) -> dict:
        s, beats = beat.grila(cale_piesa, start, piesa.get("bpm"))
        if capat:                                    # piesa intră exact pe atacul basului de la refren
            capat = beat.atac_bas(cale_piesa, capat)
            s = beat.ancoreaza(s, beats, capat)
        if cu_live:
            durate = la_cadre(beat.taieturi_live(beats, capat - s if capat else SUNET["live"],
                                                  (stil or STIL)["ritm"], fix=capat is not None))
        else:
            durate = la_cadre(beat.taieturi_ritm(beats, stil["ritm"]) if stil else beat.taieturi(beats))
        return {"start": s, "beats": beats, "durate": durate,
                "niveluri": beat.niveluri(cale_piesa, s, durate) if potrivire else None}

    # clipuri filmate chiar pe piesa asta: reclama începe cu sunetul lor, apoi intră piesa de studio
    live = sunet.deschideri(clipuri, piesa, probe(cale_piesa)["durata"], hook_clip) if potrivire else {}
    if live:
        plan = {v: timp(x["start_piesa"], True, x["capat"]) for v, x in live.items()}
        for v, x in live.items():
            x["start_clip"] = max(0.0, plan[v]["start"] - x["m"]["clip"]["song_offset_s"])   # grila mută puțin startul pe beat
        stil = {**stil, "zoom": 0} if stil else None   # începutul live vorbește singur: textul pe beat intră abia pe drop
    else:
        comun = timp(float(piesa["chorus_s"]), False)
        plan = {v: comun for v in VARIANTE}

    # povești pe teme (povesti.py), doar din clipurile rămase după regulile din scena.py;
    # cu un clip filmat chiar pe piesă, începutul live rămâne cum îl face sunet.py (fără poveste)
    montaje, planuri = {}, {}
    din_poveste = [c for c in clipuri if (c.get("id") or c["file"]) not in scos]
    if pe_povesti and not live and povesti.se_poate(din_poveste):
        inceputuri, uz = [], {}
        for varianta in VARIANTE:
            montaje[varianta], planuri[varianta] = povesti.monteaza(din_poveste, varianta, plan[varianta]["durate"],
                                                                    evita=inceputuri, uz=uz)
            inceputuri.append(povesti._cheie(montaje[varianta][0]["clip"]))
        texte = povesti.TEXT if texte else texte
        for c in din_poveste:
            f = cale_clip(c)
            if f not in info:
                info[f] = probe(f)

    # începuturile se aleg pe rând, ca fiecare variantă să înceapă cu alt clip (dacă nu e cerut un hook anume)
    # clipurile alese de judecătorul AI ca început sunt ocolite de variantele pe care le decide regula
    alegeri, folosite, aparitii, dupa_hook = {}, [c for c, _ in (hooks or {}).values()], {}, set()
    for varianta, emotie in (() if montaje else VARIANTE.items()):
        niveluri, n = plan[varianta]["niveluri"], len(plan[varianta]["durate"])
        if live:
            alegeri[varianta] = selectie.potriveste(momente, live[varianta]["m"], niveluri, aparitii)
        else:
            alegeri[varianta] = selectie.alege(momente, n, emotie, hook_clip, evita=folosite,
                                               niveluri=niveluri, folosite=aparitii,
                                               hook_cheie=(hooks or {}).get(varianta))
        if niveluri:                                 # d1.3 alege restul cadrelor; fără cheie sau internet rămâne alegerea locală
            alegeri[varianta] = decizie.alege(momente, alegeri[varianta][0], niveluri, plan[varianta]["durate"], varianta,
                                              aparitii, dupa_hook, bool(live)) or alegeri[varianta]
        folosite.append(alegeri[varianta][0]["cheie"][0])
        for cheie in {m["cheie"] for m in alegeri[varianta]}:
            aparitii[cheie] = aparitii.get(cheie, 0) + 1

    def pe_beat(f, m: dict, start: float, d: float, bat: list[float], k: int) -> float:
        # prima folosire: oriunde în moment; momentele scurte și repetările: cel mult un sfert de secundă
        lo, hi = (m["start_s"], m["end_s"] - d) if not k else (start, start)
        if hi - lo < 0.5:
            lo, hi = start - 0.25, start + 0.25
        lo, hi = max(0.0, lo), min(hi, info[f]["durata"] - d)
        return miscare.pe_beat(f, start, d, [max(0.0, b) for b in bat], lo, hi)

    def una(varianta: str, emotie: str) -> dict:
        t0 = time.time()
        alese, x = alegeri.get(varianta) or [], live.get(varianta)
        start_piesa, beats, durate, niveluri = (plan[varianta][k] for k in ("start", "beats", "durate", "niveluri"))
        segmente, folosit, t = [], {}, 0.0
        for i, s in enumerate(montaje.get(varianta) or []):
            f = cale_clip(s["clip"])   # firul continuă exact de unde a rămas: fără mutare pe beat
            segmente.append({"file": f, "start": s["start"], "dur": s["dur"], "are_audio": info[f]["are_audio"],
                             "m": {"clip": s["clip"], "emotion": emotie, "tema": s["tema"]},
                             "nivel": niveluri[i] if niveluri else None})
        for i, (m, d) in enumerate(zip(alese, durate)):
            f = cale_clip(m["clip"])
            start = selectie.fereastra(m, d, info[f]["durata"])
            k = folosit.get(id(m), 0)                    # același moment din nou: următoarea bucată din clip
            if k:
                lung = m["end_s"] - m["start_s"]
                if m["clip"].get("quality") and lung >= d + 0.5:
                    # clip trecut prin poarta de calitate: în afara momentelor poate fi neclar sau zguduit,
                    # deci repetarea rămâne în interiorul momentului
                    start = m["start_s"] + (start - m["start_s"] + k * d) % (lung - d)
                else:
                    start = (start + k * d) % max(0.01, info[f]["durata"] - d)
            folosit[id(m)] = k + 1
            pe_piesa = m["clip"].get("song_id") == piesa.get("id") and m["clip"].get("song_offset_s") is not None
            sincron = start_piesa + t - m["clip"]["song_offset_s"] if pe_piesa else -1
            if x and i == 0:
                start = x["start_clip"]
            elif 0 <= sincron <= info[f]["durata"] - d:   # filmat pe aceeași piesă: buzele rămân pe versuri
                start = sincron
            elif potrivire:
                start = pe_beat(f, m, start, d, [b - t for b in beats if t - 0.02 <= b < t + d - 0.1], k)
            t += d
            segmente.append({"file": f, "start": start, "dur": d, "are_audio": info[f]["are_audio"] and not x, "m": m,
                             "nivel": niveluri[i] if niveluri else None})
        handles = [s["m"]["clip"].get("handle") for s in segmente] if HANDLE_IN_RECLAMA else []
        nume = f"reclama_{varianta}" + ("_sponsor" if sponsor else "")
        png = endcard.deseneaza(handles, out / f"_final_{varianta}.png", logo=sponsor,
                                **({"eticheta": eticheta} if eticheta else {})) if handles or sponsor or eticheta else None
        txt = None
        if texte and texte.get(varianta):            # textul pe beat (texte.py): cârlig, 3·2·1, drop, fraze
            total = sum(durate)
            t_fin = total - DURATA_FINAL if (png or HANDLE_IN_RECLAMA) else total
            drop = None if x else texte_beat.drop_din_sunet(cale_piesa, start_piesa, beats)
            txt = texte_beat.randeaza(texte_beat.plan(durate, beats, niveluri, varianta, t_fin, live=bool(x),
                                                      poveste=bool(montaje), drop=drop), out / f"_text_{varianta}", t_fin)
        coloana, de_la = cale_piesa, start_piesa
        if potrivire:
            beat_s = float(beats[1] - beats[0]) if len(beats) > 1 else 0.5
            coloana, de_la = sunet.pista(cale_piesa, start_piesa, durate, niveluri, beat_s, out / f"_sunet_{varianta}.wav",
                                         live=(segmente[0]["file"], segmente[0]["start"]) if x else None), 0.0
        video = randeaza(segmente, coloana, de_la,
                         out / f"{nume}.mp4", png, DURATA_FINAL, stil=stil, text_png=txt,
                         efecte=tranzitii.plan(durate, niveluri, beats, varianta, bool(x)) if efecte and stil else None)
        for temporar in (png, coloana if coloana != cale_piesa else None):
            if temporar:
                temporar.unlink(missing_ok=True)
        if txt:
            shutil.rmtree(txt.parent, ignore_errors=True)
        thumb = thumbnail(video, out / f"{nume}.jpg")
        return {
            "variant": varianta,
            "hook_emotion": alese[0]["emotion"] if alese else emotie,
            "plan": planuri.get(varianta),
            "live": {"clip": segmente[0]["m"]["clip"]["file"], "secunde": round(durate[0], 2),
                     "piesa_de_la": round(start_piesa + durate[0], 2)} if x else None,
            "clip_ids": list(dict.fromkeys(s["m"]["clip"].get("id") or s["m"]["clip"]["file"] for s in segmente)),
            "file": video, "thumb": thumb, "secunde": round(time.time() - t0, 1),
            "segmente": [(s["m"]["clip"]["file"], s["m"]["clip"]["zone"], s["m"].get("tema") or s["m"]["emotion"], round(s["dur"], 2),
                          round(s["start"], 2), None if s["nivel"] is None else round(s["nivel"], 2), s["m"].get("tip"))
                         for s in segmente],
        }

    # cele 3 variante se randează în paralel (procese ffmpeg separate)
    out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=len(VARIANTE)) as ex:
        rezultate = list(ex.map(lambda kv: una(*kv), VARIANTE.items()))
    return rezultate


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--piesa", default=None)
    ap.add_argument("--out", default=str(RECLAME))
    ap.add_argument("--sponsor", default=None, help="PNG cu logo-ul sponsorului (D8): face aceleași reclame cu logo la final")
    ap.add_argument("--fara-stil", action="store_true", help="montajul vechi: fără zoom, culoare, text și -14 LUFS")
    ap.add_argument("--fara-potrivire", action="store_true", help="ca înainte: clipurile nu țin cont de energia piesei")
    ap.add_argument("--fara-tranzitii", action="store_true", help="tăieturi simple, fără efecte între clipuri")
    ap.add_argument("--momente", default=str(MOMENTE_JSON), help="alt momente.json (ex. media-local/organizatori/momente.json)")
    a = ap.parse_args()

    f_momente = Path(a.momente)
    clipuri = json.loads(f_momente.read_text())
    piese = json.loads(PIESE_JSON.read_text())
    piesa = next((p for p in piese if p["id"] == a.piesa), piese[0])

    sponsor = Path(a.sponsor) if a.sponsor else None
    extra = {"stil": None, "texte": None} if a.fara_stil else {}
    for r in genereaza(clipuri, piesa, PIESE, Path(a.out), sponsor=sponsor, potrivire=not a.fara_potrivire, efecte=not a.fara_tranzitii,
                       cale_clip=lambda c: f_momente.parent / c["file"], **extra):
        v = verifica(r["file"], DURATA)
        print(f"\n{r['variant']} · începe cu {r['hook_emotion']} · {r['secunde']} s · ok={v['ok']} · {r['file']}")
        if r["live"]:
            print("    începe live:", r["live"])
        for s in r["segmente"]:
            print("   ", *s)


if __name__ == "__main__":
    main()
