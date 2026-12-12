"""K3 (date de test): 15 clipuri sintetice în 5 zone, 2 piese cu beat și momente.json.

Sunt DATE DE TEST, nu filmări reale (is_test = true). Se înlocuiesc cu clipurile
de la organizatori / Pexels și cu piesele aprobate când ajung.

    .venv/bin/python date_test.py
"""
import json
import subprocess

import numpy as np
import soundfile as sf

from config import CLIPURI, MOMENTE_JSON, PIESE, PIESE_JSON

SR = 48000
rng = np.random.default_rng(7)

# (fișier, zonă, handle, sursă video, landscape?, durată, momente)
CLIPS = [
    ("clip01.mp4", "main_stage", "@ana", "life", False, 16, [(5.0, 8.5, 0.91, "explozie"), (11.0, 14.0, 0.62, "energie")]),
    ("clip02.mp4", "main_stage", "@mihai", "testsrc2", True, 14, [(3.0, 7.0, 0.84, "energie"), (9.0, 12.0, 0.70, "explozie")]),
    ("clip03.mp4", "main_stage", "@ioana", "mandelbrot", False, 18, [(8.0, 11.5, 0.88, "explozie")]),
    ("clip04.mp4", "distractie", "@radu", "cellauto", False, 15, [(2.0, 6.0, 0.79, "energie"), (10.0, 13.0, 0.55, "energie")]),
    ("clip05.mp4", "distractie", "@elena", "life", True, 12, [(4.0, 7.5, 0.74, "explozie")]),
    ("clip06.mp4", "distractie", "@vlad", "testsrc2", False, 16, [(6.0, 10.0, 0.81, "energie")]),
    ("clip07.mp4", "plaja", "@maria", "gradients", False, 20, [(5.0, 10.0, 0.58, "atmosfera"), (13.0, 17.0, 0.47, "atmosfera")]),
    ("clip08.mp4", "plaja", "@andrei", "gradients", True, 15, [(3.0, 8.0, 0.66, "atmosfera")]),
    ("clip09.mp4", "plaja", "@cristi", "cellauto", False, 14, [(7.0, 10.5, 0.69, "energie")]),
    ("clip10.mp4", "cafenea", "@bianca", "gradients", False, 16, [(2.0, 6.0, 0.52, "atmosfera")]),
    ("clip11.mp4", "cafenea", "@tudor", "mandelbrot", False, 13, [(4.0, 8.0, 0.61, "atmosfera")]),
    ("clip12.mp4", "cafenea", "@alina", "gradients", True, 12, [(6.0, 10.0, 0.49, "atmosfera")]),
    ("clip13.mp4", "camping", "@george", "life", False, 15, [(9.0, 12.5, 0.77, "explozie")]),
    ("clip14.mp4", "camping", "@diana", "gradients", False, 17, [(3.0, 7.0, 0.57, "atmosfera")]),
    ("clip15.mp4", "camping", "@paul", "testsrc2", False, 14, [(5.0, 8.0, 0.72, "energie")]),
]

PIESE_TEST = [
    {"id": "test-120", "title": "Piesă de test 120 BPM", "artist": "PULSE (generată, test)",
     "file_name": "piesa_test_120.wav", "chorus_s": 16.0, "bpm": 120},
    {"id": "test-128", "title": "Piesă de test 128 BPM", "artist": "PULSE (generată, test)",
     "file_name": "piesa_test_128.wav", "chorus_s": 15.0, "bpm": 128},
]


def sursa_video(tip: str, w: int, h: int, i: int) -> str:
    hue = f"hue=h={(i * 47) % 360}"
    if tip == "life":
        return (f"life=s={w // 4}x{h // 4}:mold=10:r=30:ratio=0.3:random_seed={i}:"
                f"life_color=#ffcc33:death_color=#200830,scale={w}:{h}:flags=neighbor,{hue}")
    if tip == "mandelbrot":
        return f"mandelbrot=s={w // 2}x{h // 2}:r=30,scale={w}:{h},{hue}"
    if tip == "cellauto":
        return f"cellauto=s={w // 4}x{h // 4}:rule={[30, 110, 90][i % 3]}:r=30,scale={w}:{h}:flags=neighbor,{hue}"
    if tip == "gradients":
        return f"gradients=s={w}x{h}:r=30:speed=0.008:seed={i}"
    return f"testsrc2=s={w}x{h}:r=30,{hue}"


def public(durata: float, momente) -> np.ndarray:
    """Zgomot de mulțime: liniște relativă + vârfuri în momente."""
    n = int(durata * SR)
    t = np.arange(n) / SR
    zgomot = np.cumsum(rng.standard_normal((n, 2)), axis=0)
    zgomot -= np.convolve(zgomot[:, 0], np.ones(400) / 400, "same")[:, None]
    zgomot /= np.abs(zgomot).max() + 1e-9
    env = np.full(n, 0.12)
    for start, end, scor, emotie in momente:
        m = (t >= start) & (t <= end)
        if emotie == "explozie":
            env[m] = 0.15 + 0.85 * np.clip((t[m] - start) / 0.6, 0, 1) * scor
        elif emotie == "energie":
            env[m] = 0.55 * scor + 0.1
        else:
            env[m] = 0.2
    env = np.convolve(env, np.ones(2400) / 2400, "same")
    return (zgomot * env[:, None] * 0.8).astype(np.float32)


def kick(n, sr):
    t = np.arange(n) / sr
    f = 50 + 100 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 9)


def piesa(bpm: int, chorus_s: float, durata: float = 45.0) -> np.ndarray:
    sr = 44100
    n = int(durata * sr)
    out = np.zeros(n)
    beat = 60 / bpm
    note = [55.0, 55.0, 65.41, 49.0]                 # A1 A1 C2 G1, câte o măsură
    k = kick(int(0.4 * sr), sr)
    b = 0
    while b * beat < durata:
        t0 = int(b * beat * sr)
        refren = b * beat >= chorus_s
        seg = k[: n - t0]
        out[t0:t0 + len(seg)] += seg * (1.0 if refren else 0.7)
        # hi-hat pe contratimp
        h0 = int((b + 0.5) * beat * sr)
        if h0 < n:
            hh = np.diff(rng.standard_normal(int(0.05 * sr)), prepend=0) * np.exp(-np.arange(int(0.05 * sr)) / 400)
            out[h0:h0 + len(hh)] += hh[: n - h0] * (0.25 if refren else 0.12)
        # bas pe optimi
        f = note[(b // 4) % 4]
        for j in (0, 0.5):
            s0 = int((b + j) * beat * sr)
            L = min(int(beat * 0.45 * sr), n - s0)
            if L > 0:
                tt = np.arange(L) / sr
                out[s0:s0 + L] += 0.35 * np.sign(np.sin(2 * np.pi * f * tt)) * np.exp(-tt * 6) * (1 if refren else 0.6)
        # snare pe 2 și 4 în refren
        if refren and b % 2 == 1:
            sn = rng.standard_normal(int(0.12 * sr)) * np.exp(-np.arange(int(0.12 * sr)) / 1500)
            out[t0:t0 + len(sn)] += 0.35 * sn[: n - t0]
        b += 1
    # melodie care nu se repetă (pentatonică, aleatoare dar fixă pentru piesă): fără ea piesa e
    # o buclă de 4 măsuri și secunda din piesă nu poate fi recunoscută (D6)
    note_m = 440.0 * 2 ** (np.array([0, 3, 5, 7, 10, 12, 15, 17]) / 12)
    r = np.random.default_rng(bpm)
    for b in range(int(durata / beat)):
        s0 = int(b * beat * sr)
        L = min(int(beat * 0.9 * sr), n - s0)
        if L <= 0:
            break
        f = note_m[r.integers(len(note_m))]
        tt = np.arange(L) / sr
        ton = (np.sin(2 * np.pi * f * tt) + 0.4 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt * 4)
        out[s0:s0 + L] += ton * (0.3 if b * beat >= chorus_s else 0.2)
    # pad cu acorduri în refren
    t = np.arange(n) / sr
    m = t >= chorus_s
    pad = sum(np.sin(2 * np.pi * f * t) for f in (220, 261.63, 329.63)) / 3
    out[m] += 0.18 * pad[m]
    out /= np.abs(out).max() / 0.89
    return np.stack([out, out], axis=1).astype(np.float32)


def main():
    CLIPURI.mkdir(parents=True, exist_ok=True)
    PIESE.mkdir(parents=True, exist_ok=True)

    for p in PIESE_TEST:
        sf.write(PIESE / p["file_name"], piesa(p["bpm"], p["chorus_s"]), 44100)
    PIESE_JSON.write_text(json.dumps(PIESE_TEST, indent=2, ensure_ascii=False))

    lista = []
    for i, (nume, zona, handle, tip, land, durata, momente) in enumerate(CLIPS, 1):
        w, h = (1280, 720) if land else (720, 1280)
        wav = CLIPURI / f"_{nume}.wav"
        sf.write(wav, public(durata, momente), SR)
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", sursa_video(tip, w, h, i), "-i", str(wav),
             "-t", str(durata), "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-shortest", str(CLIPURI / nume)],
            check=True,
        )
        wav.unlink()
        lista.append({
            "file": nume, "zone": zona, "handle": handle, "is_test": True,
            "moments": [{"start_s": a, "end_s": b, "score": s, "emotion": e}
                        for a, b, s, e in sorted(momente, key=lambda m: -m[2])],
        })
        print("ok", nume)

    MOMENTE_JSON.write_text(json.dumps(lista, indent=2, ensure_ascii=False))
    print(f"{len(lista)} clipuri în {CLIPURI}, {len(PIESE_TEST)} piese în {PIESE}")




def logo_test():
    """Logo de sponsor de TEST (D8), un PNG transparent generat local."""
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new("RGBA", (600, 220), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, 599, 219], 40, fill=(255, 196, 0, 255))
    f = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Black.ttf", 92)
    w = d.textlength("SPONSOR", font=f)
    d.text(((600 - w) / 2, 50), "SPONSOR", font=f, fill=(20, 20, 30, 255))
    out = MOMENTE_JSON.parent.parent / "sponsor" / "logo_test.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out)
    print("logo de test:", out)
    return out


CONCERT = [  # (fișier, zonă, handle, secunda din piesă, durată, sursă video) · toate pe piesa test-120
    ("concert01.mp4", "main_stage", "@ana", 14.0, 9, "testsrc2"),
    ("concert02.mp4", "main_stage", "@mihai", 17.5, 10, "life"),
    ("concert03.mp4", "main_stage", "@ioana", 21.0, 8, "mandelbrot"),
    ("concert04.mp4", "main_stage", "@radu", 15.2, 12, "cellauto"),
    ("concert05.mp4", "main_stage", "@elena", 24.0, 9, "testsrc2"),
    ("concert06.mp4", "main_stage", "@vlad", 19.0, 11, "life"),
]


def concert():
    """D6 · clipuri de TEST filmate „în fața scenei”: sunetul e piesa test-120 cântată live
    (filtrată, mai încet, cu public peste), fiecare din alt unghi și la altă secundă din piesă."""
    import soundfile as sf
    dir_ = CLIPURI.parent / "concert"
    dir_.mkdir(parents=True, exist_ok=True)
    y, sr = sf.read(PIESE / "piesa_test_120.wav")
    lista = []
    for i, (nume, zona, handle, off, d, tip) in enumerate(CONCERT, 1):
        seg = y[int(off * sr): int((off + d) * sr)].mean(axis=1)
        seg = np.convolve(seg, np.ones(6) / 6, "same")                       # boxe de scenă: fără înalte
        seg = 0.5 * seg + 0.5 * np.concatenate([np.zeros(900), seg[:-900]])  # ecou de sală
        n = len(seg)
        public_ = np.cumsum(rng.standard_normal(n)); public_ -= np.convolve(public_, np.ones(400) / 400, "same")
        public_ /= np.abs(public_).max() + 1e-9
        mix = 0.55 * seg + 0.18 * public_
        wav = dir_ / f"_{nume}.wav"
        sf.write(wav, np.stack([mix, mix], 1).astype(np.float32), sr)
        w, h = (720, 1280) if i % 3 else (1280, 720)
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", sursa_video(tip, w, h, i + 20), "-i", str(wav),
             "-t", str(d), "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-shortest", str(dir_ / nume)], check=True)
        wav.unlink()
        lista.append({"file": nume, "zone": zona, "handle": handle, "is_test": True, "adevar_song_offset_s": off,
                      "moments": [{"start_s": 1.0, "end_s": 4.5, "score": 0.8, "emotion": "energie"}]})
    (dir_ / "concert.json").write_text(json.dumps(lista, indent=2, ensure_ascii=False))
    print(f"{len(lista)} clipuri de concert în {dir_}")


def camera(durata: int = 120):
    """Filmare lungă de TEST „de pe camera festivalului”: 16:9, 2 min, clipurile de test unul după altul."""
    lista = MOMENTE_JSON.parent / "_lista.txt"
    lista.write_text("".join(f"file '{CLIPURI / c[0]}'\n" for c in CLIPS))
    out = CLIPURI.parent / "camera" / "camera_test_2min.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lista),
         "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,fps=30",
         "-af", "aresample=48000", "-t", str(durata), "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
         "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", str(out)],
        check=True,
    )
    lista.unlink()
    print("filmare de cameră:", out)
    return out


if __name__ == "__main__":
    import sys
    if "--camera" in sys.argv:
        camera()
    elif "--concert" in sys.argv:
        concert()
    elif "--logo" in sys.argv:
        logo_test()
    else:
        main()
