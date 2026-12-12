"""Testul potrivirii clipurilor cu piesa, pe date generate cu adevăr cunoscut: .venv/bin/python selftest.py"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

import beat
import miscare
import piesa_auto
import scena
import selectie
import sunet
from config import FPS

SR = 22050


def piesa(f: Path, secunde: int = 20, schimbare: float = 8.0):
    """Ton slab până la `schimbare`, apoi tobă tare la fiecare 0,5 s."""
    t = np.arange(secunde * SR) / SR
    y = 0.03 * np.sin(2 * np.pi * 220 * t)
    rng = np.random.default_rng(1)
    for b in np.arange(schimbare, secunde, 0.5):
        i = int(b * SR)
        n = min(len(t) - i, SR // 4)
        y[i:i + n] += (0.8 * np.sin(2 * np.pi * 60 * t[:n]) + 0.4 * rng.standard_normal(n)) * np.exp(-12 * t[:n])
    sf.write(f, np.clip(y, -1, 1), SR)


def clip(f: Path, varf: float | None, secunde: int = 6):
    """Un bloc alb care se mișcă încet; la `varf` face un salt rapid (8 cadre)."""
    cadre = np.zeros((secunde * FPS, 320, 180), np.uint8)
    x = 0.0
    for i in range(len(cadre)):
        x += 22 if varf is not None and abs(i - varf * FPS) <= 4 else 1
        cadre[i, 80:240, [int(x + k) % 180 for k in range(60)]] = 255
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", "180x320", "-r", str(FPS),
                    "-i", "-", "-pix_fmt", "yuv420p", str(f)], input=cadre.tobytes(), check=True)


def main():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        piesa(d / "p.wav")
        niv = beat.niveluri(d / "p.wav", 0.0, [2.0] * 8)
        assert max(niv[:4]) + 0.3 < min(niv[4:]), niv

        assert abs(beat.atac_bas(d / "p.wav", 8.2) - 8.0) <= 0.02, beat.atac_bas(d / "p.wav", 8.2)     # refren trecut aproximativ
        assert beat.atac_bas(d / "p.wav", 4.0) == 4.0                                                  # aici nu intră nimic
        assert abs(beat.ancoreaza(3.1, [0, .5, 1.0], 4.0) - 3.0) < 1e-9

        emotii = ["explozie", "energie", "atmosfera"]
        clipuri = [{"file": f"{i}.mp4", "zone": f"z{i % 5}",
                    "moments": [{"start_s": 0, "end_s": 4, "score": 0.9 - 0.04 * i, "emotion": emotii[i // 5]}]}
                   for i in range(15)]
        momente = selectie.pool(clipuri)
        plan = selectie.alege(momente, 8, "explozie", niveluri=niv)
        intens = selectie.intensitati(momente)
        v = [intens[m["cheie"]] for m in plan]
        assert plan[0]["emotion"] == "explozie"                       # începutul rămâne al variantei
        assert max(v[1:4]) < min(v[4:]), v
        assert len({m["cheie"] for m in plan}) == 8

        o_zona = selectie.pool([{**c, "zone": "plaja"} for c in clipuri])
        assert len({m["cheie"] for m in selectie.alege(o_zona, 14, "energie", niveluri=[.5] * 14)}) == 14
        unul = selectie.alege(momente[:1], 5, "energie", niveluri=[.5] * 5)
        assert len(unul) == 5

        # pe piesa unui artist nu apare alt artist; „altceva” nu intră; puține clipuri: se renunță întâi la „altceva”
        mm = lambda i, t, s=None: {"cheie": (i, 0), "tip": t, "clip": {"id": i, "song_id": s}}
        m6 = [mm("ozuna", "artist", "te"), mm("inna", "artist"), mm("alta", "multime", "x"), mm("gratar", "altceva"),
              mm("m1", "multime"), mm("m2", "peisaj"), mm("m3", None)]
        chei = lambda l: [m["cheie"][0] for m in l]
        assert chei(scena.potrivite(m6, "te")) == ["ozuna", "m1", "m2", "m3"]
        assert chei(scena.potrivite(m6[:5], "te")) == ["ozuna", "gratar", "m1"]

        # piesa automată: cea din clipuri; mai mulți artiști se rotesc; niciun artist → piesă generată
        fan = lambda i, s, off=20.0: {"id": i, "handle": f"@{i}", "song_id": s, "song_offset_s": off if s else None, "durata": 30.0,
                                      "moments": [{"start_s": 5, "end_s": 8, "score": 0.5, "emotion": "energie"}]}
        bib = [{"id": "te", "title": "Te", "artist": "Ozuna", "chorus_s": 33.0}, {"id": "hot", "title": "Hot", "artist": "Inna", "chorus_s": 33.0},
               {"id": "el", "title": "Drop", "artist": "PULSE (generată cu AI, ElevenLabs)", "chorus_s": 8.0}]
        care = lambda cl, uz={}, hook=None: piesa_auto.alege(bib, cl, uz, lambda p: 200.0, hook)[0]["id"]
        doi = [fan("a", "te"), fan("b", "hot"), fan("c", None)]
        assert care([fan("a", "te"), fan("c", None)]) == "te"
        assert care(doi, {"hot": 1}) == "te" and care(doi, {"te": 2, "hot": 1}) == "hot"
        assert care(doi, {"te": 5}, "a") == "te" and care([fan("c", None)]) == "el"

        clip(d / "salt.mp4", 3.0)
        start = miscare.pe_beat(d / "salt.mp4", 1.0, 1.0, [0.5], 1.0, 4.0)
        assert abs(start + 0.5 - 3.0) <= 3 / FPS, start               # saltul de la 3,0 s cade pe beat
        clip(d / "uniform.mp4", None)
        assert miscare.pe_beat(d / "uniform.mp4", 1.0, 1.0, [0.5], 1.0, 4.0) == 1.0

        # sunetul live se termină fix pe refren, chiar dacă analiza nu a marcat un moment acolo
        fan = {"id": "f", "file": "f.mp4", "song_id": "s", "song_offset_s": 30.0, "durata": 35.0,
               "moments": [{"start_s": 18, "end_s": 21, "score": 0.9, "emotion": "energie"}]}
        for refren, asteptat in ((36.2, 36.2), (90.0, None)):            # al doilea nu e în clip
            desc = sunet.deschideri([fan], {"id": "s", "chorus_s": refren}, 200.0)
            assert len(desc) == 3 and all(x["capat"] == asteptat for x in desc.values()), desc
        assert not sunet.deschideri([fan], {"id": "alta", "chorus_s": 36.2}, 200.0)
        for bpm in (96, 126):
            b = np.arange(0, 15, 60 / bpm)
            assert abs(beat.taieturi_live(b, 4.5, [1, 1, 2], fix=True)[0] - 4.5) <= 30 / bpm + 1e-6

        # live → piesa originală: sunetul clipului la început, apoi piesa exact de unde a ajuns cântarea
        sf.write(d / "telefon.wav", 0.3 * np.sin(2 * np.pi * 700 * np.arange(6 * SR) / SR), SR)
        w = sunet.pista(d / "p.wav", 8.0, [2.0, 2.0], [0.9, 0.9], 0.5, d / "w.wav", live=(d / "telefon.wav", 1.0))
        y, a, b = sunet.citeste(w, 0, 4)[:, 0], int(0.1 * sunet.SR), int(1.9 * sunet.SR)
        corel = lambda u, v: float(np.dot(u, v) / np.linalg.norm(u) / np.linalg.norm(v))
        assert corel(y[a:b], sunet.citeste(d / "telefon.wav", 1.0, 2)[a:b, 0]) > 0.95
        assert corel(y[2 * sunet.SR + a:], sunet.citeste(d / "p.wav", 10.0, 2)[a:, 0]) > 0.8
    print(f"ok · niveluri {[round(x, 2) for x in niv]} · intensități {[round(x, 2) for x in v]} · salt la {start + 0.5:.2f} s")


if __name__ == "__main__":
    main()
