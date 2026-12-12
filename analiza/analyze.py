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
# Analiza v2 (M7): etichete suplimentare în moments[].tags, doar la nivel de mulțime, fără fețe și fără persoane.
# Toate sunt euristici pe semnale, nu detectoare de oameni. emotion rămâne neschimbat.
FLOW_W, FLOW_H, FLOW_BLOCK = 72, 128, 8  # flux optic Farneback pe cadre de 72x128, mediat pe blocuri de 8x8 (9x16 blocuri)
# sarituri: mișcare verticală periodică a mulțimii; după scăderea mișcării camerei (mediana fluxului), căutăm în fereastră
# o frecvență dominantă comună între 1.5 și 3.5 Hz (ritmul unei sărituri pe beat) într-o parte suficientă din cadru
JUMP_F_LO, JUMP_F_HI = 1.5, 3.5  # Hz
JUMP_PEAK_BW = 0.5               # ±Hz în jurul vârfului care contează ca „periodic”
JUMP_SHARE = 0.5                 # partea din puterea verticală (0.5-5 Hz) a unui bloc care trebuie să fie în jurul vârfului
JUMP_AMP = 0.003                 # viteza verticală RMS minimă a unui bloc, în înălțimi de cadru pe cadru analizat (~0.4 px la 128)
JUMP_FRAC = 0.15                 # partea din blocurile cadrului care trebuie să sară în același ritm
# maini_sus: euristică, NU detectăm mâini. Mișcarea (fluxul fără camera) e concentrată în treimea de sus a cadrului,
# unde apar mâinile ridicate ale mulțimii filmate din public, față de cele două treimi de jos; susținut ≥ 1.5 s.
# Se poate păcăli de lumini/ecrane în partea de sus, de aceea cerem și mișcare totală care nu e minusculă.
HANDS_RATIO = 1.8                # mișcarea medie sus / mișcarea medie jos
HANDS_MIN = 3.0                  # diferența medie între cadre în treimea de sus (gri 0-255, fără camera); sub asta e „nimic”
HANDS_SUSTAIN = 1.5              # secunde consecutive
# canta: euristică pe sunet, NU recunoaștem voci. Sunet tare, cu energia concentrată în banda vocii
# (fundamentală 200-1000 Hz + armonice până la ~3 kHz) și spectru armonic (planeitate spectrală mică), susținut în fereastră.
# Nu deosebește publicul care cântă de un solist sau de muzică melodică fără tobe.
SING_BAND = (150.0, 3000.0)      # Hz, banda vocii cu armonice
SING_FULL = (50.0, 8000.0)       # Hz, banda totală (audio la 16 kHz)
SING_SHARE = 0.6                 # partea minimă din energie în banda vocii
SING_FLAT = 0.25                 # planeitate spectrală maximă în banda vocii (zgomot alb ~0.55, ton armonic ~0)
SING_DB = -35.0                  # volum minim al cadrului audio (dBFS)
SING_FRAC = 0.6                  # partea din cadrele audio ale ferestrei care trebuie să îndeplinească toate trei
SING_NFFT = 1024                 # 64 ms la 16 kHz, pas de jumătate

FPS = 10                        # cadre analizate pe secundă
SMALL_W, SMALL_H = 144, 256     # rezoluția de analiză (proxy-ul e 720x1280)
MAX_S = 30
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
    """H.264 + AAC, 720x1280 (scale-to-cover + crop central), max 30 s, 30 fps. ffmpeg rotește automat (iPhone)."""
    silent = [] if has_audio(src) else ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"]
    amap = ["-map", "1:a:0", "-shortest"] if silent else ["-map", "0:a:0"]
    ffmpeg("-y", "-i", src, *silent, "-map", "0:v:0", *amap, "-t", str(MAX_S),
           "-vf", "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30,setsar=1",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "5M", "-bufsize", "10M", "-pix_fmt", "yuv420p",  # plafon ~19 MB/30 s: upload și feed mai rapide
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


def crowd_flow(frames):
    """Pe cadru analizat: viteza verticală pe blocuri (fără camera, în înălțimi de cadru pe cadru) și mișcarea sus/jos.
    Camera = mediana fluxului pe tot cadrul. shortcut: dacă mulțimea umple tot cadrul și sare cu camera, mediana o scade."""
    t, gh, gw = len(frames), FLOW_H // FLOW_BLOCK, FLOW_W // FLOW_BLOCK
    vy = np.zeros((t, gh * gw), np.float32); up = np.zeros(t, np.float32); low = np.zeros(t, np.float32)
    small = [cv2.resize(f, (FLOW_W, FLOW_H), interpolation=cv2.INTER_AREA) for f in frames]
    third = FLOW_H // 3
    for i in range(1, t):
        fl = cv2.calcOpticalFlowFarneback(small[i - 1], small[i], None, 0.5, 3, 9, 2, 5, 1.1, 0)
        cam = np.median(fl.reshape(-1, 2), axis=0)
        fl -= cam
        vy[i] = fl[..., 1].reshape(gh, FLOW_BLOCK, gw, FLOW_BLOCK).mean(axis=(1, 3)).ravel() / FLOW_H
        # sus/jos: diferența absolută dintre cadre după ce mutăm cadrul anterior cu mișcarea camerei
        # (fluxul Farneback „curge” în zonele fără textură, diferența de cadre nu)
        prev = cv2.warpAffine(small[i - 1].astype(np.float32), np.float32([[1, 0, cam[0]], [0, 1, cam[1]]]), (FLOW_W, FLOW_H))
        m = int(math.ceil(np.abs(cam).max())) + 1
        if 2 * m < FLOW_W:
            d = np.abs(prev - small[i])[m:-m, m:-m]
            up[i], low[i] = d[:third - m].mean(), d[third - m:].mean()
    return vy, up, low


def audio_frames(audio, sr=16000):
    """Pe cadru audio de 64 ms: (volum dBFS, partea din energie în banda vocii, planeitatea spectrală în banda vocii)."""
    hop = SING_NFFT // 2
    if len(audio) < SING_NFFT:
        return np.zeros((0, 3))
    idx = np.arange(0, len(audio) - SING_NFFT + 1, hop)[:, None] + np.arange(SING_NFFT)
    x = audio[idx]
    db = 20 * np.log10(np.sqrt(np.mean(x ** 2, axis=1)) + 1e-9)
    p = np.abs(np.fft.rfft(x * np.hanning(SING_NFFT), axis=1)) ** 2 + 1e-12
    f = np.fft.rfftfreq(SING_NFFT, 1 / sr)
    band, full = (f >= SING_BAND[0]) & (f <= SING_BAND[1]), (f >= SING_FULL[0]) & (f <= SING_FULL[1])
    share = p[:, band].sum(1) / p[:, full].sum(1)
    flat = np.exp(np.log(p[:, band]).mean(1)) / p[:, band].mean(1)
    return np.stack([db, share, flat], 1)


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
    vy, up, low = crowd_flow(frames)
    return dict(motion=m, sound=snd, rise=rise, both_rise=np.minimum(rise_m, rise_s), quality=q, score=score,
                duration=len(frames) / FPS, vy=vy, up=up, low=low, aud=audio_frames(audio))


def label(sig, a, b):
    if sig["both_rise"][a:b].max() >= EXPLOSION_RISE:
        return "explozie"
    if ((sig["motion"][a:b] + sig["sound"][a:b]) / 2).mean() >= ENERGY_MIN:
        return "energie"
    return "atmosfera"


def is_jumping(vy):
    """vy: (cadre, blocuri). Spectrul mediu al blocurilor care se mișcă dă ritmul; numărăm blocurile care urmează acel ritm."""
    if len(vy) < 2 * FPS:
        return False
    v = vy - vy.mean(0)
    moving = np.sqrt((v ** 2).mean(0)) >= JUMP_AMP
    if not moving.any():
        return False
    n = max(64, len(v))
    p = np.abs(np.fft.rfft(v * np.hanning(len(v))[:, None], n=n, axis=0)) ** 2
    f = np.fft.rfftfreq(n, 1 / FPS)
    tot = p[(f >= 0.5) & (f <= 5.0)].sum(0) + 1e-12
    mean_spec = (p[:, moving] / tot[moving]).mean(1)
    jb = (f >= JUMP_F_LO) & (f <= JUMP_F_HI)
    f0 = f[jb][np.argmax(mean_spec[jb])]
    share = p[np.abs(f - f0) <= JUMP_PEAK_BW].sum(0) / tot
    return bool((moving & (share >= JUMP_SHARE)).mean() >= JUMP_FRAC)


def hands_up(up, low):
    """Cel mai lung șir de cadre (netezit pe 0.5 s) cu mișcare sus clar peste mișcarea jos, cel puțin HANDS_SUSTAIN s."""
    k = np.ones(FPS // 2) / (FPS // 2)
    u, l = np.convolve(up, k, "same"), np.convolve(low, k, "same")
    ok = (u >= HANDS_MIN) & (u >= HANDS_RATIO * l)
    run = best = 0
    for x in ok:
        run = run + 1 if x else 0
        best = max(best, run)
    return best >= HANDS_SUSTAIN * FPS


def singing(aud, a, b):
    t = (np.arange(len(aud)) * (SING_NFFT // 2) + SING_NFFT / 2) / 16000  # centrul fiecărui cadru audio, în s
    w = aud[(t >= a) & (t < b)]
    if not len(w):
        return False
    ok = (w[:, 0] >= SING_DB) & (w[:, 1] >= SING_SHARE) & (w[:, 2] <= SING_FLAT)
    return bool(ok.mean() >= SING_FRAC)


def tags(sig, a, b):
    """Etichete suplimentare ale momentului, în ordine fixă; listă goală dacă nu se aplică niciuna."""
    fs = slice(a * FPS, b * FPS)
    out = []
    if hands_up(sig["up"][fs], sig["low"][fs]):
        out.append("maini_sus")
    if is_jumping(sig["vy"][fs]):
        out.append("sarituri")
    if singing(sig["aud"], a, b):
        out.append("canta")
    return out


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
                        "score": round(float(s), 2), "emotion": label(sig, a, b), "tags": tags(sig, a, b)})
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
