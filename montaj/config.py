"""Setări comune pentru montaj."""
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
DURATA_FINAL = 2.0                    # cât stă „filmat de @handle” pe ecran

# Valori fixe din contract (PLAN.md)
ZONE = ["main_stage", "cafenea", "distractie", "plaja", "camping"]
EMOTII = ["explozie", "energie", "atmosfera"]
VARIANTE = {"A": "explozie", "B": "energie", "C": "atmosfera"}
MAX_PE_ZONA = 2

FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
