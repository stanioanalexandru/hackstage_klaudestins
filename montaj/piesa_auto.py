"""Ce piesă primește reclama când omul nu alege una (jobs.song_id gol).

1. Clipul de început cerut de om hotărăște: piesa care se aude în el.
2. Altfel, piesele care se aud în clipurile aprobate și din care poate ieși un început live. Dacă sunt mai multe,
   fiecare Generate ia piesa cu cele mai puține reclame până acum, deci artiștii se rotesc; la egalitate, clipul mai
   bun, cu refrenul prins în el.
3. Niciun artist în clipuri: o piesă generată pentru festival, tot prin rotație. Nu punem piesa unui artist peste
   clipuri în care nu cântă.
"""
import sunet

GENERATE = ("elevenlabs", "generat")                     # în `songs.artist`: piese fără artist real


def generata(p: dict) -> bool:
    return any(x in (p.get("artist") or "").lower() for x in GENERATE)


def alege(piese: list[dict], clipuri: list[dict], folosiri: dict, durata, hook_clip=None) -> tuple[dict, str]:
    """→ (piesa, de ce). `folosiri`: song_id → câte job-uri gata; `durata(piesa)`: secunde; clipurile au `durata`."""
    if not piese:
        raise RuntimeError("nu există piese în songs")
    dupa_id = {p["id"]: p for p in piese}
    cerut = next((c for c in clipuri if hook_clip and c["id"] == hook_clip), None)
    if cerut and cerut.get("song_id") in dupa_id:
        return dupa_id[cerut["song_id"]], f"se aude în clipul de început ales, {cerut.get('handle')}"
    cand = []
    for p in piese if not cerut else []:
        inceput = sunet.deschideri(clipuri, p, durata(p)).get("A")
        if inceput:
            cand.append((folosiri.get(p["id"], 0), -(inceput["m"]["score"] + (inceput["capat"] is not None)), p["title"] or "", p, inceput))
    if cand:
        *_, p, inceput = min(cand, key=lambda x: x[:3])
        return p, f"se aude în clipul lui {inceput['m']['clip'].get('handle')}"
    libere = [p for p in piese if "elevenlabs" in (p.get("artist") or "").lower()] or [p for p in piese if generata(p)]
    if not libere:
        raise RuntimeError("în clipurile aprobate nu se aude nicio piesă din bază și nu există piese generate")
    return min(libere, key=lambda p: (folosiri.get(p["id"], 0), p["title"] or "")), "niciun artist recunoscut în clipuri: piesă generată"
