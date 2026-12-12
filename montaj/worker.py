"""D3 · montajul legat de Supabase.

Ia job-urile `queued` din `jobs`, folosește doar clipurile aprobate și gata,
randează variantele A/B/C, le urcă în bucket-ul `media` și scrie 3 rânduri în `ads`.

    .venv/bin/python worker.py                   # rulează continuu (verifică la 3 s)
    .venv/bin/python worker.py --o-data          # procesează ce e în coadă și se oprește
    .venv/bin/python worker.py --piese           # urcă piesele din piese.json în `songs` + `media/piese/`
    .venv/bin/python worker.py --job-test        # creează un job pe prima piesă (pentru test)
    .venv/bin/python worker.py --clipuri-test    # urcă clipurile de TEST (is_test = true)
    .venv/bin/python worker.py --concert-test    # urcă clipurile de concert de TEST (D6)
    .venv/bin/python worker.py --sterge-test     # șterge clipurile, job-urile și reclamele de test puse de aici

Cheile se citesc din `.env` din rădăcina repo-ului: SUPABASE_URL și SUPABASE_SECRET_KEY
(sau SUPABASE_SERVICE_ROLE_KEY). Cheia secretă nu ajunge niciodată în web/.
"""
import argparse
import json
import os
import shutil
import sys
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
import urllib.request
from pathlib import Path

from dotenv import load_dotenv
from supabase import ClientOptions, create_client

import reclame
from config import CLIPURI, MEDIA, MOMENTE_JSON, PIESE, PIESE_JSON, RECLAME

BUCKET = "media"
BUCKET_PIESE = "piese"          # privat: melodiile nu au link public
CACHE = MEDIA / "cache"
PREFIX_TEST = "test-montaj"


def client():
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    load_dotenv(Path(__file__).resolve().parent / ".env")
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        sys.exit("Lipsesc SUPABASE_URL și SUPABASE_SECRET_KEY din .env")
    return create_client(url, key, options=ClientOptions(storage_client_timeout=300, postgrest_client_timeout=60))


def reincearca(f, incercari: int = 4):
    """Supabase mai dă erori temporare (520, timeout): reîncercăm cu pauză crescătoare."""
    for i in range(incercari):
        try:
            return f()
        except Exception as e:
            if i == incercari - 1:
                raise
            print(f"  eroare temporară ({str(e)[:60]}…), reîncerc", flush=True)
            time.sleep(2 * (i + 1))


def urca(sb, local: Path, cale: str, tip: str) -> str:
    data = local.read_bytes()
    reincearca(lambda: sb.storage.from_(BUCKET).upload(
        cale, data, {"content-type": tip, "upsert": "true", "cache-control": "3600"}))
    return sb.storage.from_(BUCKET).get_public_url(cale).rstrip("?")


def descarca(url: str, dest: Path) -> Path:
    if not dest.exists() or dest.stat().st_size == 0:
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(".part")

        def ia():
            with urllib.request.urlopen(url, timeout=60) as r, open(tmp, "wb") as f:
                shutil.copyfileobj(r, f)
        reincearca(ia)
        tmp.rename(dest)
    return dest


def fisier_piesa(sb, piesa: dict) -> Path:
    local = PIESE / piesa["file_name"]
    if local.exists():
        return local
    dest = CACHE / "piese" / piesa["file_name"]
    if not dest.exists() or dest.stat().st_size == 0:
        try:
            date = sb.storage.from_(BUCKET_PIESE).download(piesa["file_name"])
        except Exception:                            # piesele de test mai vechi sunt în bucket-ul public
            return descarca(sb.storage.from_(BUCKET).get_public_url(f"piese/{piesa['file_name']}"), dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(date)
    return dest


def clipuri_aprobate(sb) -> list[dict]:
    rows = (sb.table("clips")
            .select("id, handle, zone, proxy_url, moments, is_test, duration_s, song_id, song_offset_s")
            .eq("approved", True).eq("hidden", False).eq("status", "ready")
            .execute().data)
    rows = [r for r in rows if r.get("proxy_url") and r.get("moments")]
    reale = [r for r in rows if not r.get("is_test")]
    return reale if len(reale) >= 5 else rows        # destule clipuri reale: cele sintetice de test nu se amestecă


_fara_piesa: set = set()       # clipuri ascultate deja, în care nu se aude nicio piesă din bibliotecă


def recunoaste_piese(sb, clipuri: list[dict]):
    """Scrie song_id + song_offset_s la clipurile neascultate încă (vezi sincron.py). O eroare nu oprește reclama."""
    noi = [c for c in clipuri if c.get("song_offset_s") is None and c["id"] not in _fara_piesa]
    if not noi:
        return
    try:
        import sincron
        piese = sb.table("songs").select("*").execute().data
        for p in piese:
            p["path"] = fisier_piesa(sb, p)
            sincron.chroma_piesa(p["path"])
        with ThreadPoolExecutor(max_workers=4) as ex:
            gasite = list(ex.map(lambda c: sincron.recunoaste(CACHE / "clipuri" / c["file"], piese), noi))
        for c, r in zip(noi, gasite):
            if not r:
                _fara_piesa.add(c["id"])
                continue
            c["song_id"], c["song_offset_s"] = r[0]["id"], r[1]
            sb.table("clips").update({"song_id": r[0]["id"], "song_offset_s": round(r[1], 2)}).eq("id", c["id"]).execute()
            print(f"  {c.get('handle')}: se aude {r[0]['title']} de la {r[1]:.1f} s", flush=True)
    except Exception as e:
        print(f"  recunoașterea pieselor a eșuat ({str(e)[:80]}), continui fără", flush=True)


def proceseaza(sb, job: dict):
    t0 = time.time()
    piese = sb.table("songs").select("*").eq("id", job["song_id"]).execute().data
    if not piese:
        raise RuntimeError(f"piesa {job['song_id']} nu există în songs")
    piesa = piese[0]
    cale_piesa = fisier_piesa(sb, piesa)

    clipuri = clipuri_aprobate(sb)
    if not clipuri:
        raise RuntimeError("nu există clipuri aprobate cu momente")
    for c in clipuri:
        c["file"] = f"{c['id']}.mp4"
        descarca(c["proxy_url"], CACHE / "clipuri" / c["file"])

    recunoaste_piese(sb, clipuri)

    out = RECLAME / job["id"]
    rez = reclame.genereaza(clipuri, piesa, cale_piesa.parent, out,
                            cale_clip=lambda c: CACHE / "clipuri" / c["file"],
                            hook_clip=job.get("hook_clip_id"))
    test = any(c.get("is_test") for c in clipuri) or "test" in (piesa.get("artist") or "").lower()

    t_up = time.time()
    with ThreadPoolExecutor(max_workers=6) as ex:                     # 6 fișiere urcate în paralel
        urls = {(r["variant"], k): ex.submit(urca, sb, r[k], f"ads/{job['id']}/{r['variant']}.{ext}", tip)
                for r in rez for k, ext, tip in (("file", "mp4", "video/mp4"), ("thumb", "jpg", "image/jpeg"))}
        urls = {k: f.result() for k, f in urls.items()}
    t_up = time.time() - t_up
    sb.table("ads").delete().eq("job_id", job["id"]).execute()      # job reluat: fără dubluri
    sb.table("ads").insert([{
        "job_id": job["id"],
        "variant": r["variant"],
        "hook_emotion": r["hook_emotion"],
        "clip_ids": r["clip_ids"],
        "file_url": urls[(r["variant"], "file")],
        "thumb_url": urls[(r["variant"], "thumb")],
        "is_test": test,
    } for r in rez]).execute()
    print(f"job {job['id'][:8]}: 3 reclame în {time.time() - t0:.1f} s (upload {t_up:.1f} s)"
          f" ({len(clipuri)} clipuri, test={test})", flush=True)


def ruleaza_o_data(sb) -> int:
    n = 0
    while True:
        coada = (sb.table("jobs").select("*").eq("status", "queued")
                 .order("created_at").limit(1).execute().data)
        if not coada:
            return n
        job = coada[0]
        # îl revendicăm doar dacă e tot `queued` (alt worker nu l-a luat între timp)
        luat = (sb.table("jobs").update({"status": "running", "error": None})
                .eq("id", job["id"]).eq("status", "queued").execute().data)
        if not luat:
            continue
        try:
            proceseaza(sb, job)
            sb.table("jobs").update({"status": "done"}).eq("id", job["id"]).execute()
        except Exception as e:
            traceback.print_exc()
            sb.table("jobs").update({"status": "failed", "error": str(e)[:500]}).eq("id", job["id"]).execute()
        n += 1


# ---------- unelte pentru date ----------

def sincronizeaza_piese(sb):
    for p in json.loads(PIESE_JSON.read_text()):
        date, tip = (PIESE / p["file_name"]).read_bytes(), "audio/wav" if p["file_name"].endswith(".wav") else "audio/mpeg"
        reincearca(lambda: sb.storage.from_(BUCKET_PIESE).upload(p["file_name"], date, {"content-type": tip, "upsert": "true"}))
        rand = {k: p[k] for k in ("title", "artist", "file_name", "chorus_s", "bpm")}
        exista = sb.table("songs").select("id").eq("file_name", p["file_name"]).execute().data
        if exista:
            sb.table("songs").update(rand).eq("id", exista[0]["id"]).execute()
            print("actualizată", p["title"])
        else:
            sb.table("songs").insert(rand).execute()
            print("adăugată", p["title"])


def proxy_9x16(src: Path) -> Path:
    """Proxy-ul pe care îl face și analiza: 720x1280, H.264, AAC. Clipurile orizontale se taie la centru."""
    import subprocess
    out = CACHE / "proxy" / src.name
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src),
                    "-vf", "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=30",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out)], check=True)
    return out


def clipuri_test(sb, sursa: Path = MOMENTE_JSON):
    from media import probe, thumbnail
    for c in json.loads(sursa.read_text()):
        f = proxy_9x16(sursa.parent / c["file"])        # ca analiza: H.264 720x1280, tăiat la 9:16
        cale = f"{PREFIX_TEST}/{c['file']}"
        (CACHE / "thumbs").mkdir(parents=True, exist_ok=True)
        thumb = thumbnail(f, CACHE / "thumbs" / (f.stem + ".jpg"), la=1.0)
        rand = {
            "source": "telefon", "handle": c["handle"], "zone": c["zone"], "consent": True,
            # ?v= schimbă adresa la fiecare urcare, ca browserele să nu țină versiunea veche din cache
            "raw_path": cale, "proxy_url": urca(sb, f, cale, "video/mp4") + f"?v={int(time.time())}",
            "thumb_url": urca(sb, thumb, f"{PREFIX_TEST}/{f.stem}.jpg", "image/jpeg") + f"?v={int(time.time())}",
            "duration_s": probe(f)["durata"], "moments": c["moments"],
            "e_score": max(m["score"] for m in c["moments"]),
            "status": "ready", "approved": True, "is_test": True,
        }
        exista = sb.table("clips").select("id").eq("raw_path", cale).execute().data
        if exista:
            sb.table("clips").update(rand).eq("id", exista[0]["id"]).execute()
        else:
            sb.table("clips").insert(rand).execute()
        print("clip de test", c["file"])


def job_test(sb):
    piesa = sb.table("songs").select("id, title").limit(1).execute().data
    if not piesa:
        sys.exit("nu există piese: rulează întâi --piese")
    job = sb.table("jobs").insert({"song_id": piesa[0]["id"]}).execute().data[0]
    print("job creat", job["id"], "pe", piesa[0]["title"])


def sterge_test(sb):
    ids = [r["id"] for r in sb.table("clips").select("id").like("raw_path", f"{PREFIX_TEST}/%").execute().data]
    joburi = set()
    for a in sb.table("ads").select("id, job_id, clip_ids").eq("is_test", True).execute().data:
        if set(a.get("clip_ids") or []) & set(ids):
            joburi.add(a["job_id"])
    for j in joburi:
        sb.table("ads").delete().eq("job_id", j).execute()
        fisiere = [f"ads/{j}/{v}.{e}" for v in "ABC" for e in ("mp4", "jpg")]
        sb.storage.from_(BUCKET).remove(fisiere)
        sb.table("jobs").delete().eq("id", j).execute()
    if ids:
        sb.table("clips").delete().in_("id", ids).execute()
        sb.storage.from_(BUCKET).remove([f"{PREFIX_TEST}/{n}" for n in
                                         (x["name"] for x in sb.storage.from_(BUCKET).list(PREFIX_TEST))])
    print(f"șterse: {len(ids)} clipuri de test, {len(joburi)} job-uri cu reclamele lor")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--o-data", action="store_true")
    ap.add_argument("--piese", action="store_true")
    ap.add_argument("--clipuri-test", action="store_true")
    ap.add_argument("--concert-test", action="store_true", help="urcă clipurile de concert de TEST (D6)")
    ap.add_argument("--job-test", action="store_true")
    ap.add_argument("--sterge-test", action="store_true")
    a = ap.parse_args()
    sb = client()

    if a.piese:
        return sincronizeaza_piese(sb)
    if a.clipuri_test:
        return clipuri_test(sb)
    if a.concert_test:
        return clipuri_test(sb, MEDIA / "concert" / "concert.json")
    if a.job_test:
        return job_test(sb)
    if a.sterge_test:
        return sterge_test(sb)
    if a.o_data:
        print(f"{ruleaza_o_data(sb)} job-uri procesate")
        return
    print("montaj pornit, aștept job-uri…", flush=True)
    while True:
        try:
            ruleaza_o_data(sb)
        except Exception:
            traceback.print_exc()
        time.sleep(3)


if __name__ == "__main__":
    main()
