"""Tranziții pe beat: imaginea pleacă în ultimele cadre ale unui clip și aterizează în primele cadre ale următorului.

- `impact`: la intrarea piesei de studio și la drop: zoom lent înainte, apoi blitz, lovitură de zoom și cutremur;
- `stanga/dreapta/sus/jos`: mișcare rapidă de cameră (whip), cu blur pe direcție;
- `zoom`, `rotire`: trecere prin imagine;
- `puls`: tăietură simplă, cu un mic salt de zoom. La fel pe beat-urile din interiorul clipurilor puternice.

Blitz doar la `impact`, niciodată mai des de o dată la `BLITZ_MIN` secunde (epilepsie fotosensibilă).
"""
import math

import numpy as np
from PIL import Image, ImageFilter, ImageOps

from config import FPS, H, SUNET, W

IES, INTRA, LOVITURA = 5, 8, 14          # cadre: plecarea, aterizarea, cât se simte impactul
BLITZ_MIN = 1.0
SECVENTE = {
    "A": ["zoom", "stanga", "puls", "rotire", "dreapta", "zoom", "puls", "sus"],
    "B": ["stanga", "puls", "dreapta", "zoom", "sus", "puls", "rotire", "jos"],
    "C": ["sus", "puls", "zoom", "jos", "puls", "stanga", "zoom", "puls"],
}
DIRECTII = {"stanga": (-1, 0), "dreapta": (1, 0), "sus": (0, -1), "jos": (0, 1)}


def plan(durate: list[float], niveluri: list[float] | None, beats, varianta: str, live: bool = False) -> dict:
    """{"taieturi": [(cadru, tip, forță)], "puls": [(cadru, forță)], "beat": cadre pe beat}."""
    nivel = niveluri or [0.7] * len(durate)
    granite = [round(x * FPS) for x in np.cumsum(durate)[:-1]]
    secv, k, taieturi, blitz = SECVENTE.get(varianta, SECVENTE["A"]), 0, [], -1e9
    for i, g in enumerate(granite, start=1):
        drop = (live and i == 1) or nivel[i] - nivel[i - 1] > SUNET["urcare"]
        if drop and g - blitz >= BLITZ_MIN * FPS:
            taieturi.append((g, "impact", 1.0))
            blitz = g
        else:
            taieturi.append((g, secv[k % len(secv)], 0.6 + 0.4 * nivel[i]))
            k += 1
    puls = []
    for b in beats:
        n = round(float(b) * FPS)
        i = sum(g <= n for g in granite)
        if (live and i == 0) or nivel[i] < 0.5 or any(abs(n - g) <= INTRA for g in granite):
            continue
        puls.append((n, nivel[i]))
    return {"taieturi": taieturi, "puls": puls, "beat": round(FPS * float(np.median(np.diff(beats)))) if len(beats) > 1 else 15}


def miscare(n: int, p: dict) -> dict | None:
    """Ce i se face cadrului `n`: deplasare, zoom, rotire, blur, canale decalate, blitz. None = nimic."""
    m = {"dx": 0.0, "dy": 0.0, "z": 1.0, "rot": 0.0, "blur": (0, 0), "zblur": 0.0, "rgb": 0.0, "alb": 0.0}
    activ = False
    for c, tip, f in p["taieturi"]:
        if tip == "impact":
            if c - p["beat"] <= n < c:                                   # încordare: un beat de zoom tot mai rapid
                u = (n - c + p["beat"] + 1) / p["beat"]
                m["z"] *= 1 + 0.14 * u ** 2
                m["rgb"] += 8 * max(0.0, u - 0.7) / 0.3
                activ = True
            elif c <= n < c + LOVITURA:
                k, v = n - c, 1 - (n - c) / LOVITURA
                m["z"] *= 1 + 0.38 * v ** 3
                m["dx"] += 26 * v ** 2 * math.sin(2.3 * k + 0.8)
                m["dy"] += 34 * v ** 2 * math.cos(2.9 * k)
                m["rgb"] += 16 * v ** 2
                m["zblur"] += 0.16 * v ** 4
                m["alb"] = max(m["alb"], 0.85 * max(0.0, 1 - k / 5) ** 1.5)
                activ = True
            continue
        if c - IES <= n < c and tip != "puls":
            e, semn = f * ((n - c + IES + 1) / (IES + 1)) ** 2.2, -1
        elif c <= n < c + INTRA:
            e, semn = f * (1 - (n - c) / INTRA) ** 3, 1
        else:
            continue
        activ = True
        if tip in DIRECTII:
            x, y = DIRECTII[tip]
            m["dx"] += -semn * x * e * 0.49 * W
            m["dy"] += -semn * y * e * 0.45 * H
            m["blur"] = (round(abs(x) * e * 70), round(abs(y) * e * 90))
        elif tip == "zoom":
            m["z"] *= 1 + 0.9 * e if semn < 0 else 1 - 0.4 * e
            m["zblur"] += 0.25 * e
        elif tip == "rotire":
            m["rot"] += -semn * 32 * e
            m["z"] *= 1 + 0.45 * e
            m["zblur"] += 0.12 * e
        else:
            m["z"] *= 1 + 0.12 * e
    for b, f in p["puls"]:
        if b <= n < b + 7:
            m["z"] *= 1 + 0.055 * f * (1 - (n - b) / 7) ** 2
            activ = True
    return m if activ else None


def oglinda(im: Image.Image) -> Image.Image:
    """Cadrul înconjurat de copiile lui în oglindă, ca marginile să nu rămână negre."""
    w, h = im.size
    mx, my = w // 2, h // 2
    out, lat, vert = Image.new("RGB", (w + 2 * mx, h + 2 * my)), ImageOps.mirror(im), ImageOps.flip(im)
    colt = ImageOps.mirror(vert)
    for x, y, b in ((mx - w, my, lat), (mx + w, my, lat), (mx, my - h, vert), (mx, my + h, vert),
                    (mx - w, my - h, colt), (mx + w, my - h, colt), (mx - w, my + h, colt), (mx + w, my + h, colt), (mx, my, im)):
        out.paste(b, (x, y))
    return out


def deseneaza(im: Image.Image, m: dict) -> Image.Image:
    w, h = im.size
    if m["zblur"] > 0.05 and w == W:                                     # oricum e neclar: la jumătate de mărime, de 4 ori mai repede
        mic = deseneaza(im.reduce(2), {**m, "dx": m["dx"] / 2, "dy": m["dy"] / 2, "rgb": m["rgb"] / 2,
                                       "blur": tuple(b / 2 for b in m["blur"]), "alb": 0.0})
        return alb(mic.resize((w, h), Image.BILINEAR), m["alb"])
    acopera = not m["rot"] and (m["z"] - 1) * w / 2 >= abs(m["dx"]) + m["rgb"] and (m["z"] - 1) * h / 2 >= abs(m["dy"])
    mare = im if acopera else oglinda(im)
    cx, cy = mare.width / 2, mare.height / 2

    def vedere(sursa, z, dx):
        a = math.radians(m["rot"])
        c, s = math.cos(a) / z, math.sin(a) / z
        tx, ty = w / 2 + dx, h / 2 + m["dy"]                             # unde ajunge centrul cadrului
        return sursa.transform((w, h), Image.AFFINE, (c, s, cx - c * tx - s * ty, -s, c, cy + s * tx - c * ty), Image.BILINEAR)

    z = max(0.55, m["z"])
    if m["rgb"] >= 1:
        r, g, b = mare.split()
        out = Image.merge("RGB", (vedere(r, z, m["dx"] + m["rgb"]), vedere(g, z, m["dx"]), vedere(b, z, m["dx"] - m["rgb"])))
    else:
        out = vedere(mare, z, m["dx"])
    if m["zblur"] > 0.01:
        for k in range(1, 5):                                            # media a 5 zoom-uri apropiate
            out = Image.blend(out, vedere(mare, z * (1 + m["zblur"] * k / 4), m["dx"]), 1 / (k + 1))
    if max(m["blur"]) >= 1:
        out = out.filter(ImageFilter.BoxBlur(m["blur"]))
    return alb(out, m["alb"])


def alb(im: Image.Image, cat: float) -> Image.Image:
    return Image.blend(im, Image.new("RGB", im.size, "white"), cat) if cat > 0.01 else im


def aplica(n: int, cadru: bytes, p: dict) -> bytes:
    """Cadrul `n` al reclamei (rgb24, W×H) cu tranziția lui."""
    m = miscare(n, p)
    return deseneaza(Image.frombytes("RGB", (W, H), cadru), m).tobytes() if m else cadru
