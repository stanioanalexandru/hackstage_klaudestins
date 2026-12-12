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


def frame_motion(prev, cur):
    """Diferența medie după ce scădem translația camerei (phase correlation).
    shortcut: compensează doar translația, nu zoom/rotație; trecem la ECC/homografie dacă clipurile cu zoom ies prea „energice”."""
    a, b = prev.astype(np.float32), cur.astype(np.float32)
    (dx, dy), _ = cv2.phaseCorrelate(a, b, HANN)
    aligned = cv2.warpAffine(a, np.float32([[1, 0, dx], [0, 1, dy]]), (SMALL_W, SMALL_H))
    m = int(math.ceil(max(abs(dx), abs(dy)))) + 2  # marginea fără pixeli valizi după deplasare
    if 2 * m >= min(SMALL_W, SMALL_H):
        return 0.0
    return float(np.mean(np.abs(aligned[m:-m, m:-m] - b[m:-m, m:-m])))


def per_second_signals(path):
    frames = read_frames(path)
    audio = read_audio(path)
    n = max(1, int(round(len(frames) / FPS)))
    motion = np.zeros(n); sharp = np.zeros(n); light = np.zeros(n); sound = np.zeros(n)
    diffs = [0.0] + [frame_motion(frames[i - 1], frames[i]) for i in range(1, len(frames))]
    for s in range(n):
        fs = slice(s * FPS, (s + 1) * FPS)
        d = diffs[fs][1:] if s == 0 else diffs[fs]  # primul cadru nu are pereche
        motion[s] = np.mean(d) if len(d) else 0.0
        sec = frames[fs]
        sharp[s] = np.mean([cv2.Laplacian(f, cv2.CV_64F).var() for f in sec]) if len(sec) else 0.0
        light[s] = sec.mean() if len(sec) else 0.0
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
                duration=len(frames) / FPS)


def label(sig, a, b):
    if sig["both_rise"][a:b].max() >= EXPLOSION_RISE:
        return "explozie"
    if ((sig["motion"][a:b] + sig["sound"][a:b]) / 2).mean() >= ENERGY_MIN:
        return "energie"
    return "atmosfera"


def analyze(path):
    sig = per_second_signals(path)
    sc, n, dur = sig["score"], len(sig["score"]), sig["duration"]
    cands = sorted(((sc[a:a + L].mean(), a, a + L) for L in MOMENT_LENS for a in range(n - L + 1)), reverse=True)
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
    return {"duration_s": round(dur, 1), "e_score": round(e, 2), "moments": moments}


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
