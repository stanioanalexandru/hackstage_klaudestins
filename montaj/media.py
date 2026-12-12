"""ffprobe și randarea unei reclame dintr-o listă de segmente."""
import json
import subprocess
from pathlib import Path

from config import DURATA, FPS, H, VOLUM_PIESA, VOLUM_PUBLIC, W


def probe(path) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout
    info = json.loads(out)
    video = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
    return {
        "durata": float(info["format"]["duration"]),
        "are_audio": any(s["codec_type"] == "audio" for s in info["streams"]),
        "w": int(video["width"]) if video else 0,
        "h": int(video["height"]) if video else 0,
        "codec": video["codec_name"] if video else None,
    }


def la_cadre(durate: list[float]) -> list[float]:
    """Rotunjește granițele la cadre, ca suma să fie exact durata totală."""
    granite, t = [0], 0.0
    for d in durate:
        t += d
        granite.append(round(t * FPS))
    return [(b - a) / FPS for a, b in zip(granite, granite[1:])]


def randeaza(segmente: list[dict], piesa: Path, start_piesa: float, iesire: Path,
             final_png: Path | None = None, durata_final: float = 2.0,
             stil: dict | None = None, text_png: Path | None = None) -> Path:
    """segmente: [{file, start, dur, are_audio}], în ordinea din reclamă.

    Imaginea se taie la 9:16, sunetul e piesa la 100% + publicul la 20%.
    `stil` (config.STIL): zoom lent pe fiecare cadru, gradare de culoare, sunet la -14 LUFS.
    `text_png`: textul de pe ecran, afișat până la cadrul de final.
    """
    total = sum(s["dur"] for s in segmente)
    cmd = ["ffmpeg", "-y", "-v", "error"]
    for s in segmente:
        cmd += ["-ss", f"{s['start']:.3f}", "-t", f"{s['dur'] + 0.3:.3f}", "-i", str(s["file"])]
    i_piesa = len(segmente)
    cmd += ["-ss", f"{start_piesa:.3f}", "-t", f"{total + 0.3:.3f}", "-i", str(piesa)]
    if final_png:
        cmd += ["-loop", "1", "-t", f"{total:.3f}", "-i", str(final_png)]
    i_text = i_piesa + (2 if final_png else 1)
    if text_png:
        cmd += ["-loop", "1", "-t", f"{total:.3f}", "-i", str(text_png)]

    f, perechi = [], ""
    for i, s in enumerate(segmente):
        d = f"{s['dur']:.6f}"
        zoom = ""
        if stil and stil.get("zoom"):
            z = stil["zoom"]
            fact = f"(1+{z}*t/{d})" if i % 2 == 0 else f"(1+{z}*(1-t/{d}))"   # alternativ înăuntru / în afară
            zoom = f",scale=w='trunc({W}*{fact}/2)*2':h=-2:eval=frame:flags=fast_bilinear,crop={W}:{H},setsar=1"
        f.append(
            f"[{i}:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
            f"fps={FPS},setsar=1,format=yuv420p,trim=duration={d},setpts=PTS-STARTPTS{zoom}[v{i}]"
        )
        sursa = f"[{i}:a]" if s["are_audio"] else "anullsrc=r=48000:cl=stereo,"
        f.append(
            f"{sursa}aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"atrim=duration={d},asetpts=PTS-STARTPTS,apad=whole_dur={d}[a{i}]"
        )
        perechi += f"[v{i}][a{i}]"
    f.append(f"{perechi}concat=n={len(segmente)}:v=1:a=1[vc0][ac]")
    if stil and stil.get("culoare"):
        f.append(f"[vc0]{stil['culoare']},format=yuv420p[vc1]")
    else:
        f.append("[vc0]null[vc1]")
    if text_png:
        t_fin = max(0.0, total - durata_final) if final_png else total
        f.append(f"[{i_text}:v]fps={FPS},format=rgba[txt]")
        f.append(f"[vc1][txt]overlay=0:0:enable='lt(t,{t_fin:.3f})':format=auto,format=yuv420p[vc]")
    else:
        f.append("[vc1]null[vc]")

    if final_png:
        t0 = max(0.0, total - durata_final)
        f.append(f"[{i_piesa + 1}:v]fps={FPS},format=rgba,fade=t=in:st={t0:.3f}:d=0.3:alpha=1[fin]")
        f.append(f"[vc][fin]overlay=0:0:enable='gte(t,{t0:.3f})':format=auto,format=yuv420p[vo]")
    else:
        f.append("[vc]null[vo]")

    f.append(
        f"[{i_piesa}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
        f"atrim=duration={total:.6f},asetpts=PTS-STARTPTS,apad=whole_dur={total:.6f},volume={VOLUM_PIESA}[piesa]"
    )
    f.append(f"[ac]volume={VOLUM_PUBLIC}[public]")
    f.append(
        f"[piesa][public]amix=inputs=2:normalize=0:duration=first,"
        f"afade=t=out:st={total - 0.6:.3f}:d=0.6,"
        + (f"loudnorm=I={stil['lufs']}:TP=-1:LRA=11,aresample=48000[ao]" if stil and stil.get("lufs")
           else "alimiter=limit=0.95[ao]")
    )

    iesire.parent.mkdir(parents=True, exist_ok=True)
    cmd += [
        "-filter_complex", ";".join(f), "-map", "[vo]", "-map", "[ao]",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", str(FPS),
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart", "-t", f"{total:.3f}", str(iesire),
    ]
    subprocess.run(cmd, check=True)
    return iesire


def thumbnail(video: Path, iesire: Path, la: float = 0.5) -> Path:
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-ss", str(la), "-i", str(video),
         "-frames:v", "1", "-q:v", "3", str(iesire)],
        check=True,
    )
    return iesire


def verifica(video: Path, durata: float = DURATA) -> dict:
    """Verificarea din CLAUDE.md: durată, 9:16, H.264, are sunet."""
    p = probe(video)
    ok = (abs(p["durata"] - durata) < 0.15 and p["w"] * 16 == p["h"] * 9
          and p["codec"] == "h264" and p["are_audio"])
    return {**p, "ok": ok}
