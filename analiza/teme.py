"""PULSE · tema fiecărei secunde dintr-un clip (scenă, artificii, mulțime, plajă...), ca reclamele să spună o poveste.

Model local, MobileCLIP2-S0 (open_clip), același ca la moderare: rulează pe laptop, nicio imagine nu pleacă nicăieri.
Recunoaște scena întreagă (ce e în cadru), nu persoane: nu detectează, nu compară și nu păstrează fețe (Art. 9.5).

    python analiza/teme.py clip.mp4      # tema pe secundă + temele clipului

Modelul: `PULSE_CLIP_MODEL` sau media-local/moderare/modele/mobileclip2-s0/open_clip_model.safetensors.
Fără model sau fără `open_clip`: `teme()` întoarce None și restul analizei merge ca înainte.
"""
import os
import subprocess
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL = os.environ.get("PULSE_CLIP_MODEL") or os.path.join(
    ROOT, "media-local", "moderare", "modele", "mobileclip2-s0", "open_clip_model.safetensors")

# Temele (valorile se scriu exact așa în clips.quality.sec.tema) și cum le descriem modelului.
TEME = {
    "scena": ["a concert stage with performers under bright stage lights", "a singer performing on a big stage",
              "a DJ playing on a festival stage"],
    "artificii": ["fireworks exploding in the night sky", "pyrotechnic flames shooting above a stage",
                  "confetti and sparks over a crowd"],
    "multime": ["a huge crowd at a concert with hands in the air", "people jumping and dancing in a packed crowd",
                "the view from inside a dense festival crowd"],
    "lumini": ["colorful laser beams in the dark", "neon festival lights at night", "a big LED screen glowing at night"],
    "parc": ["an amusement park ride spinning", "a big ferris wheel", "a fairground ride with lights",
             "a person sitting on a carnival ride at night", "people riding a spinning fairground ride"],
    "plaja": ["a sandy beach by the sea", "people on the beach in summer", "the sea and the shore"],
    "apus": ["a sunset sky with orange clouds", "golden hour sunlight at an outdoor festival"],
    "mancare": ["street food at a food stall", "grilled meat on a barbecue", "a person holding food or a drink"],
    "zi": ["people walking around an outdoor festival in daylight", "a festival entrance in daytime",
           "a sunny festival area with tents and signs"],
    # cadre de aproape cu cineva (selfie, vlog): o temă doar ca să nu fie luate drept scenă; poveștile nu o folosesc.
    # Descrie cadrul, nu persoana: nimic despre cine e (Art. 9.5).
    "aproape": ["a close-up selfie video of a person", "a person talking to the camera", "a close-up of a person"],
}
TEMP = 100.0       # temperatura softmax-ului CLIP (logit_scale obișnuit)
MIN_SIGUR = 0.35   # sub atât, secunda nu primește temă (None): modelul nu e sigur ce vede

_M = None


def _model():
    global _M
    if _M is None:
        import open_clip
        import torch
        if not os.path.exists(MODEL):
            raise FileNotFoundError(MODEL)
        dev = "mps" if torch.backends.mps.is_available() else "cpu"
        m, _, pre = open_clip.create_model_and_transforms(
            "MobileCLIP2-S0", pretrained=MODEL, image_mean=(0.0, 0.0, 0.0), image_std=(1.0, 1.0, 1.0))
        m.eval().to(dev)
        tok = open_clip.get_tokenizer("MobileCLIP2-S0")
        etich = [(t, p) for t, ps in TEME.items() for p in ps]
        with torch.no_grad():
            tx = m.encode_text(tok([f"a photo of {p}" for _, p in etich]).to(dev))
            tx = tx / tx.norm(dim=-1, keepdim=True)
        _M = (torch, m, pre, dev, tx, [t for t, _ in etich])
    return _M


def _cadre(path, n):
    """Un cadru pe secundă, întâi micșorat la 64 px lățime și blurat (ca în montaj/scena.py): nicio față nu mai poate
    fi recunoscută înainte să ajungă la model (Art. 9.5). Apoi mărit la 256x456, cât cere modelul."""
    from analyze import tool
    w, h = 256, 456
    out = subprocess.run([tool("ffmpeg"), "-hide_banner", "-nostdin", "-i", path, "-vf",
                          f"select='lt(mod(t\\,1)\\,1/30)',scale=64:-2:flags=area,gblur=sigma=0.9,scale={w}:{h}:flags=bicubic", "-fps_mode", "vfr", "-frames:v", str(n),
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(out, np.uint8).reshape(-1, h, w, 3)


def teme(path, n_sec):
    """{"tema": [temă sau None pe secundă], "sigur": [0-1], "clip": {temă: parte din secunde}} sau None."""
    try:
        torch, m, pre, dev, tx, etich = _model()
    except Exception as e:  # fără model: analiza merge mai departe fără teme
        print(f"teme: fără model local ({type(e).__name__}), clipul rămâne fără teme", file=sys.stderr)
        return None
    from PIL import Image
    fr = _cadre(path, n_sec)
    if not len(fr):
        return None
    with torch.no_grad():
        x = torch.stack([pre(Image.fromarray(f)) for f in fr]).to(dev)
        im = m.encode_image(x)
        im = im / im.norm(dim=-1, keepdim=True)
        p = (TEMP * im @ tx.T).softmax(dim=-1).cpu().numpy()
    nume = list(TEME)
    # probabilitatea unei teme = suma descrierilor ei
    pt = np.stack([p[:, [i for i, t in enumerate(etich) if t == tema]].sum(axis=1) for tema in nume], axis=1)
    best = pt.argmax(axis=1)
    sigur = pt.max(axis=1)
    tema = [nume[b] if s >= MIN_SIGUR else None for b, s in zip(best, sigur)]
    tema += [tema[-1]] * (n_sec - len(tema))       # ultimul cadru poate lipsi la clipuri cu durată fracționară
    sigur = list(sigur) + [sigur[-1]] * (n_sec - len(sigur))
    cunoscute = [t for t in tema if t]
    clip = {t: round(cunoscute.count(t) / len(tema), 2) for t in sorted(set(cunoscute), key=cunoscute.count, reverse=True)}
    return {"tema": tema[:n_sec], "sigur": [round(float(s), 2) for s in sigur[:n_sec]], "clip": clip}


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import json, math
    from analyze import tool
    for f in sys.argv[1:]:
        d = float(subprocess.run([os.path.join(os.path.dirname(tool("ffmpeg")), "ffprobe"), "-v", "error",
                                  "-show_entries", "format=duration", "-of", "csv=p=0", f],
                                 capture_output=True, text=True).stdout or 0)
        r = teme(f, max(1, int(math.floor(d))))
        print(os.path.basename(f), json.dumps(r and {"clip": r["clip"], "tema": r["tema"]}, ensure_ascii=False))
