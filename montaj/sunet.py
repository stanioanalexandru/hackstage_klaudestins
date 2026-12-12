"""Coloana sonoră a reclamei: sunetul live din telefon, apoi piesa originală din aceeași secundă.

Dacă un clip aprobat a fost recunoscut pe piesa aleasă (sincron.recunoaste), reclama începe cu el, cu tot cu
sunetul lui. Pe beat intră piesa de studio, exact de unde a ajuns cântarea, așa că melodia curge fără săritură.
La intrare și la drop-uri: bas întărit, o lovitură joasă și sunet înfundat cu un beat înainte.
"""
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, sosfiltfilt

from config import DURATA, SUNET, VARIANTE

SR = 48000


def citeste(f: Path, start: float, dur: float) -> np.ndarray:
    """[start, start + dur] din orice fișier, stereo; completat cu liniște dacă se termină mai devreme."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(0.0, start):.4f}", "-t", f"{dur:.4f}", "-i", str(f), "-vn",
                          "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    y = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    n = round(dur * SR)
    return np.pad(y[:n], ((0, max(0, n - len(y))), (0, 0)))


def rms(y: np.ndarray) -> float:
    return float(np.sqrt(np.mean(y ** 2)) + 1e-9)


def deschideri(clipuri: list[dict], piesa: dict, durata_piesa: float, cere: str | None = None) -> dict:
    """Varianta → {m, start_clip, start_piesa}: cu ce moment live începe fiecare. Gol dacă niciun clip nu e pe piesă.

    Dacă un clip prinde refrenul, sunetul live se termină fix acolo (`capat`: secunda din piesă), la toate variantele.
    Altfel preferă eticheta variantei și alt clip decât variantele dinainte.
    """
    live = SUNET["live"]
    cand = []
    for c in clipuri:
        if c.get("song_offset_s") is None or c.get("song_id") != piesa.get("id") or (cere and c.get("id") != cere):
            continue
        capat = float(piesa.get("chorus_s") or 0)
        refren = capat - live - c["song_offset_s"]
        ultimul = min(c["durata"] - live - 1.0, durata_piesa - DURATA - c["song_offset_s"])
        for k, m in enumerate(c.get("moments") or []):
            for start in {max(0.2, m["start_s"]), refren}:      # 0,2: grila mai mută puțin startul
                if 0.2 <= start <= ultimul:
                    cand.append({"m": {**m, "clip": c, "cheie": (c.get("id") or c["file"], k)}, "start_clip": start,
                                 "start_piesa": c["song_offset_s"] + start, "capat": capat if start == refren else None})
    out, folosite = {}, {}
    for v, emotie in VARIANTE.items():
        if not cand:
            break
        out[v] = max(cand, key=lambda x: x["m"]["score"] + 0.3 * (x["m"]["emotion"] == emotie) + 4.0 * (x["capat"] is not None)
                     - 1.0 * folosite.get(x["m"]["cheie"][0], 0))
        folosite[out[v]["m"]["cheie"][0]] = folosite.get(out[v]["m"]["cheie"][0], 0) + 1
    return out


def lovitura(dur: float = 0.7) -> np.ndarray:
    t = np.arange(round(dur * SR)) / SR
    jos = np.sin(2 * np.pi * (42 * t + 4.0 * (1 - np.exp(-14 * t)))) * np.exp(-5 * t)
    zgomot = sosfilt(butter(2, 5000, "high", fs=SR, output="sos"), np.random.default_rng(0).standard_normal(len(t)))
    return (0.5 * jos + 0.06 * zgomot * np.exp(-7 * t))[:, None]


def pista(piesa: Path, start: float, durate: list[float], niveluri: list[float], beat_s: float, iesire: Path,
          live: tuple[Path, float] | None = None, efecte: bool = True) -> Path:
    """Scrie un WAV cât reclama. `live`: (clipul, secunda din clip); ține cât primul segment."""
    total = sum(durate)
    y = citeste(piesa, start, total)
    granite = np.concatenate([[0.0], np.cumsum(durate)])
    # intrările: unde începe piesa de studio și unde urcă brusc (drop după o parte calmă)
    intrari = [float(granite[i]) for i in range(1, len(durate)) if niveluri[i] - niveluri[i - 1] > SUNET["urcare"]]
    if live and not any(abs(t - granite[1]) < 0.01 for t in intrari):
        intrari.insert(0, float(granite[1]))
    nivel = rms(y)

    if efecte:
        t = np.arange(len(y)) / SR
        bas = sosfiltfilt(butter(2, 110, "low", fs=SR, output="sos"), y, axis=0)
        infundat = sosfiltfilt(butter(2, 500, "low", fs=SR, output="sos"), y, axis=0)
        g_bas, g_inf = np.zeros(len(y)), np.zeros(len(y))
        for a in intrari:
            masura = 4 * beat_s                                                   # bas plin o măsură, apoi revine într-una
            g_bas = np.maximum(g_bas, np.where(t >= a, np.clip(2 - (t - a) / masura, 0, 1), 0))
            g_inf = np.maximum(g_inf, np.where(t < a, np.clip((t - a + beat_s) / beat_s, 0, 1), 0))
        y = y * (1 - g_inf[:, None]) + infundat * g_inf[:, None] + SUNET["bas"] * g_bas[:, None] * bas
        for a in intrari:
            i, h = round(a * SR), lovitura()
            n = min(len(h), len(y) - i)
            y[i:i + n] += h[:n] * nivel * SUNET["lovitura"]

    if live:
        fisier, secunda = live
        treci = 0.04                                                              # trecere scurtă, ca să nu se dubleze sunetul
        n, x = round(granite[1] * SR), round(treci * SR)
        v = citeste(fisier, secunda, granite[1])
        v = v * min(8.0, SUNET["volum_live"] * nivel / rms(v))
        rampa = np.sqrt(np.linspace(0, 1, x))[:, None]
        y[:n - x] = v[:n - x]
        y[n - x:n] = v[n - x:n] * rampa[::-1] + y[n - x:n] * rampa
    y = y / max(1.0, np.abs(y).max() / 0.98)
    sf.write(iesire, y, SR)
    return iesire
