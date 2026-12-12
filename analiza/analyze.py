"""PULSE · analiza clipurilor: proxy H.264 9:16 + energia mulțimii pe secundă.

Totul local (ffmpeg, OpenCV, numpy). Fără fețe, fără unelte AI (Art. 9.5).
Rulare: python analiza/analyze.py <video>   -> face proxy-ul, apoi JSON {duration_s, e_score, moments}
"""
import json, math, os, shutil, subprocess, sys
import cv2
import numpy as np

# Ponderi (PLAN.md, „Algoritmul”). Se reglează pe clipurile de test.
W_MOTION, W_SOUND, W_RISE, W_QUALITY = 0.35, 0.30, 0.20, 0.15
# Praguri FIXE de normalizare, aceleași pentru toate clipurile, ca scorurile să se compare între ele.
MOTION_LO, MOTION_HI = 1.5, 18.0    # diferență medie absolută între cadre (nivel de gri 0-255), după scăderea mișcării camerei
DB_LO, DB_HI = -45.0, -12.0         # volum RMS în dBFS (mono 16 kHz)
RISE_HI = 0.35                      # creșterea medie (mișcare+sunet) față de ultimele 3 s care dă 1.0
RISE_WINDOW = 3                     # secunde de istoric pentru „creștere bruscă”
SHARP_LO, SHARP_HI = 20.0, 600.0    # varianța Laplacian pe cadrul mic, scară logaritmică
DARK, BRIGHT = (15, 60), (190, 245)  # luminozitate medie: 0 la capete, 1 între 60 și 190
# Etichete
EXPLOSION_RISE = 0.20   # mișcarea ȘI sunetul urcă amândouă cu cel puțin atât față de ultimele 3 s
ENERGY_MIN = 0.40       # media (mișcare+sunet)/2 în fereastră peste care e „energie”, altfel „atmosfera”

FPS = 10                        # cadre analizate pe secundă
SMALL_W, SMALL_H = 144, 256     # rezoluția de analiză (proxy-ul e 720x1280)
MAX_S = 45
MOMENT_LENS = (3, 4, 5)
MAX_MOMENTS = 5

# Poarta de calitate (ads maker, idee luată din `shots.py`/`qa.py` din marketing-agency): o secundă e „folosibilă”
# doar dacă nu e întunecată, arsă, neclară sau zguduită. În reclame intră doar momente făcute din secunde folosibile;
# un clip fără niciun moment folosibil e respins, cu motivul scris în `clips.quality`.
# Praguri pe cadrul de analiză (144x256, gri), reglate pe 8 filmări reale de stoc + variante stricate din ele
# (neclar, ars, negru, zguduit; panoramic lin și noapte trebuie să treacă) și pe 17 TikTok-uri Nibiru (doar local).
GATE_DARK = 15.0         # secundă neagră: 90% din pixeli sub atât (0-255). O filmare de noapte în care se vede ceva are
                         # p90 ~ 20-50 și trece; telefonul în buzunar sau o scenă fără lumină are sub 12
GATE_BRIGHT = 230.0      # secundă arsă: luminozitatea medie peste atât
GATE_BLUR = 15.0         # varianța Laplacian sub care secunda e neclară (verificat doar pe secundele care nu sunt întunecate)
GATE_SHAKE = 12.0        # smucitura camerei: px pe cadru (10 cadre/s, 144 px lățime) peste mișcarea ei netezită.
                         # Măsurat: filmare stabilă sau panoramic <= 1,7; drop cu mulțimea care sare și telefonul
                         # zgâlțâit 6-10 (rămâne: e momentul pe care îl vrem); haos în care nu se mai vede nimic 15-28
GATE_FROZEN = 0.3        # mișcare sub atât în aproape toate secundele: imagine statică (poză, ecran)
GATE_SILENT_DB = -55.0   # sub atât în aproape tot clipul: fără sunet (doar avertisment: reclama are piesa ei)
GATE_MIN_S = 3           # clip mai scurt: respins


def tool(name):
    p = shutil.which(name) or os.path.expanduser(f"~/.local/bin/{name}")
    if os.path.exists(p):
        return p
    if name == "ffmpeg":
        import imageio_ffmpeg  # rezervă opțională (pip install imageio-ffmpeg) dacă ffmpeg nu e instalat
        return imageio_ffmpeg.get_ffmpeg_exe()
    raise FileNotFoundError(name)


def ffmpeg(*args, **kw):
    return subprocess.run([tool("ffmpeg"), "-hide_banner", "-nostdin", *args], capture_output=True, check=True, **kw)


def has_audio(src):
    r = subprocess.run([tool("ffmpeg"), "-hide_banner", "-nostdin", "-i", src], capture_output=True, text=True)
    return "Audio:" in r.stderr


def make_proxy(src, dst_mp4):
    """H.264 + AAC, 720x1280 (scale-to-cover + crop central), max 45 s, 30 fps. ffmpeg rotește automat (iPhone)."""
    silent = [] if has_audio(src) else ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"]
    amap = ["-map", "1:a:0", "-shortest"] if silent else ["-map", "0:a:0"]
    ffmpeg("-y", "-i", src, *silent, "-map", "0:v:0", *amap, "-t", str(MAX_S),
           "-vf", "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30,setsar=1",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "5M", "-bufsize", "10M", "-pix_fmt", "yuv420p",  # plafon ~28 MB/45 s: upload și feed mai rapide
           "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2", "-movflags", "+faststart", dst_mp4)
    return dst_mp4


def thumbnail(video, dst_jpg, at_s=0.0):
    ffmpeg("-y", "-ss", f"{at_s:.2f}", "-i", video, "-frames:v", "1", "-q:v", "3", dst_jpg)
    return dst_jpg


def norm(x, lo, hi):
    return np.clip((np.asarray(x, float) - lo) / (hi - lo), 0.0, 1.0)


def read_frames(path):
    raw = ffmpeg("-i", path, "-vf", f"fps={FPS},scale={SMALL_W}:{SMALL_H},format=gray", "-f", "rawvideo", "-").stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, SMALL_H, SMALL_W)


def read_audio(path):
    raw = ffmpeg("-i", path, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-").stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0


HANN = cv2.createHanningWindow((SMALL_W, SMALL_H), cv2.CV_32F)


def frame_motion(prev, cur, with_shift=False):
    """Diferența medie după ce scădem translația camerei (phase correlation).
    shortcut: compensează doar translația, nu zoom/rotație; trecem la ECC/homografie dacă clipurile cu zoom ies prea „energice”.
    `with_shift`: întoarce și cât s-a mișcat camera (px), pentru poarta de calitate."""
    a, b = prev.astype(np.float32), cur.astype(np.float32)
    (dx, dy), _ = cv2.phaseCorrelate(a, b, HANN)
    aligned = cv2.warpAffine(a, np.float32([[1, 0, dx], [0, 1, dy]]), (SMALL_W, SMALL_H))
    m = int(math.ceil(max(abs(dx), abs(dy)))) + 2  # marginea fără pixeli valizi după deplasare
    d = 0.0 if 2 * m >= min(SMALL_W, SMALL_H) else float(np.mean(np.abs(aligned[m:-m, m:-m] - b[m:-m, m:-m])))
    return (d, dx, dy) if with_shift else d


def per_second_signals(path):
    frames = read_frames(path)
    audio = read_audio(path)
    n = max(1, int(round(len(frames) / FPS)))
    motion = np.zeros(n); sharp = np.zeros(n); light = np.zeros(n); sound = np.zeros(n); shake = np.zeros(n)
    lit = np.zeros(n)
    pairs = [(0.0, 0.0, 0.0)] + [frame_motion(frames[i - 1], frames[i], with_shift=True) for i in range(1, len(frames))]
    diffs = [p[0] for p in pairs]
    # smucitura = deplasarea camerei minus deplasarea ei netezită pe ~0,5 s (ca la stabilizare)
    dxy = np.array([[p[1], p[2]] for p in pairs], float)
    k = np.ones(5) / 5
    smooth = np.stack([np.convolve(np.pad(dxy[:, j], 2, mode="edge"), k, mode="valid") for j in (0, 1)], axis=1)
    shifts = list(np.hypot(*(dxy - smooth).T))
    for s in range(n):
        fs = slice(s * FPS, (s + 1) * FPS)
        d = diffs[fs][1:] if s == 0 else diffs[fs]  # primul cadru nu are pereche
        motion[s] = np.mean(d) if len(d) else 0.0
        sh_ = shifts[fs][1:] if s == 0 else shifts[fs]
        shake[s] = np.median(sh_) if len(sh_) else 0.0  # mediana: o tăietură (un salt) nu face secunda „zguduită”
        sec = frames[fs]
        sharp[s] = np.mean([cv2.Laplacian(f, cv2.CV_64F).var() for f in sec]) if len(sec) else 0.0
        light[s] = sec.mean() if len(sec) else 0.0
        lit[s] = np.percentile(sec, 90) if len(sec) else 0.0
        a = audio[s * 16000:(s + 1) * 16000]
        sound[s] = 20 * np.log10(np.sqrt(np.mean(a ** 2)) + 1e-9) if len(a) else -120.0
    m = norm(motion, MOTION_LO, MOTION_HI)
    snd = norm(sound, DB_LO, DB_HI)
    sh = norm(np.log(sharp + 1e-9), math.log(SHARP_LO), math.log(SHARP_HI))
    lt = np.minimum(norm(light, *DARK), 1 - norm(light, *BRIGHT))
    q = 0.5 * sh + 0.5 * lt
    # creștere față de media ultimelor RISE_WINDOW secunde (0 la început, fără istoric)
    rise_m, rise_s = np.zeros(n), np.zeros(n)
    for i in range(1, n):
        h = slice(max(0, i - RISE_WINDOW), i)
        rise_m[i], rise_s[i] = m[i] - m[h].mean(), snd[i] - snd[h].mean()
    rise = norm((rise_m + rise_s) / 2, 0.0, RISE_HI)
    score = W_MOTION * m + W_SOUND * snd + W_RISE * rise + W_QUALITY * q
    return dict(motion=m, sound=snd, rise=rise, both_rise=np.minimum(rise_m, rise_s), quality=q, score=score,
                duration=len(frames) / FPS,
                raw=dict(light=light, lit=lit, sharp=sharp, shake=shake, db=sound, motion=motion))


def label(sig, a, b):
    if sig["both_rise"][a:b].max() >= EXPLOSION_RISE:
        return "explozie"
    if ((sig["motion"][a:b] + sig["sound"][a:b]) / 2).mean() >= ENERGY_MIN:
        return "energie"
    return "atmosfera"


def gate(sig):
    """Poarta de calitate. Întoarce (usable, quality): `usable[s]` spune dacă secunda s poate intra într-o reclamă;
    `quality` merge în `clips.quality`: {ok, reasons, warnings, usable_s, of_s, sec}. Codurile sunt fixe, textul îl pune UI-ul:
    too_short, dark, overexposed, blurry, shaky, frozen (respingere), no_moment (nicio fereastră de 3 s bună), no_sound (doar avertisment)."""
    r, n = sig["raw"], len(sig["score"])
    dark = r["lit"] < GATE_DARK
    bad = {
        "dark": dark,
        "overexposed": r["light"] > GATE_BRIGHT,
        "blurry": (r["sharp"] < GATE_BLUR) & ~dark,
        "shaky": r["shake"] > GATE_SHAKE,
    }
    usable = ~np.any(np.stack(list(bad.values())), axis=0)
    counts = {k: int(v.sum()) for k, v in bad.items() if v.any()}
    reasons, warnings = [], []
    if sig["duration"] < GATE_MIN_S:
        reasons.append({"code": "too_short", "s": round(sig["duration"], 1)})
    best_run = run = 0
    for u in usable:
        run = run + 1 if u else 0
        best_run = max(best_run, run)
    if best_run < GATE_MIN_S:
        # motivul principal: ce a stricat cele mai multe secunde
        for k, c in sorted(counts.items(), key=lambda kv: -kv[1]):
            reasons.append({"code": k, "s": c, "of": n})
        if not counts:
            reasons.append({"code": "no_moment"})
    else:  # trece, dar spunem ce a tăiat din clip (peste 30% din secunde)
        warnings += [{"code": k, "s": c, "of": n} for k, c in counts.items() if c / n >= 0.3]
    # imagine statică (poză, ecran): doar dacă nu e deja explicată de negru/neclar, unde nici mișcarea nu se vede
    if not reasons and n > 1 and (r["motion"][1:] < GATE_FROZEN).mean() >= 0.9:
        reasons.append({"code": "frozen", "s": n, "of": n})
    if (r["db"] < GATE_SILENT_DB).mean() >= 0.9:
        warnings.append({"code": "no_sound"})
    # semnalele pe secundă (doar numere 0-1, nicio imagine): judecătorul AI din montaj le citește
    r2 = lambda a: [round(float(x), 2) for x in a]
    sec = {"motion": r2(sig["motion"]), "sound": r2(sig["sound"]), "rise": r2(sig["rise"]),
           "image": r2(sig["quality"]), "usable": [int(u) for u in usable]}
    return usable, {"ok": not reasons, "reasons": reasons, "warnings": warnings,
                    "usable_s": int(usable.sum()), "of_s": n, "sec": sec}


def analyze(path):
    sig = per_second_signals(path)
    sc, n, dur = sig["score"], len(sig["score"]), sig["duration"]
    usable, quality = gate(sig)
    all_cands = sorted(((sc[a:a + L].mean(), a, a + L) for L in MOMENT_LENS for a in range(n - L + 1)), reverse=True)
    # clip bun: momentele doar din secunde folosibile; clip respins: momentele de dinainte (pentru feed și revizie),
    # montajul oricum nu-l folosește.
    cands = [c for c in all_cands if usable[c[1]:c[2]].all()] if quality["ok"] else all_cands
    if not cands:  # clip mai scurt de 3 s: tot clipul e momentul
        cands = [(sc.mean(), 0, n)]
    taken, moments = np.zeros(n, bool), []
    for s, a, b in cands:
        if len(moments) == MAX_MOMENTS:
            break
        if taken[a:b].any():
            continue
        taken[a:b] = True
        moments.append({"start_s": round(float(a), 1), "end_s": round(min(float(b), dur), 1),
                        "score": round(float(s), 2), "emotion": label(sig, a, b)})
    # e_score = 0.7 * cel mai bun moment + 0.3 * media clipului: răsplătește vârful, dar și clipurile constant bune
    e = 0.7 * moments[0]["score"] + 0.3 * float(sc.mean())
    if quality["ok"]:
        # tema fiecărei secunde (scenă, mulțime, artificii...), ca montajul să spună o poveste; model local, opțional
        from teme import teme
        t = teme(path, n)
        if t:
            quality["sec"]["tema"] = t["tema"]
            quality["teme"] = t["clip"]
    return {"duration_s": round(dur, 1), "e_score": round(e, 2), "moments": moments, "quality": quality}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("folosire: python analiza/analyze.py <video>")
    import tempfile, time
    t0 = time.time()
    with tempfile.TemporaryDirectory() as d:
        proxy = make_proxy(sys.argv[1], os.path.join(d, "proxy.mp4"))
        t1 = time.time()
        out = analyze(proxy)
    print(json.dumps(out, ensure_ascii=False, indent=2))
    print(f"proxy {t1 - t0:.1f} s, analiză {time.time() - t1:.1f} s", file=sys.stderr)
