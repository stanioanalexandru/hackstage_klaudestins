"""Setări comune pentru montaj."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "media-local"          # ignorat de git
CLIPURI = MEDIA / "clipuri"
PIESE = MEDIA / "piese"
RECLAME = MEDIA / "reclame"
MOMENTE_JSON = CLIPURI / "momente.json"
PIESE_JSON = PIESE / "piese.json"

# Video final: 9:16, H.264, 30 fps
W, H, FPS = 720, 1280, 30
DURATA = 15.0                         # secunde
VOLUM_PIESA = 1.0
VOLUM_PUBLIC = 0.2
DURATA_FINAL = 2.0                    # cât stă cadrul de final pe ecran (logo, mențiune AI, handle-uri)
HANDLE_IN_RECLAMA = False             # „filmat de @handle” la final; False = reclama rămâne curată

# Valori fixe din contract (PLAN.md)
ZONE = ["main_stage", "cafenea", "distractie", "plaja", "camping"]
EMOTII = ["explozie", "energie", "atmosfera"]
VARIANTE = {"A": "explozie", "B": "energie", "C": "atmosfera"}
MAX_PE_ZONA = 2

FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FESTIVAL = os.environ.get("PULSE_FESTIVAL", "NIBIRU")    # numele de pe ecran, după cârlig și pe pastila de la final

# Stilul „TikTok de festival”, după referințele organizatorilor (vezi README):
# început rapid pe fiecare beat, zoom lent, culori calde și saturate, text scurt pe ecran, -14 LUFS.
STIL = {
    "ritm": [1, 1, 1, 1] + [2] * 6,          # beat-uri pe tăietură la început; apoi câte o măsură (4)
    # cu textele premium (carlige.py): primul cadru ține artistul până la drop, apoi tăieturi rapide pe fiecare beat
    "ritm_drop": [1] * 8 + [2] * 4,
    "tinere": (2.6, 6.5, 3.6),               # drop-ul acceptat ca sfârșit al primului cadru (s); fără drop: ~3,6 s
    "zoom": 0.07,                            # cât crește/scade cadrul pe durata unei tăieturi
    "culoare": ("eq=contrast=1.08:saturation=1.25:gamma=0.98,"
                "colorbalance=rs=0.04:gs=0.01:bs=-0.05:rm=0.03:bm=-0.03,vignette=PI/6"),
    "lufs": -14,
}
TEXT_VARIANTE = {
    "A": "Când pică drop-ul\nși tot festivalul sare",
    "B": "Energia din fața scenei,\nfilmată de voi",
    "C": "Vara asta\nse trăiește aici",
}

# Potrivirea clipurilor cu piesa (selectie.potriveste, miscare.pe_beat)
POTRIVIRE = {
    "pondere": 0.7,                          # cât contează apropierea de piesă; restul e scorul din analiză
    "repetare": 0.15,                        # penalizare: clip folosit deja în reclamă sau moment din altă variantă
    "tip": {"multime": 0.15, "distractie": 0.1},    # scena.py: publicul și distracția au prioritate pe părțile puternice
    "eticheta": {"explozie": 1.0, "energie": 0.65, "atmosfera": 0.15},
}

# Coloana sonoră (sunet.py)
SUNET = {
    "live": 5.0,                             # cât ține, cam, sunetul din telefon la început; se termină pe refren dacă e în clip
    "volum_live": 0.8,                       # sunetul din telefon față de piesă, ca intrarea piesei să se simtă
    "bas": 0.7,                              # bas în plus la intrarea piesei și la drop-uri (0 = deloc)
    "lovitura": 1.2,                         # lovitura joasă de la intrări (0 = deloc)
    "urcare": 0.35,                          # cât trebuie să urce piesa între două segmente ca să fie drop
}
