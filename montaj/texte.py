"""Textul de pe ecran, pe muzică: în loc de o frază fixă pe toată reclama, cuvintele apar pe beat.

Ordinea, pe timpii piesei:
- `carlig`: o întrebare scurtă, cuvânt cu cuvânt, pe beat (înainte de numărătoare dacă e loc, altfel după drop);
- `numaratoare`: „3 · 2 · 1” pe ultimele trei beat-uri dinainte de drop;
- `drop`: un cuvânt mare, magenta, cu o lovitură de zoom, chiar pe drop;
- `fraze`: fraze scurte care se schimbă cam o dată pe măsură, până la cadrul de final.
Fiecare cuvânt intră cu un mic zoom (pornește mai mare și se așază). `*cuvânt*` = scris cu magenta.

Imaginea iese ca o secvență de PNG-uri cu transparență + o listă ffconcat (media.randeaza o pune peste video).
Cadrele care nu se schimbă se scriu o singură dată, cu durata lor: ~60 de PNG-uri pe reclamă, sub o secundă.
"""
from pathlib import Path

import librosa
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from config import FONT, FPS, H, SUNET, W

FONT_MARE = "/System/Library/Fonts/Supplemental/Arial Black.ttf"
ALB, ACCENT = (255, 255, 255), (255, 46, 126)        # magenta din kitul aplicației (theme.css --accent)
INTRARE = 0.22                                       # secunde: cât durează zoom-ul de intrare al unui cuvânt
IESIRE = 0.08                                        # secunde: stingerea la schimbarea textului

TEXTE = {
    "A": {"carlig": "Ai fost aici?", "numaratoare": True, "drop": "SARI!",
          "fraze": ["Tot festivalul\n*sare*", "într-o *singură*\nsecundă", "Ne vedem\nla *festival*"]},
    "B": {"carlig": "Energia asta\nnu se explică", "numaratoare": True, "drop": "MAI TARE",
          "fraze": ["Din fața\n*scenei*", "fiecare *beat*,\nfiecare om", "Ne vedem\nla *festival*"]},
    "C": {"carlig": "Vara asta\nse trăiește", "numaratoare": False, "drop": "AICI",
          "fraze": ["cu *prietenii*", "până la\n*răsărit*", "Ne vedem\nla *festival*"]},
}
# variantele construite ca povești pe teme (povesti.py)
POVESTI = {
    "A": {"carlig": "Când pică drop-ul…", "numaratoare": True, "drop": "SARI!",
          "fraze": ["tot festivalul\n*sare*", "într-o *singură*\nsecundă", "Ne vedem\nla *festival*"]},
    "B": {"carlig": "Scena și publicul", "numaratoare": True, "drop": "ACUM",
          "fraze": ["în aceeași\n*secundă*", "fiecare *beat*", "Ne vedem\nla *festival*"]},
    "C": {"carlig": "Din zori…", "numaratoare": False, "drop": "NOAPTEA",
          "fraze": ["până la\n*ultimul drop*", "cu *prietenii*", "Ne vedem\nla *festival*"]},
}


def _drop(durate: list[float], niveluri: list[float] | None, live: bool) -> float | None:
    """Secunda drop-ului: intrarea piesei după sunetul live sau primul salt mare de energie (ca tranzitii.plan)."""
    t, granite = 0.0, []
    for d in durate[:-1]:
        t += d
        granite.append(t)
    if live and granite:
        return granite[0]
    if not niveluri:
        return None
    for i, g in enumerate(granite, start=1):
        if niveluri[i] - niveluri[i - 1] > SUNET["urcare"]:
            return g
    return None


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


def plan(durate: list[float], beats, niveluri: list[float] | None, varianta: str, t_fin: float,
         live: bool = False, poveste: bool = False, drop: float | None = None) -> list[dict]:
    """[{a, b, text, tip, aparitii}]: `aparitii` = secunda la care intră fiecare cuvânt (pentru `carlig`).
    `drop`: secunda drop-ului, dacă e știută (drop_din_sunet); altfel din tăieturi și niveluri."""
    t = (POVESTI if poveste else TEXTE).get(varianta) or TEXTE["A"]
    bat = [float(b) for b in beats if 0 <= b < t_fin]
    beat_s = (bat[-1] - bat[0]) / (len(bat) - 1) if len(bat) > 1 else 0.5
    if drop is None or live:
        drop = _drop(durate, niveluri, live)
    if drop is not None and drop > t_fin - 3:
        drop = None
    out, carlig_pus = [], False

    def carlig(a: float, b: float):
        cuv = t["carlig"].split()
        pas = max(beat_s, min(2 * beat_s, (b - a - beat_s) / max(1, len(cuv))))   # un cuvânt la 1–2 beat-uri
        ap = [a + k * pas for k in range(len(cuv))]
        out.append({"a": a, "b": b, "text": t["carlig"], "tip": "carlig", "aparitii": ap})

    if drop is not None:
        inainte = [b for b in bat if b < drop - 0.05]
        nr = inainte[-3:] if t["numaratoare"] and len(inainte) >= 3 and not live else []
        inceput_nr = nr[0] if nr else drop
        if not live and inceput_nr >= 1.6:                       # e loc de cârlig înainte de numărătoare
            carlig(0.0, inceput_nr)
            carlig_pus = True
        for k, a in enumerate(nr):
            out.append({"a": a, "b": nr[k + 1] if k + 1 < len(nr) else drop, "text": str(3 - k), "tip": "numar"})
        sf_drop = min(drop + 2 * beat_s, t_fin)
        out.append({"a": drop, "b": sf_drop, "text": t["drop"], "tip": "drop"})
        rest = sf_drop
    else:
        rest = 0.0
    if not carlig_pus and not live:
        lung = min(4 * beat_s + 0.4, (t_fin - rest) * 0.35)
        carlig(rest, rest + lung)
        rest += lung
    # frazele: părți egale din ce a rămas, cu granițele mutate pe beat
    fraze = t["fraze"]
    if t_fin - rest < 1.2 * len(fraze):
        fraze = fraze[-max(1, int((t_fin - rest) // 1.2)):]
    granite = [rest + (t_fin - rest) * k / len(fraze) for k in range(len(fraze) + 1)]
    for k in range(1, len(fraze)):
        aproape = [b for b in bat if abs(b - granite[k]) < beat_s]
        if aproape:
            granite[k] = min(aproape, key=lambda b: abs(b - granite[k]))
    for k, fr in enumerate(fraze):
        out.append({"a": granite[k], "b": granite[k + 1], "text": fr, "tip": "fraza"})
    return [x for x in out if x["b"] - x["a"] > 0.05]


# ── desen ────────────────────────────────────────────────────────────────────────────────────────────────────────
STIL = {   # tip: (font, mărime, y ca parte din înălțime, culoare)
    "carlig": (FONT, 62, 0.64, ALB),
    "fraza": (FONT, 66, 0.64, ALB),
    "numar": (FONT_MARE, 260, 0.46, ALB),
    "drop": (FONT_MARE, 150, 0.46, ACCENT),
}
_fonturi: dict = {}
_placi: dict = {}


def _font(cale: str, marime: int):
    if (cale, marime) not in _fonturi:
        try:
            _fonturi[cale, marime] = ImageFont.truetype(cale, marime)
        except OSError:
            _fonturi[cale, marime] = ImageFont.truetype(FONT, marime)
    return _fonturi[cale, marime]


def _placa(cuvant: str, font, culoare) -> Image.Image:
    """Un cuvânt alb/magenta, cu contur negru și umbră, decupat la marginile lui."""
    cheie = (cuvant, id(font), culoare)
    if cheie not in _placi:
        contur = max(4, font.size // 16)
        st, _, dr, _ = font.getbbox(cuvant, stroke_width=contur)
        urcare, coborare = font.getmetrics()             # înălțime fixă pe font: toate cuvintele pe aceeași linie
        img = Image.new("RGBA", (dr - st + 8, urcare + coborare + 2 * contur + 8), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.text((-st + 4, contur + 6), cuvant, font=font, fill=(0, 0, 0, 140), stroke_width=contur, stroke_fill=(0, 0, 0, 140))
        d.text((-st + 2, contur), cuvant, font=font, fill=culoare, stroke_width=contur, stroke_fill=(0, 0, 0, 235))
        _placi[cheie] = img
    return _placi[cheie]


def _asezare(text: str, tip: str) -> list[tuple[Image.Image, float, float]]:
    """Cuvintele, cu centrul fiecăruia pe ecran: [(placa, cx, cy)]. Rândurile prea late se rup și textul se micșorează."""
    cale, marime, y_rel, culoare = STIL[tip]
    while True:
        font = _font(cale, marime)
        spatiu = font.getlength(" ") * 0.6           # conturul ocupă deja o parte din spațiu
        randuri = []
        for rand in text.split("\n"):
            curent, lat = [], 0.0
            for cuv in rand.split():
                curat = cuv.strip("*")
                p = _placa(curat, font, ACCENT if "*" in cuv or culoare == ACCENT else ALB)
                if curent and lat + spatiu + p.width > W - 80:
                    randuri.append(curent)
                    curent, lat = [], 0.0
                curent.append(p)
                lat += (spatiu if len(curent) > 1 else 0) + p.width
            if curent:
                randuri.append(curent)
        lat_max = max(sum(p.width for p in r) + spatiu * (len(r) - 1) for r in randuri)
        if lat_max <= W - 60 or marime <= 30:
            break
        marime = int(marime * 0.88)
    inalt = marime * 1.12
    y = H * y_rel - inalt * (len(randuri) - 1) / 2
    out = []
    for r in randuri:
        lat = sum(p.width for p in r) + spatiu * (len(r) - 1)
        x = (W - lat) / 2
        for p in r:
            out.append((p, x + p.width / 2, y))
            x += p.width + spatiu
        y += inalt
    return out


def _accent_pe_mai_multe(text: str) -> str:
    """`*ultimul drop*` → fiecare cuvânt dintre steluțe primește steluțele lui."""
    out, in_accent = [], False
    for rand in text.split("\n"):
        cuvinte = []
        for cuv in rand.split():
            incepe, termina = cuv.startswith("*"), cuv.endswith("*") and len(cuv) > 1
            if incepe or in_accent:
                cuvinte.append(f"*{cuv.strip('*')}*")
            else:
                cuvinte.append(cuv)
            in_accent = (in_accent or incepe) and not termina
        out.append(" ".join(cuvinte))
    return "\n".join(out)


def _iesire_inapoi(u: float) -> float:
    """Ușor peste țintă, apoi înapoi (ease-out-back): de la 0 la 1."""
    c = 1.7
    return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2


def _stare(x: dict, t: float) -> tuple:
    """Ce se vede din textul `x` la secunda `t`: (pentru fiecare cuvânt) scara și opacitatea, rotunjite."""
    n = len(x["_cuv"])
    ap = x.get("aparitii") or [x["a"]] * n
    stingere = max(0.0, min(1.0, (x["b"] - t) / IESIRE))
    stare = []
    for k in range(n):
        u = (t - ap[min(k, len(ap) - 1)]) / INTRARE
        if u < 0:
            stare.append((0, 0))
            continue
        u = min(1.0, u)
        if x["tip"] == "drop":
            scara = 1.7 - 0.7 * _iesire_inapoi(u)
        elif x["tip"] == "numar":
            scara = 1.5 - 0.5 * _iesire_inapoi(u)
        else:
            scara = 1.35 - 0.35 * _iesire_inapoi(u)
        stare.append((round(scara, 2), round(min(1.0, u * 2.5) * stingere, 2)))
    return tuple(stare)


def _deseneaza(x: dict, stare: tuple, t: float) -> Image.Image:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    tremur = 0
    if x["tip"] == "drop" and t - x["a"] < 0.25:                       # cutremur scurt pe drop
        tremur = int(10 * (1 - (t - x["a"]) / 0.25)) * (1 if int(t * FPS) % 2 else -1)
    for (p, cx, cy), (scara, alfa) in zip(x["_cuv"], stare):
        if alfa <= 0:
            continue
        q = p if scara == 1 else p.resize((max(1, int(p.width * scara)), max(1, int(p.height * scara))), Image.BILINEAR)
        if alfa < 1:
            a = q.getchannel("A").point(lambda v: int(v * alfa))
            q = q.copy()
            q.putalpha(a)
        img.alpha_composite(q, (int(cx - q.width / 2) + tremur, int(cy - q.height / 2)))
    return img


def randeaza(texte: list[dict], folder: Path, t_fin: float) -> Path:
    """Scrie PNG-urile în `folder` și întoarce lista ffconcat (o intrare pe stare, cu durata ei)."""
    folder.mkdir(parents=True, exist_ok=True)
    for x in texte:
        x["_cuv"] = _asezare(_accent_pe_mai_multe(x["text"]), x["tip"])
    gol = folder / "gol.png"
    Image.new("RGBA", (W, H), (0, 0, 0, 0)).save(gol)
    intrari, n_fin = [], round(t_fin * FPS)
    for n in range(n_fin):
        t = n / FPS
        x = next((x for x in texte if x["a"] <= t < x["b"]), None)
        cheie = (id(x), _stare(x, t)) if x else None
        if x and x["tip"] == "drop" and t - x["a"] < 0.25:
            cheie = (cheie, n)                                         # cadrele cu cutremur sunt toate diferite
        if intrari and intrari[-1][0] == cheie:
            intrari[-1][2] += 1
            continue
        if x is None:
            f = gol
        else:
            f = folder / f"{len(intrari):04d}.png"
            _deseneaza(x, _stare(x, t), t).save(f, compress_level=1)
        intrari.append([cheie, f, 1])
    lista = folder / "text.ffconcat"
    rand = ["ffconcat version 1.0"]
    for _, f, k in intrari:
        rand += [f"file '{f.resolve()}'", f"duration {k / FPS:.6f}"]
    rand.append(f"file '{(intrari[-1][1] if intrari else gol).resolve()}'")    # ultima imagine, ca durata să conteze
    lista.write_text("\n".join(rand) + "\n")
    return lista
