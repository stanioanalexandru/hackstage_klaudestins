"""Cadrul de final: „filmat de @handle” peste ultimele secunde (ffmpeg n-are drawtext, folosim Pillow)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from config import FONT, H, W


def _font(marime):
    try:
        return ImageFont.truetype(FONT, marime)
    except OSError:
        return ImageFont.load_default(marime)


def deseneaza(handles: list[str], iesire: Path, eticheta: str = "montaj automat · PULSE",
              logo: Path | None = None) -> Path:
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
    linii, curent = [], "filmat de" if unice else ""   # filmări ale festivalului fără @handle: doar eticheta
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
    if logo:
        # logo-ul sponsorului, centrat deasupra textului, cu o umbră ușoară ca să se vadă pe orice fundal
        lg = Image.open(logo).convert("RGBA")
        lg.thumbnail((W * 0.55, 170))
        x, y_logo = (W - lg.width) // 2, H - 90 - 56 * len(linii) - lg.height - 40
        umbra = Image.new("RGBA", (lg.width + 40, lg.height + 40), (0, 0, 0, 0))
        ImageDraw.Draw(umbra).rounded_rectangle([0, 0, umbra.width - 1, umbra.height - 1], 24, fill=(0, 0, 0, 110))
        img.alpha_composite(umbra, (x - 20, y_logo - 20))
        img.alpha_composite(lg, (x, y_logo))
    w = d.textlength(eticheta, font=mic)
    d.text(((W - w) / 2, H - 70), eticheta, font=mic, fill=(255, 255, 255, 190))

    iesire.parent.mkdir(parents=True, exist_ok=True)
    img.save(iesire)
    return iesire


def text_ecran(text: str, iesire: Path, y_rel: float = 0.64, marime: int = 50) -> Path:
    """Textul scurt de pe ecran, ca în TikTok-urile festivalului: alb, bold, contur negru subțire."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    f = _font(marime)
    linii = text.split("\n")
    y = int(H * y_rel) - len(linii) * (marime + 10) // 2
    for linie in linii:
        w = d.textlength(linie, font=f)
        d.text(((W - w) / 2 + 2, y + 4), linie, font=f, fill=(0, 0, 0, 150), stroke_width=4,
               stroke_fill=(0, 0, 0, 150))                                                  # umbră
        d.text(((W - w) / 2, y), linie, font=f, fill="white", stroke_width=4, stroke_fill=(0, 0, 0, 230))
        y += marime + 10
    iesire.parent.mkdir(parents=True, exist_ok=True)
    img.save(iesire)
    return iesire
