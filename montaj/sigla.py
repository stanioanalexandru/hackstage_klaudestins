"""Scoate sigla TikTok („♪ TikTok” + @cont) din clipuri, la cererea organizatorilor.

Clipurile descărcate de pe TikTok au sigla albă într-un loc fix: întâi în stânga, apoi, de la jumătate, în dreapta.
Sunt două variante (rândul „♪ TikTok” și nota deasupra cuvântului), la mărimi diferite: căutăm doar cuvântul „TikTok”
(`sigla_tiktok.png`, la 360x640, 5 mărimi) cu corelație normalizată pe 2 cadre/s. O poziție e sigla doar dacă apare
în același loc pe cel puțin 3 cadre și literele chiar sunt albe; altfel clipul rămâne neatins. Cutia o dau pixelii
care rămân albi lângă cuvânt (nota, @cont). Peste ea punem `delogo`, doar cât timp sigla e acolo.
Rezultatul se ține în media-local/cache/sigla/, deci un clip se analizează o singură dată (~0,5 s).
"""
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, label
from scipy.signal import fftconvolve

from config import MEDIA

SW, SH, FPS_CAUTARE = 360, 640, 2
_BAZA = Image.open(Path(__file__).with_name("sigla_tiktok.png")).convert("L")      # cuvântul „TikTok”, 46x17 la 360x640
SCARI = [0.85, 1.0, 1.15, 1.3, 1.45]               # sigla nouă (notă deasupra) e mai mică decât rândul „♪ TikTok”
SABLOANE = [np.asarray(_BAZA.resize((round(46 * k), round(17 * k)), Image.BILINEAR), dtype=np.float32) for k in SCARI]
PRAG, PRAG_ALB, MIN_CADRE = 0.6, 175, 3
CACHE = MEDIA / "cache" / "sigla"


def _cadre(path: Path) -> np.ndarray:
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"fps={FPS_CAUTARE},scale={SW}:{SH}",
                        "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.uint8).reshape(-1, SH, SW).astype(np.float32)


def _ncc(img: np.ndarray, sablon: np.ndarray) -> np.ndarray:
    t = sablon - sablon.mean()
    t /= np.linalg.norm(t)
    k = np.ones_like(sablon)
    num = fftconvolve(img, t[::-1, ::-1], mode="valid")
    s = fftconvolve(img, k, mode="valid")
    s2 = fftconvolve(img * img, k, mode="valid")
    var = s2 - s * s / sablon.size
    out = num / np.sqrt(np.maximum(var, 1.0))
    out[var < 200 * sablon.size] = 0          # zone aproape uniforme: corelația nu înseamnă nimic acolo
    return np.clip(out, -1, 1)


def _cea_mai_buna(img: np.ndarray) -> tuple[float, int, int, int] | None:
    """(scor, x, y, scara) pentru cea mai bună potrivire albă a cuvântului „TikTok”, sau None."""
    best = None
    for j, sab in enumerate(SABLOANE):
        m = _ncc(img, sab)
        y, x = np.unravel_index(int(m.argmax()), m.shape)
        if m[y, x] < PRAG or (best and m[y, x] <= best[0]):
            continue
        h, w = sab.shape
        if np.median(img[y:y + h, x:x + w][sab > 170]) >= PRAG_ALB:
            best = (float(m[y, x]), int(x), int(y), j)
    return best


def _cutie(cadre: np.ndarray, x: int, y: int, j: int) -> tuple[int, int, int, int]:
    """Cutia siglei întregi (notă + cuvânt + @cont) la 360x640: pixelii care rămân albi cât stă sigla acolo."""
    h, w = SABLOANE[j].shape
    stanga = x + w / 2 < SW / 2                       # @cont iese spre interiorul imaginii
    x0 = max(0, int(x - (0.9 if stanga else 1.6) * w))
    x1 = min(SW, int(x + w + (1.6 if stanga else 0.9) * w))
    y0, y1 = max(0, int(y - 4 * h)), min(SH, int(y + 3.5 * h))
    zona = np.percentile(cadre[:, y0:y1, x0:x1], 25, axis=0) >= 165
    zona = binary_dilation(zona, iterations=2)
    lab, _ = label(zona)
    pastrez = set(np.unique(lab[y - y0:y - y0 + h, x - x0:x - x0 + w])) - {0}   # doar ce se leagă de cuvânt...
    for i in range(1, lab.max() + 1):                  # ...sau e la cel mult 2 rânduri de el (nota, @cont)
        ys, xs = np.nonzero(lab == i)
        if i not in pastrez and ys.size and ys.size < 0.5 * zona.size:
            if min(abs(ys.min() + y0 - (y + h)), abs(ys.max() + y0 - y)) <= 2.2 * h and xs.min() + x0 < x + 1.4 * w \
                    and xs.max() + x0 > x - 0.4 * w:
                pastrez.add(i)
    m = np.isin(lab, list(pastrez))
    ys, xs = np.nonzero(m)
    bx0, bx1 = min(xs.min() + x0, x), max(xs.max() + x0, x + w)
    by0, by1 = min(ys.min() + y0, y), max(ys.max() + y0, y + h)
    # Pe fundal deschis (cer) tot ce e lângă siglă pare alb și pe loc: atunci luăm cutia obișnuită a siglei.
    fx0 = x - (0.1 if stanga else 0.3) * w
    fx1 = x + w + (0.3 if stanga else 0.1) * w
    fy0, fy1 = y - 2.1 * h, y + 1.9 * h
    if (bx1 - bx0) * (by1 - by0) > 1.5 * (fx1 - fx0) * (fy1 - fy0):
        bx0, by0, bx1, by1 = int(fx0), int(fy0), int(fx1), int(fy1)
    return bx0 - 3, by0 - 3, bx1 + 3, by1 + 3


def _grupuri(gasite: list) -> list[list]:
    grupuri, folosite = [], set()
    for g0 in gasite:
        if g0 in folosite:
            continue
        grup = [g for g in gasite if abs(g[1] - g0[1]) <= 4 and abs(g[2] - g0[2]) <= 4 and abs(g[3] - g0[3]) <= 1]
        folosite.update(grup)
        if len({g[0] for g in grup}) >= MIN_CADRE:
            grupuri.append(grup)
    return grupuri


def _a_doua_trecere(cadre: np.ndarray, gasite: list) -> list:
    """Clipul e sigur de pe TikTok, dar sigla de pe cealaltă parte nu s-a găsit (alb pe cer deschis): o căutăm acolo
    cu prag mic, la aceeași mărime, în cadrele în care nu e prima. Trebuie să stea pe loc (±2 px) cel puțin 4 cadre."""
    grupuri = _grupuri(gasite)
    if len(grupuri) != 1:
        return []
    g = grupuri[0]
    j = int(np.median([x[3] for x in g]))
    sab = SABLOANE[j]
    h, w = sab.shape
    in_stanga = np.median([x[1] for x in g]) + w / 2 < SW / 2
    ocupate = {x[0] for x in g}
    x0, x1 = (SW // 2, SW) if in_stanga else (0, SW // 2)
    y0, y1 = (int(0.55 * SH), int(0.95 * SH)) if in_stanga else (int(0.3 * SH), int(0.7 * SH))
    cand = []
    for i, img in enumerate(cadre):
        if i in ocupate:
            continue
        m = _ncc(img[y0:y1, x0:x1], sab)
        y, x = np.unravel_index(int(m.argmax()), m.shape)
        if m[y, x] >= 0.2 and np.median(img[y0 + y:y0 + y + h, x0 + x:x0 + x + w][sab > 170]) >= PRAG_ALB:
            cand.append((i, int(x0 + x), int(y0 + y), j))
    for c0 in cand:
        grup = [c for c in cand if abs(c[1] - c0[1]) <= 2 and abs(c[2] - c0[2]) <= 2]
        if len(grup) >= 4:
            return grup
    return []


def detecteaza(path: Path) -> list[dict]:
    """[{t0, t1, x, y, w, h}] în pixelii clipului: zonele de acoperit și cât timp."""
    path = Path(path)
    st = path.stat()
    cheie = hashlib.sha256(f"{path.resolve()}:{st.st_size}:{st.st_mtime_ns}:v5".encode()).hexdigest()[:24]
    f = CACHE / f"{cheie}.json"
    if f.exists():
        return json.loads(f.read_text())

    cadre = _cadre(path)
    gasite = []                                        # (cadru, x, y, scara)
    for i, img in enumerate(cadre):
        b = _cea_mai_buna(img)
        if b:
            gasite.append((i, b[1], b[2], b[3]))

    gasite += _a_doua_trecere(cadre, gasite)
    w0, h0 = _marime(path)
    sx, sy = w0 / SW, h0 / SH
    rez = []
    for grup in _grupuri(gasite):                      # detecțiile care stau în același loc (±4 px), min. 3 cadre
        x, y = int(np.median([g[1] for g in grup])), int(np.median([g[2] for g in grup]))
        j = int(np.median([g[3] for g in grup]))
        a, b = min(g[0] for g in grup), max(g[0] for g in grup)
        bx0, by0, bx1, by1 = _cutie(cadre[a:b + 1], x, y, j)
        x0, y0 = max(2, round(bx0 * sx)), max(2, round(by0 * sy))
        x1, y1 = min(w0 - 3, round(bx1 * sx)), min(h0 - 3, round(by1 * sy))
        rez.append({"t0": round(max(0.0, a / FPS_CAUTARE - 0.5), 2), "t1": round(b / FPS_CAUTARE + 1.0, 2),
                    "x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0})

    CACHE.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(rez))
    return rez


def _marime(path: Path) -> tuple[int, int]:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True, check=True).stdout
    w, h = out.strip().split("\n")[0].split(",")[:2]
    return int(w), int(h)


def filtru(path: Path, start: float, dur: float) -> str:
    """Lanțul `delogo` pentru segmentul [start, start+dur] al clipului (timpul pornește de la 0 în segment), sau ""."""
    try:
        zone = detecteaza(path)
    except Exception as e:                             # o siglă rămasă e mai bine decât o reclamă care nu iese
        print(f"  sigla: nu am putut verifica {Path(path).name} ({str(e)[:60]})", flush=True)
        return ""
    parti = []
    for z in zone:
        a, b = z["t0"] - start, z["t1"] - start
        if b <= 0 or a >= dur + 0.3:
            continue
        parti.append(f"delogo=x={z['x']}:y={z['y']}:w={z['w']}:h={z['h']}"
                     f":enable='between(t,{max(0.0, a):.2f},{b:.2f})'")
    return ",".join(parti) + "," if parti else ""


if __name__ == "__main__":
    import sys
    for p in sys.argv[1:]:
        print(Path(p).name, detecteaza(Path(p)))
