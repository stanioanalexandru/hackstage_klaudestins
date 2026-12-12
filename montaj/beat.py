"""Grila de beat a piesei, de la refren: unde pornește piesa și unde tăiem."""
import numpy as np
import librosa

from config import DURATA


def grila(piesa, chorus_s: float, bpm: float | None = None, durata: float = DURATA):
    """Întoarce (start_piesa, beats), cu beats în secunde de la start_piesa, în [0, durata)."""
    offset = max(0.0, chorus_s - 2.0)
    y, sr = librosa.load(str(piesa), sr=22050, mono=True, offset=offset, duration=durata + 6)
    _, frames = librosa.beat.beat_track(y=y, sr=sr, start_bpm=bpm or 120.0, units="frames")
    beats = librosa.frames_to_time(frames, sr=sr)
    if len(beats) >= 8:
        # beat_track e regulat, dar decalat cu ~40 ms: facem o grilă regulată (tempo din regresie)
        # și o mutăm o singură dată pe atacurile reale (onset cu backtrack). Pe piesele de test: ~4 ms eroare.
        k = np.arange(len(beats))
        perioada, faza = np.polyfit(k, beats, 1)
        beats = faza + perioada * k
        onsets = librosa.onset.onset_detect(y=y, sr=sr, units="time", backtrack=True, hop_length=128)
        if len(onsets):
            d = onsets[np.abs(onsets[None, :] - beats[:, None]).argmin(axis=1)] - beats
            d = d[np.abs(d) < 0.1]
            if len(d) >= 4:
                beats = beats + float(np.median(d))
        if intre_batai(y, sr, beats):
            beats = beats - perioada / 2
    beats = beats + offset

    if len(beats) < 8:                         # detecția a eșuat: grilă fixă din bpm
        perioada = 60.0 / (bpm or 120.0)
        start = chorus_s
        return start, np.arange(0, durata, perioada)

    dupa = beats[beats >= chorus_s - 0.15]
    start = float(dupa[0]) if len(dupa) else chorus_s
    rel = beats - start
    rel = rel[(rel >= -1e-3) & (rel < durata)]
    perioada = float(np.median(np.diff(rel))) if len(rel) > 1 else 60.0 / (bpm or 120.0)
    # completăm grila până la final dacă detecția se oprește mai devreme
    if len(rel) and rel[-1] < durata - perioada:
        rel = np.concatenate([rel, np.arange(rel[-1] + perioada, durata, perioada)])
    rel[0] = 0.0
    return start, rel


def intre_batai(y, sr, beats) -> bool:
    """La piesele cu bas sau cinele între bătăi, detecția poate cădea la jumătate. Acordurile se schimbă
    însă pe bătaie: dacă armonia se mișcă clar mai mult la jumătăți, grila e decalată."""
    c = librosa.feature.chroma_stft(y=librosa.effects.harmonic(y), sr=sr, hop_length=512)
    t = librosa.times_like(c, sr=sr)
    p = float(np.median(np.diff(beats)))

    def schimbare(la):
        out = []
        for b in la:
            a, z = c[:, (t > b - p) & (t < b)], c[:, (t > b) & (t < b + p)]
            if a.shape[1] and z.shape[1]:
                out.append(np.linalg.norm(z.mean(axis=1) - a.mean(axis=1)))
        return float(np.mean(sorted(out)[-max(1, len(out) // 4):])) if out else 0.0   # schimbările mari: acordurile
    return schimbare(beats + p / 2) > 1.15 * schimbare(beats)


def taieturi(beats, durata: float = DURATA, tinta: float = 2.0, hook: float = 1.0, minim: float = 0.6):
    """Alege granițele de tăiere pe beat: primul plan (hook) scurt, apoi ~`tinta` secunde.

    Întoarce duratele segmentelor (suma = durata).
    """
    beats = np.asarray(beats)
    perioada = float(np.median(np.diff(beats))) if len(beats) > 1 else 0.5
    pas = max(1, round(tinta / perioada))
    pas_hook = max(1, round(hook / perioada))
    # tăieturile pe măsuri întregi sună mai bine: rotunjim pasul la 2 sau 4 beat-uri
    pas = 4 if pas >= 3 else 2 if pas == 2 else pas
    pas_hook = 2 if pas_hook >= 2 else 1

    granite = [0.0]
    i = pas_hook
    while i < len(beats):
        granite.append(float(beats[i]))
        i += pas
    granite.append(durata)
    # ultimul segment prea scurt se lipește de cel dinainte
    if len(granite) > 2 and granite[-1] - granite[-2] < minim:
        granite.pop(-2)
    return [b - a for a, b in zip(granite, granite[1:])]


def taieturi_ritm(beats, ritm: list[int], durata: float = DURATA, minim: float = 0.35):
    """Tăieturi după un model de beat-uri (ex. [1,1,1,1,2,2,...]); după model, câte o măsură."""
    beats = np.asarray(beats)
    granite, i, k = [0.0], 0, 0
    while True:
        i += ritm[k] if k < len(ritm) else 4
        k += 1
        if i >= len(beats):
            break
        granite.append(float(beats[i]))
    granite.append(durata)
    while len(granite) > 2 and granite[-1] - granite[-2] < max(minim, 0.6):
        granite.pop(-2)
    return [b - a for a, b in zip(granite, granite[1:])]


def niveluri(piesa, start: float, durate: list[float]) -> list[float]:
    """Cât de puternică e piesa în fiecare segment, 0 (calm) – 1 (drop): volum + forța atacurilor.

    Pragurile sunt fixe, ca o piesă calmă să iasă calmă peste tot; diferențele din interiorul
    celor 15 s sunt mărite, ca părțile liniștite să se distingă de cele puternice.
    """
    inainte = min(0.5, start)                  # puțin context, ca lovitura de la început să se vadă ca atac
    y, sr = librosa.load(str(piesa), sr=22050, mono=True, offset=start - inainte, duration=inainte + sum(durate))
    if not len(y):
        return [0.5] * len(durate)
    atac = librosa.onset.onset_strength(y=y, sr=sr)
    t = librosa.times_like(atac, sr=sr)
    brut, a = [], inainte
    for d in durate:
        b = a + max(d, 1.0)                    # cel puțin ~2 beat-uri, altfel toba mare și cea mică par niveluri diferite
        bucata, at = y[int(a * sr):int(b * sr)], atac[(t >= a) & (t < b)]
        db = 20 * np.log10(np.sqrt(np.mean(bucata ** 2)) + 1e-9) if len(bucata) else -90.0
        forta = float(at.mean()) if len(at) else 0.0
        brut.append(0.5 * np.clip((db + 30) / 18, 0, 1) + 0.5 * np.clip((forta - 0.6) / 1.2, 0, 1))
        a += d
    brut = np.array(brut)
    medie = np.average(brut, weights=durate)
    return [float(x) for x in np.clip(medie + 1.5 * (brut - medie), 0, 1)]


def taieturi_live(beats, live: float, ritm: list[int], durata: float = DURATA, fix: bool = False):
    """Ca `taieturi_ritm`, dar primul segment ține ~`live` secunde: măsuri întregi sau, cu `fix`, până la cel mai apropiat beat."""
    beats = np.asarray(beats)
    masuri = list(range(1, len(beats)) if fix else range(4, len(beats), 4))
    k = min(masuri, key=lambda i: abs(beats[i] - live)) if masuri else 1
    return taieturi_ritm(beats, [k] + list(ritm), durata)


def atac_bas(piesa, la: float, raza: float = 0.3) -> float:
    """Secunda exactă în care intră basul lângă `la` (refrenul trecut de mână e aproximativ).

    Fără o intrare clară (cel puțin de 3 ori mai tare decât înainte), întoarce `la`.
    """
    inceput = max(0.0, la - raza - 0.3)
    y, sr = librosa.load(str(piesa), sr=22050, mono=True, offset=inceput, duration=2 * raza + 0.8)
    if len(y) < sr // 2:
        return la
    pas = round(0.005 * sr)
    jos = librosa.stft(y, n_fft=1024, hop_length=pas, win_length=512)[:8]           # sub ~150 Hz
    e = np.sqrt((np.abs(jos) ** 2).sum(axis=0))
    t = inceput + np.arange(len(e)) * pas / sr
    cand = [i for i in range(40, len(e) - 10) if abs(t[i] - la) <= raza]
    if not cand:
        return la
    salt = lambda i: e[i:i + 10].mean() - e[i - 40:i].mean()                         # 50 ms după față de 200 ms înainte
    i = max(cand, key=salt)
    if e[i:i + 10].mean() < 3 * e[i - 40:i].mean():
        return la
    inainte, varf = e[i - 40:i].mean(), e[i:i + 10].max()
    while i > 1 and e[i - 1] > inainte + 0.15 * (varf - inainte):                    # înapoi până la începutul atacului
        i -= 1
    return float(t[i])


def ancoreaza(start: float, beats, la: float) -> float:
    """Mută puțin startul grilei, ca un beat să cadă exact la secunda `la` din piesă."""
    beats = np.asarray(beats)
    return start + (la - start - float(beats[np.abs(start + beats - la).argmin()]))
