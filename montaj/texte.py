"""Textul de pe ecran, puțin și bine mișcat (textele vin din carlige.py):

- `carlig` (0 – ~2,5 s): fraza de cârlig, în două părți pe beat, apoi numele festivalului, mare; totul se dizolvă
  și artistul mai rămâne singur pe ecran până la drop. Patru feluri de intrare (litere, cuvinte, mașină de scris,
  din blur), alese diferit pe fiecare variantă;
- `drop`: un cuvânt mare, magenta, chiar pe drop, cu un ecou în contur care se lărgește;
- `cta` (ultimele 2 s, peste imaginea blurată și întunecată din media.py): rândul mic din carlige.INDEMN,
  „BUY YOUR TICKET NOW” și o pastilă cu numele festivalului.

Fonturile kitului aplicației (Unbounded, Manrope, licență OFL) stau în `montaj/fonturi/`. Fără contur negru gros:
umbră moale, ca la reclamele de brand. Imaginea iese ca secvență de PNG-uri cu transparență + o listă ffconcat
(media.randeaza o pune peste video); cadrele care nu se schimbă se scriu o singură dată.
"""
import math
from pathlib import Path

import librosa
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

from config import FESTIVAL, FONT, FPS, H, W

FONTURI = Path(__file__).with_name("fonturi")
DISPLAY = FONTURI / "Unbounded-ExtraBold.ttf"
GREU = FONTURI / "Manrope-ExtraBold.ttf"
ALB, ACCENT, NOAPTE = (247, 241, 244), (255, 46, 126), (14, 10, 22)      # kitul aplicației (theme.css)
STILURI = ["litere", "cuvinte", "masina", "blur"]
DIZOLVARE = 0.45                                                          # secunde: cârligul se stinge


def drop_din_sunet(piesa: Path, start: float, beats, pana_la: float = 8.0, prag_db: float = 4.0) -> float | None:
    """Drop-ul din piesă, în secunde de la începutul reclamei: cel mai mare salt de volum (1 s înainte → 1,5 s după),
    mutat pe beat-ul cel mai apropiat. None dacă piesa nu sare cu cel puțin `prag_db`."""
    y, sr = librosa.load(str(piesa), sr=22050, mono=True, offset=start, duration=pana_la + 2)
    rms = librosa.feature.rms(y=y, hop_length=512)[0]
    t = librosa.times_like(rms, sr=sr, hop_length=512)
    db = 20 * np.log10(rms + 1e-9)
    best, la = -1e9, None
    for i in np.where((t >= 0.8) & (t <= pana_la))[0]:
        salt = db[(t >= t[i]) & (t < t[i] + 1.5)].mean() - db[(t >= t[i] - 1) & (t < t[i])].mean()
        if salt > best:
            best, la = salt, float(t[i])
    if la is None or best < prag_db:
        return None
    bat = np.asarray([float(b) for b in beats])
    return float(bat[np.abs(bat - la).argmin()]) if len(bat) else la


def plan(beats, t_fin: float, total: float, txt: dict, drop: float | None, stil: int = 0,
         festival: str = FESTIVAL) -> list[dict]:
    """[{tip, a, b, ...}]. `txt`: un element din carlige.alege; `drop`: secunda primei tăieturi pe beat."""
    bat = [float(b) for b in beats]
    beat_s = float(np.median(np.diff(bat))) if len(bat) > 1 else 0.5
    pe_beat = lambda dupa: next((b for b in bat if b >= dupa), dupa)
    sf = max(2.2, min(2.8, (drop or 3.3) - 0.5))                          # artistul rămâne singur ~0,5 s înainte de drop
    parti = txt["carlig"].split("|")
    t_parti = [0.06] + [min(0.75, pe_beat(0.45))] * (len(parti) > 1)
    t_nume = min(1.35, pe_beat(t_parti[-1] + 0.5))
    out = [{"tip": "carlig", "a": 0.0, "b": sf, "parti": parti, "t_parti": t_parti, "t_nume": t_nume,
            "nume": festival, "stil": STILURI[stil % len(STILURI)]}]
    if drop and sf + 0.15 <= drop < t_fin - 1.2:
        out.append({"tip": "drop", "a": drop, "b": min(drop + max(0.9, 2 * beat_s), t_fin - 0.3), "text": txt["drop"]})
    out.append({"tip": "cta", "a": t_fin, "b": total, "indemn": txt["indemn"], "cta": txt["cta"].split("|"),
                "pastila": f"{festival} · {txt['pastila']}" if festival else txt["pastila"]})
    return out


# ── unelte de desen ──────────────────────────────────────────────────────────────────────────────────────────────
_fonturi: dict = {}


def _font(cale: Path, marime: int):
    k = (str(cale), marime)
    if k not in _fonturi:
        try:
            _fonturi[k] = ImageFont.truetype(str(cale), marime)
        except OSError:
            _fonturi[k] = ImageFont.truetype(FONT, marime)
    return _fonturi[k]


def _lat(text: str, f, track: float) -> float:
    return sum(f.getlength(c) for c in text) + track * max(0, len(text) - 1)


def _marime(texte: list[str], cale: Path, marime: int, track_em: float, lat_max: float) -> int:
    while marime > 18 and max(_lat(t, _font(cale, marime), track_em * marime) for t in texte) > lat_max:
        marime -= 2
    return marime


def _rand(runs: list[tuple[str, tuple]], f, track: float, alfa=None, dy=None) -> Image.Image:
    """Un rând literă cu literă (spațierea se poate anima). `alfa(i)`, `dy(i)`: opacitatea și coborârea literei i."""
    litere = [(c, col) for t, col in runs for c in t]
    urc, cob = f.getmetrics()
    pad = int(f.size * 0.7)
    adv = [f.getlength(c) for c, _ in litere]
    w, h = int(sum(adv) + track * max(0, len(litere) - 1) + 2 * pad), int(urc + cob + 2 * pad)
    masti, x = {}, float(pad)
    for i, (c, col) in enumerate(litere):
        a = 1.0 if alfa is None else alfa(i)
        if a > 0.004 and not c.isspace():
            m = masti.setdefault(col, Image.new("L", (w, h), 0))
            ImageDraw.Draw(m).text((x, pad + (dy(i) if dy else 0)), c, font=f, fill=int(255 * min(1.0, a)))
        x += adv[i] + track
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for col, m in masti.items():                     # culoarea plină, transparența din mască: margini curate
        s = Image.new("RGBA", (w, h), col + (255,))
        s.putalpha(m)
        out.alpha_composite(s)
    return out


def _umbra(img: Image.Image, raza: float, tarie: float = 0.55, jos: int = 4) -> Image.Image:
    a = img.getchannel("A")
    if not a.getbbox():
        return img
    s = a.filter(ImageFilter.GaussianBlur(raza)).point(lambda v: int(v * tarie))
    umbra = Image.new("RGBA", img.size, (0, 0, 0, 255))
    umbra.putalpha(s)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.alpha_composite(umbra.crop((0, 0, img.width, img.height - jos)), (0, jos))
    out.alpha_composite(img)
    return out


def _pune(panza: Image.Image, img: Image.Image, cx: float, cy: float, scara: float = 1.0, alfa: float = 1.0,
          blur: float = 0.0) -> None:
    """Pune `img` cu centrul în (cx, cy); ce iese din ecran se taie."""
    if alfa <= 0.004:
        return
    if abs(scara - 1) > 0.002:
        img = img.resize((max(1, round(img.width * scara)), max(1, round(img.height * scara))), Image.BICUBIC)
    if blur > 0.3:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    if alfa < 0.999:
        img = img.copy()
        img.putalpha(img.getchannel("A").point(lambda v: int(v * alfa)))
    x, y = round(cx - img.width / 2), round(cy - img.height / 2)
    st, sus = max(0, -x), max(0, -y)
    dr, jos = min(img.width, W - x), min(img.height, H - y)
    if dr > st and jos > sus:
        panza.alpha_composite(img.crop((st, sus, dr, jos)), (x + st, y + sus))


def _c(u: float) -> float:
    return max(0.0, min(1.0, u))


def _iesire(u: float) -> float:                      # ease-out cubic
    return 1 - (1 - _c(u)) ** 3


def _expo(u: float) -> float:
    u = _c(u)
    return 1.0 if u >= 1 else 1 - 2 ** (-10 * u)


def _inapoi(u: float) -> float:                      # ease-out-back: puțin peste țintă, apoi înapoi
    u, c = _c(u), 1.7
    return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2


_voal = None


def _voal_carlig() -> Image.Image:
    """Un voal închis, moale, în spatele cârligului: textul se citește pe orice imagine, fără chenar."""
    global _voal
    if _voal is None:
        y = np.arange(H, dtype=np.float32)
        a = 0.42 * np.exp(-((y - 0.47 * H) / (0.2 * H)) ** 2) + 0.12
        alfa = np.repeat((a * 255).astype(np.uint8)[:, None], W, axis=1)
        _voal = Image.new("RGBA", (W, H), NOAPTE + (0,))
        _voal.putalpha(Image.fromarray(alfa, "L"))
    return _voal


# ── elementele ───────────────────────────────────────────────────────────────────────────────────────────────────
def _carlig(x: dict, t: float, panza: Image.Image) -> None:
    if "_m" not in x:
        x["_m"] = _marime(x["parti"], GREU, 46, 0.16, W - 100)
        x["_n"] = _marime([x["nume"]], DISPLAY, 128, 0.14, W - 110) if x["nume"] else 0
    m, n = x["_m"], x["_n"]
    f = _font(GREU, m)
    track = 0.16 * m
    rand_h = m * 1.45
    bloc = rand_h * len(x["parti"]) + (n * 1.55 if n else 0)
    y = 0.47 * H - bloc / 2 + rand_h / 2
    strat = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    for p, (text, t0) in enumerate(zip(x["parti"], x["t_parti"])):
        tau = t - t0
        if tau < 0:
            y += rand_h
            continue
        stil = x["stil"]
        if stil == "litere":
            img = _rand([(text, ALB)], f, track, alfa=lambda i: _iesire((tau - i * 0.028) / 0.3),
                        dy=lambda i: 0.45 * m * (1 - _iesire((tau - i * 0.028) / 0.3)))
        elif stil == "cuvinte":
            cuv = [text[:i].count(" ") for i in range(len(text))]
            img = _rand([(text, ALB)], f, track, alfa=lambda i: _c((tau - cuv[i] * 0.1) / 0.2),
                        dy=lambda i: 0.8 * m * (1 - _expo((tau - cuv[i] * 0.1) / 0.45)))
        elif stil == "masina":
            k = min(len(text), int(tau / 0.04) + 1)
            img = _rand([(text, ALB)], f, track, alfa=lambda i: 1.0 if i < k else 0.0)
            ultima = p == len(x["parti"]) - 1
            if k < len(text) or (ultima and t < x["t_nume"] and int(t / 0.22) % 2 == 0):
                pad = int(f.size * 0.7)
                cx = pad + _lat(text[:k], f, track) + 0.12 * m
                urc, _ = f.getmetrics()
                ImageDraw.Draw(img).rectangle([cx, pad + 0.12 * m, cx + max(3, m // 9), pad + urc], fill=ACCENT + (255,))
        else:                                        # blur: se strânge și se clarifică
            u = _iesire(tau / 0.65)
            img = _rand([(text, ALB)], f, m * (0.16 + 0.32 * (1 - u)))
            img = img.filter(ImageFilter.GaussianBlur(9 * (1 - u))) if u < 0.97 else img
            img.putalpha(img.getchannel("A").point(lambda v: int(v * u)))
        _pune(strat, _umbra(img, m * 0.3), W / 2, y)
        y += rand_h

    if n and t >= x["t_nume"]:
        tau = t - x["t_nume"]
        u = _iesire(tau / 0.55)
        lent = _iesire(tau / max(0.5, x["b"] - x["t_nume"]))           # numele se tot lărgește, ușor, până dispare
        fn = _font(DISPLAY, n)
        img = _rand([(x["nume"], ALB)], fn, n * (0.04 + 0.1 * lent))
        cy = y - rand_h / 2 + n * 0.85
        _pune(strat, _umbra(img, n * 0.22, 0.5, 6), W / 2, cy, 1.08 - 0.08 * u, u)
        linie = 130 * _expo((tau - 0.15) / 0.55)
        if linie > 2:
            d = ImageDraw.Draw(strat)
            ly = cy + n * 0.72
            d.rounded_rectangle([W / 2 - linie / 2, ly, W / 2 + linie / 2, ly + 4], 2, fill=ACCENT + (255,))

    v = _c((t - (x["b"] - DIZOLVARE)) / DIZOLVARE)
    voal = _c(t / 0.3) * (1 - v)
    if voal > 0.004:
        vl = _voal_carlig() if voal > 0.995 else _voal_carlig().copy()
        if voal <= 0.995:
            vl.putalpha(vl.getchannel("A").point(lambda a: int(a * voal)))
        panza.alpha_composite(vl)
    if v <= 0:
        panza.alpha_composite(strat)
        return
    cutie = strat.getbbox()                          # dizolvarea: se stinge, se blurează și crește puțin
    if cutie:
        bucata = strat.crop(cutie)
        _pune(panza, bucata, (cutie[0] + cutie[2]) / 2, (cutie[1] + cutie[3]) / 2, 1 + 0.05 * v, 1 - v * v, 8 * v)


def _drop(x: dict, t: float, panza: Image.Image) -> None:
    if "_img" not in x:
        n = _marime([x["text"]], DISPLAY, 128, 0.02, W - 130)
        fn = _font(DISPLAY, n)
        plin = _rand([(x["text"], ACCENT)], fn, 0.02 * n)
        x["_img"] = _umbra(plin, n * 0.2, 0.6, 6)
        # ecoul: doar conturul, în alb
        lat, inalt, pad = plin.width, plin.height, int(fn.size * 0.7)
        gros, subtire = Image.new("L", (lat, inalt), 0), Image.new("L", (lat, inalt), 0)
        xx = float(pad)
        for c in x["text"]:
            ImageDraw.Draw(gros).text((xx, pad), c, font=fn, fill=255, stroke_width=3, stroke_fill=255)
            ImageDraw.Draw(subtire).text((xx, pad), c, font=fn, fill=255)
            xx += fn.getlength(c) + 0.02 * n
        ecou = Image.new("RGBA", (lat, inalt), ALB + (255,))
        ecou.putalpha(ImageChops.subtract(gros, subtire))
        x["_ecou"] = ecou
    tau, viata = t - x["a"], x["b"] - x["a"]
    stingere = _c((x["b"] - t) / 0.14)
    g = _c(tau / 0.55)
    _pune(panza, x["_ecou"], W / 2, 0.47 * H, 1 + 0.6 * _iesire(g), 0.7 * (1 - g) * stingere)
    u = tau / 0.22
    scara = 1.35 - 0.35 * _inapoi(u) + 0.04 * _c(tau / viata)
    _pune(panza, x["_img"], W / 2, 0.47 * H, scara, _c(u * 3) * stingere)


def _cta(x: dict, t: float, panza: Image.Image) -> None:
    if "_m" not in x:
        x["_m"] = _marime(x["cta"], DISPLAY, 84, 0.01, W - 90)
        x["_k"] = _marime([x["indemn"]], GREU, 25, 0.32, W - 110)
        fp = _font(GREU, 21)
        text = _rand([(x["pastila"], NOAPTE)], fp, 0.2 * 21)
        pad = int(fp.size * 0.7)
        urc, cob = fp.getmetrics()
        lat, inalt = text.width - 2 * pad + 64, urc + cob + 30
        p = Image.new("RGBA", (lat, inalt), (0, 0, 0, 0))
        ImageDraw.Draw(p).rounded_rectangle([0, 0, lat - 1, inalt - 1], inalt // 2, fill=ACCENT + (255,))
        p.alpha_composite(text, (32 - pad, 15 - pad + 1))
        cutie = Image.new("RGBA", (lat + 60, inalt + 60), (0, 0, 0, 0))   # loc pentru umbră
        cutie.alpha_composite(p, (30, 30))
        x["_p"] = _umbra(cutie, 14, 0.45, 6)
    m, k, tau = x["_m"], x["_k"], t - x["a"]
    fm, fk = _font(DISPLAY, m), _font(GREU, k)
    bloc = k * 1.9 + m * 2.3 + 95
    y = 0.47 * H - bloc / 2

    u = _iesire((tau - 0.05) / 0.4)
    _pune(panza, _rand([(x["indemn"], ALB)], fk, 0.32 * k), W / 2, y + k / 2 + 14 * (1 - u), 1, 0.85 * u)
    y += k * 1.9
    for i, linie in enumerate(x["cta"]):
        u = (tau - 0.15 - 0.12 * i) / 0.5
        cuv = linie.split(" ")
        runs = [(" ".join(cuv[:-1]) + " ", ALB), (cuv[-1], ACCENT)] if i == len(x["cta"]) - 1 and len(cuv) > 1 \
            else [(linie, ALB)]
        img = _umbra(_rand(runs, fm, 0.01 * m), m * 0.22, 0.55, 5)
        _pune(panza, img, W / 2, y + m * 0.58 + 0.55 * m * (1 - _expo(u)), 1, _c(u * 2))
        y += m * 1.15
    u = (tau - 0.5) / 0.4
    _pune(panza, x["_p"], W / 2, y + 95 / 2 + 10, 0.85 + 0.15 * _inapoi(u), _c(u * 2.5))


DESEN = {"carlig": _carlig, "drop": _drop, "cta": _cta}


def randeaza(texte: list[dict], folder: Path, total: float) -> Path:
    """Scrie PNG-urile în `folder` și întoarce lista ffconcat (o intrare pe cadru diferit, cu durata lui)."""
    folder.mkdir(parents=True, exist_ok=True)
    gol = folder / "gol.png"
    Image.new("RGBA", (W, H), (0, 0, 0, 0)).save(gol)
    intrari = []
    for n in range(round(total * FPS)):
        t = n / FPS
        x = next((x for x in texte if x["a"] <= t < x["b"]), None)
        if x is None:
            cheie = None
        elif x["tip"] == "cta" and t - x["a"] > 1.0:                    # îndemnul a intrat tot: stă pe loc
            cheie = ("cta", id(x))
        else:
            cheie = n
        if intrari and intrari[-1][0] == cheie:                         # cadrele cu număr sunt toate diferite
            intrari[-1][2] += 1
            continue
        if x is None:
            f = gol
        else:
            panza = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            DESEN[x["tip"]](x, t, panza)
            f = folder / f"{len(intrari):04d}.png"
            panza.save(f, compress_level=1)
        intrari.append([cheie, f, 1])
    lista = folder / "text.ffconcat"
    rand = ["ffconcat version 1.0"]
    for _, f, k in intrari:
        rand += [f"file '{f.resolve()}'", f"duration {k / FPS:.6f}"]
    rand.append(f"file '{(intrari[-1][1] if intrari else gol).resolve()}'")
    lista.write_text("\n".join(rand) + "\n")
    return lista
