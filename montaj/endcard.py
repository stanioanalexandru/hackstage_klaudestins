"""Cadrul de final: „filmat de @handle” peste ultimele secunde (ffmpeg n-are drawtext, folosim Pillow)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from config import FONT, H, W


def _font(marime):
    try:
        return ImageFont.truetype(FONT, marime)
    except OSError:
        return ImageFont.load_default(marime)


def deseneaza(handles: list[str], iesire: Path, eticheta: str = "montaj automat · PULSE") -> Path:
    unice = list(dict.fromkeys(h if h.startswith("@") else f"@{h}" for h in handles if h))
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # bandă întunecată jos, ca textul să se citească peste orice imagine
    banda_h = 300
    for y in range(banda_h):
        alfa = int(200 * min(1, y / 120))
        d.line([(0, H - banda_h + y), (W, H - banda_h + y)], fill=(0, 0, 0, alfa))

    mare, mic = _font(42), _font(26)
    latime = W - 80
    linii, curent = [], "filmat de"
    for i, h in enumerate(unice):
        incercare = f"{curent} {h}," if curent else f"{h},"
        if d.textlength(incercare.rstrip(","), font=mare) <= latime:
            curent = incercare
            continue
        linii.append(curent.rstrip(","))
        curent = f"{h},"
        if len(linii) == 2:                      # maximum 3 rânduri, restul „+N”
            rest = len(unice) - i
            curent = f"+{rest}" if rest > 0 else ""
            break
    if curent:
        linii.append(curent.rstrip(","))
    y = H - 90 - 56 * len(linii)
    for linie in linii:
        w = d.textlength(linie, font=mare)
        d.text(((W - w) / 2, y), linie, font=mare, fill="white")
        y += 56
    w = d.textlength(eticheta, font=mic)
    d.text(((W - w) / 2, H - 70), eticheta, font=mic, fill=(255, 255, 255, 190))

    iesire.parent.mkdir(parents=True, exist_ok=True)
    img.save(iesire)
    return iesire
