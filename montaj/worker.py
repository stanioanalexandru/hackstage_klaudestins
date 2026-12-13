"""D3 · montajul legat de Supabase.

Ia job-urile `queued` din `jobs`, folosește doar clipurile aprobate și gata,
randează variantele A/B/C, le urcă în bucket-ul `media` și scrie 3 rânduri în `ads`.
Ads maker (/admin/ads): un job cu `batch_id` folosește clipurile lotului care au trecut poarta de calitate
(`clips.quality.ok`), fără aprobare manuală. Orice job sare peste clipurile respinse de poartă, iar o reclamă care
pică verificarea de la final (`qa.py`) nu se publică.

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
from collections import Counter
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
import urllib.request
from pathlib import Path

import httpx
from dotenv import load_dotenv
from supabase import ClientOptions, create_client

import judecator
import decizie_live
import piesa_auto
import povesti
import qa
import reclame
from media import probe
from config import CLIPURI, MEDIA, MOMENTE_JSON, PIESE, PIESE_JSON, RECLAME

BUCKET = "media"
BUCKET_PIESE = "piese"          # privat: melodiile nu au link public
CACHE = MEDIA / "cache"
PREFIX_TEST = "test-montaj"
PASTREAZA_ZILE = 3             # reclamă nepublicată (ads.approved = false): se șterge după atâtea zile (ca în admin/AdsMaker.tsx)
CURATENIE_S = 3600             # cât de des caută worker-ul reclame expirate
BONUS_VOT = 0.2                 # cât adaugă clasamentul la scorul unui moment (clipul cu cele mai multe voturi: +0,2)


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
    """Fiecare fișier pe conexiunea lui. Clientul comun pune toate urcările pe o conexiune HTTP/2, folosită din
    mai multe fire: după primul job rămâne stricată și tot ce urmează pică („Server disconnected”, SSL EOF)."""
    data = local.read_bytes()
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

    def trimite():
        with httpx.Client(timeout=300) as c:
            c.post(f"{url}/storage/v1/object/{BUCKET}/{cale}", content=data,
                   headers={"Authorization": f"Bearer {key}", "apikey": key, "content-type": tip,
                            "x-upsert": "true", "cache-control": "max-age=3600"}).raise_for_status()

    reincearca(trimite)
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


def trece_poarta(c: dict) -> bool:
    """`clips.quality` scris de analiza; null = clip analizat înainte de poartă, tratat ca bun."""
    return (c.get("quality") or {}).get("ok", True)


def clipuri_aprobate(sb, batch_id: str | None = None) -> list[dict]:
    """Fără lot: clipurile aprobate din /admin. Cu lot: clipurile lotului (aprobarea e poarta de calitate).
    În ambele cazuri, doar cele care au trecut poarta."""
    q = sb.table("clips").select("id, handle, zone, proxy_url, moments, is_test, duration_s, quality, song_id, song_offset_s")
    q = q.eq("batch_id", batch_id) if batch_id else q.eq("approved", True)
    try:
        rows = q.eq("hidden", False).eq("status", "ready").execute().data
    except Exception as e:  # migrarea cu `quality` nu e rulată încă: ca înainte
        if batch_id or "quality" not in str(e):
            raise
        rows = (sb.table("clips").select("id, handle, zone, proxy_url, moments, is_test, duration_s, song_id, song_offset_s")
                .eq("approved", True).eq("hidden", False).eq("status", "ready").execute().data)
    rows = [r for r in rows if r.get("proxy_url") and r.get("moments") and trece_poarta(r)]
    if batch_id:
        return rows
    reale = [r for r in rows if not r.get("is_test")]
    rows = reale if len(reale) >= 5 else rows        # destule clipuri reale: cele sintetice de test nu se amestecă
    return cu_voturi(sb, rows)


def cu_voturi(sb, rows: list[dict]) -> list[dict]:
    """Clasamentul publicului intră în alegere: fiecare moment primește un bonus după voturile clipului
    (`clip_scores.v`, 0–1: 60% festival, 40% acasă). Bonusul doar se adaugă, deci fără voturi nimic nu se schimbă.
    Variantele rămân diferite: fiecare începe cu alt clip și altă etichetă (selectie.alege, `evita`)."""
    try:
        v = {r["id"]: float(r["v"] or 0) for r in
             sb.table("clip_scores").select("id, v").in_("id", [r["id"] for r in rows]).execute().data}
    except Exception:  # fără view sau fără rețea: ca înainte
        return rows
    for r in rows:
        r["vot"] = v.get(r["id"], 0.0)
        for m in r["moments"]:
            m.setdefault("scor_analiza", m["score"])
            m["score"] = round(m["scor_analiza"] + BONUS_VOT * r["vot"], 3)
        r["moments"].sort(key=lambda m: -m["score"])
    return rows


_fara_piesa: dict = {}         # clip ascultat fără rezultat → piesele cu care a fost comparat


def recunoaste_piese(sb, clipuri: list[dict]):
    """Scrie song_id + song_offset_s la clipurile neascultate încă (vezi sincron.py). O eroare nu oprește reclama."""
    piese = sb.table("songs").select("*").execute().data
    ids = {p["id"] for p in piese}                   # piesă nouă în bază: clipurile nerecunoscute se ascultă din nou
    noi = [c for c in clipuri if c.get("song_offset_s") is None and not ids <= _fara_piesa.get(c["id"], set())]
    if not noi:
        return
    try:
        import sincron
        for p in piese:
            p["path"] = fisier_piesa(sb, p)
            sincron.chroma_piesa(p["path"])
        with ThreadPoolExecutor(max_workers=4) as ex:
            gasite = list(ex.map(lambda c: sincron.recunoaste(CACHE / "clipuri" / c["file"], piese), noi))
        for c, r in zip(noi, gasite):
            if not r:
                _fara_piesa[c["id"]] = ids
                continue
            c["song_id"], c["song_offset_s"] = r[0]["id"], r[1]
            sb.table("clips").update({"song_id": r[0]["id"], "song_offset_s": round(r[1], 2)}).eq("id", c["id"]).execute()
            print(f"  {c.get('handle')}: se aude {r[0]['title']} de la {r[1]:.1f} s", flush=True)
    except Exception as e:
        print(f"  recunoașterea pieselor a eșuat ({str(e)[:80]}), continui fără", flush=True)


def proceseaza(sb, job: dict):
    t0 = time.time()
    piese = sb.table("songs").select("*").execute().data
    piesa = next((p for p in piese if p["id"] == job["song_id"]), None)
    if job["song_id"] and not piesa:
        raise RuntimeError(f"piesa {job['song_id']} nu există în songs")

    clipuri = clipuri_aprobate(sb, job.get("batch_id"))
    if not clipuri:
        raise RuntimeError("nu există clipuri bune în lot" if job.get("batch_id")
                           else "nu există clipuri aprobate cu momente")
    for c in clipuri:
        c["file"] = f"{c['id']}.mp4"
        descarca(c["proxy_url"], CACHE / "clipuri" / c["file"])

    recunoaste_piese(sb, clipuri)
    if not piesa:                                    # Studio pe „Automatic”: piesa vine din clipuri (piesa_auto.py)
        for c in clipuri:
            c["durata"] = probe(CACHE / "clipuri" / c["file"])["durata"]
        folosiri = Counter(j["song_id"] for j in sb.table("jobs").select("song_id").eq("status", "done").execute().data)
        piesa, motiv = piesa_auto.alege(piese, clipuri, folosiri, lambda p: probe(fisier_piesa(sb, p))["durata"], job.get("hook_clip_id"))
        sb.table("jobs").update({"song_id": piesa["id"]}).eq("id", job["id"]).execute()
        print(f"  piesa aleasă automat: {piesa['title']} ({motiv})", flush=True)
    cale_piesa = fisier_piesa(sb, piesa)

    out = RECLAME / job["id"]
    # lot din /admin/ads: judecătorul AI notează momentele (doar cifre, fără imagini) și alege începuturile
    ai = None
    poveste = povesti.se_poate(clipuri)   # clipurile au teme (model local): fiecare variantă e o poveste
    if job.get("batch_id") and not poveste:
        try:
            ai = judecator.judeca(clipuri)
        except Exception:
            traceback.print_exc()   # AI-ul nu oprește niciodată un montaj: rămân regulile
            ai = None
    rez = reclame.genereaza(clipuri, piesa, cale_piesa.parent, out,
                            cale_clip=lambda c: CACHE / "clipuri" / c["file"],
                            hook_clip=job.get("hook_clip_id"),
                            hooks=ai and ai["hooks"],
                            # muzica generată cu AI se declară în reclamă (Art. 9.2); altfel finalul rămâne curat
                            eticheta="montaj automat, ales cu AI · PULSE" if ai or poveste
                            else "muzică generată cu AI · PULSE" if "elevenlabs" in (piesa.get("artist") or "").lower() else None,
                            # câte reclame a cerut omul (1–3) și ce a ținut publicul: decizie_live.py alege câte încep live
                            reclame=job.get("ads_count") or 3, istoric=decizie_live.istoric_din_feed(sb))
    test = any(c.get("is_test") for c in clipuri) or "test" in (piesa.get("artist") or "").lower()

    # poarta de la final: ce pică nu se urcă și nu apare în feed
    picate = {r["variant"]: qa.verifica(str(r["file"])) for r in rez}
    picate = {v: p for v, p in picate.items() if p}
    rez = [r for r in rez if r["variant"] not in picate]
    if picate:
        print("QA: " + "; ".join(f"{v}: {', '.join(p)}" for v, p in picate.items()), flush=True)
    if not rez:
        raise RuntimeError("toate variantele au picat verificarea: "
                           + "; ".join(f"{v}: {', '.join(p)}" for v, p in picate.items()))

    t_up = time.time()
    with ThreadPoolExecutor(max_workers=6) as ex:                     # 6 fișiere urcate în paralel
        urls = {(r["variant"], k): ex.submit(urca, sb, r[k], f"ads/{job['id']}/{r['variant']}.{ext}", tip)
                for r in rez for k, ext, tip in (("file", "mp4", "video/mp4"), ("thumb", "jpg", "image/jpeg"))}
        urls = {k: f.result() for k, f in urls.items()}
    t_up = time.time() - t_up
    sb.table("ads").delete().eq("job_id", job["id"]).execute()      # job reluat: fără dubluri
    randuri = [{
        "job_id": job["id"],
        "variant": r["variant"],
        "hook_emotion": r["hook_emotion"],
        "clip_ids": r["clip_ids"],
        "file_url": urls[(r["variant"], "file")],
        "thumb_url": urls[(r["variant"], "thumb")],
        "is_test": test,
        # nicio reclamă nu intră singură în feed, acolo sunt clipurile oamenilor; echipa o vede în /studio și /admin/ads,
        # iar publicul doar dacă cineva apasă „Approve”
        "approved": False,
    } for r in rez]
    sb.table("ads").insert(randuri).execute()
    print(f"job {job['id'][:8]}: {len(rez)} reclame în {time.time() - t0:.1f} s (upload {t_up:.1f} s)"
          f" ({len(clipuri)} clipuri, test={test})", flush=True)
    plan = ((ai or {}).get("plan") if job.get("batch_id") else None) or {"model": None, "variants": {}}
    if rez:                                          # decizia live, la toate job-urile (din ea învață decizie_live.istoric_din_feed)
        plan["live_decision"] = rez[0].get("decizie_live")
        plan["ads_requested"] = job.get("ads_count") or 3
    for r in rez:
        plan["variants"].setdefault(r["variant"], {})["opening"] = r.get("opening")
    if job.get("batch_id"):
        for r in rez:
            if r.get("plan"):
                p = r["plan"]
                plan["variants"][r["variant"]].update({
                    "by": "story", "story": p["story"], "themes": p["themes"],
                    "why": (f"Story: {p['story']}. " + " → ".join(povesti.NUME.get(t, t) for t in p["themes"])
                            + f". {p['continued_cuts']} of {p['cuts']} cuts carry on the same shot.")})
                plan["model"] = plan.get("model") or "local scene model (MobileCLIP2-S0, no faces)"
            if "by" not in plan["variants"][r["variant"]]:
                plan["variants"][r["variant"]].update({"by": "rule", "why": "Picked by the usual rule."})
            plan["variants"][r["variant"]]["clip_ids"] = r["clip_ids"]
            if r.get("texte"):                       # textele de pe ecran (carlige.py) și cine le-a ales
                plan["variants"][r["variant"]]["copy"] = {k: r["texte"][k] for k in ("carlig", "drop", "indemn", "ales_de")}
        for v, p in picate.items():
            plan["variants"].setdefault(v, {})["failed_check"] = p
    try:
        sb.table("jobs").update({"plan": plan}).eq("id", job["id"]).execute()
    except Exception as e:
        print(f"jobs.plan nu s-a scris (migrarea 20261212_1520?): {e}", flush=True)
    # variantele picate rămân scrise la job, ca /admin/ads să arate de ce lipsesc
    return "; ".join(f"Variant {v} failed the final check: {', '.join(p)}" for v, p in picate.items()) or None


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
            nota = proceseaza(sb, job)
            sb.table("jobs").update({"status": "done", "error": nota}).eq("id", job["id"]).execute()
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


def curata_nepublicate(sb, zile: float = PASTREAZA_ZILE, sterge: bool = True) -> int:
    """Reclamele pe care nu le-a publicat nimeni în `zile` zile: întâi fișierele din media/ads/, apoi rândurile.
    Un job din Studio rămas fără nicio reclamă se șterge și el. O reclamă publicată nu se atinge niciodată."""
    prag = (datetime.now(timezone.utc) - timedelta(days=zile)).isoformat()
    vechi = (sb.table("ads").select("id, job_id, variant").eq("approved", False).lt("created_at", prag)
             .order("created_at").limit(300).execute().data)
    if not sterge:
        print(f"de șters (fără să șterg): {len(vechi)} reclame din {len({a['job_id'] for a in vechi})} job-uri")
        return len(vechi)
    if not vechi:
        return 0
    sb.storage.from_(BUCKET).remove([f"ads/{a['job_id']}/{a['variant']}.{e}" for a in vechi for e in ("mp4", "jpg")])
    sb.table("ads").delete().in_("id", [a["id"] for a in vechi]).execute()
    joburi = list({a["job_id"] for a in vechi})
    ramase = {a["job_id"] for a in sb.table("ads").select("job_id").in_("job_id", joburi).execute().data}
    goale = [j for j in joburi if j not in ramase]
    if goale:
        sb.table("jobs").delete().in_("id", goale).is_("batch_id", "null").execute()
    print(f"șterse {len(vechi)} reclame nepublicate mai vechi de {zile:g} zile ({len(goale)} job-uri goale)", flush=True)
    return len(vechi)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--o-data", action="store_true")
    ap.add_argument("--piese", action="store_true")
    ap.add_argument("--clipuri-test", action="store_true")
    ap.add_argument("--concert-test", action="store_true", help="urcă clipurile de concert de TEST (D6)")
    ap.add_argument("--job-test", action="store_true")
    ap.add_argument("--sterge-test", action="store_true")
    ap.add_argument("--curata", nargs="?", const="sterge", choices=["sterge", "lista"],
                    help=f"șterge reclamele nepublicate mai vechi de {PASTREAZA_ZILE} zile (lista = doar le numără)")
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
    if a.curata:
        return curata_nepublicate(sb, sterge=a.curata == "sterge")
    if a.o_data:
        print(f"{ruleaza_o_data(sb)} job-uri procesate")
        return
    print("montaj pornit, aștept job-uri…", flush=True)
    curatat = 0.0
    while True:
        try:
            ruleaza_o_data(sb)
        except Exception:
            traceback.print_exc()
        if time.time() - curatat > CURATENIE_S:
            curatat = time.time()
            try:
                curata_nepublicate(sb)
            except Exception:
                traceback.print_exc()   # curățenia nu oprește montajul; reîncearcă peste o oră
        time.sleep(3)


if __name__ == "__main__":
    main()
