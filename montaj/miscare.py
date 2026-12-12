"""Mută puțin tăietura din clip, ca mișcarea cea mai puternică să cadă pe beat."""
import subprocess
from functools import lru_cache

import numpy as np

from config import FPS

W_MIC, H_MIC = 72, 128       # destul pentru mișcarea mulțimii, rapid de citit
CONTRAST_MIN = 0.5           # sub atât (față de mișcarea medie), clipul n-are accente clare: nu mutăm nimic


@lru_cache(maxsize=256)
def accente(f, a: float, b: float) -> np.ndarray:
    """Cât de tare se schimbă imaginea la fiecare cadru din [a, b], raportat la media bucății."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{a:.3f}", "-t", f"{b - a:.3f}", "-i", str(f), "-an",
         "-vf", f"fps={FPS},scale={W_MIC}:{H_MIC},format=gray", "-f", "rawvideo", "-"],
        check=True, capture_output=True).stdout
    cadre = np.frombuffer(raw, np.uint8).reshape(-1, H_MIC, W_MIC).astype(np.float32)
    if len(cadre) < 3:
        return np.zeros(len(cadre))
    d = np.concatenate([[0.0], np.abs(np.diff(cadre, axis=0)).mean(axis=(1, 2))])
    p = np.pad(d, 1, mode="edge")
    d = np.median([p[:-2], p[1:-1], p[2:]], axis=0)                 # scoate săriturile de un cadru (tăieturi, blitz)
    d = np.convolve(np.pad(d, 2, mode="edge"), [.1, .2, .4, .2, .1], mode="valid")
    return d / (d.mean() + 1e-6) - 1 if d.mean() > 0.3 else np.zeros(len(d))


def pe_beat(f, baza: float, dur: float, beats: list[float], lo: float, hi: float) -> float:
    """Începutul tăieturii din [lo, hi] pentru care accentele cad pe `beats` (secunde de la începutul ei).

    Dacă mișcarea e uniformă, întoarce `baza`.
    """
    if hi - lo < 1 / FPS or not beats:
        return baza
    acc = accente(f, round(lo, 3), round(hi + dur, 3))
    pozitii = [round(b * FPS) for b in beats]
    n = min(round((hi - lo) * FPS), len(acc) - 1 - max(pozitii))
    if n < 1:
        return baza
    scor = [max(acc[s + p] for p in pozitii) + 0.5 * np.mean([acc[s + p] for p in pozitii]) for s in range(n + 1)]
    s = int(np.argmax(scor))
    if max(acc[s + p] for p in pozitii) < CONTRAST_MIN:
        return baza
    return lo + s / FPS
