"""PULSE · worker: clipurile `uploaded` -> proxy + thumbnail în `media`, scor și momente -> `ready`.

python analiza/worker.py          # buclă, verifică la 3 s
python analiza/worker.py --once   # golește coada o dată și iese
Pe lângă coadă: poarta de calitate (`clips.quality`) și loturile din /admin/ads: o filmare de lot mai lungă de 33 s
se taie în bucăți de 30 s, iar când tot lotul e analizat se creează job-ul de montaj (doar dacă are destule momente bune).
Cere în .env din rădăcina repo-ului: SUPABASE_URL, SUPABASE_SECRET_KEY (sau vechiul SUPABASE_SERVICE_ROLE_KEY).
"""
import argparse, os, sys, tempfile, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import analyze, make_proxy, thumbnail, MAX_S

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLIP_COLS = "id,raw_path,batch_id,source,handle,zone,consent,is_test"
MIN_GOOD_MOMENTS = 4   # lot cu mai puține momente bune: nu facem reclame (montajul ar repeta aceleași cadre)


def client():
    from dotenv import load_dotenv
    from supabase import create_client
    load_dotenv(os.path.join(ROOT, ".env"))
    key = os.environ.get("SUPABASE_SECRET_KEY") or os.environ["SUPABASE_SERVICE_ROLE_KEY"]  # cheia nouă sb_secret_, altfel cea veche
    return create_client(os.environ["SUPABASE_URL"], key)


def upload(sb, local, dst, ctype):
    with open(local, "rb") as f:
        sb.storage.from_("media").upload(dst, f.read(), {"content-type": ctype, "upsert": "true"})
    return sb.storage.from_("media").get_public_url(dst).rstrip("?")


def update_clip(sb, cid, row):
    """Scrie rândul; dacă migrarea cu `quality` nu e încă rulată, scrie fără ea (worker-ul nu pică din cauza asta)."""
    try:
        sb.table("clips").update(row).eq("id", cid).execute()
    except Exception as e:
        if "quality" not in str(e) or "quality" not in row:
            raise
        sb.table("clips").update({k: v for k, v in row.items() if k != "quality"}).eq("id", cid).execute()


def split_long(sb, clip, raw):
    """Lot din /admin/ads: o filmare peste 33 s devine bucăți de 30 s (ca `importa.py camera`), fiecare un clip nou în
    același lot. Rândul original rămâne ascuns, cu quality.reasons = [{"code": "split", "n": N}]. True dacă a tăiat."""
    from importa import cut, dur  # importa importă worker: import local, fără ciclu la pornire
    if dur(raw) <= MAX_S + 3:
        return False
    with tempfile.TemporaryDirectory() as d:
        pieces = cut(raw, d)
        base = os.path.splitext(clip["raw_path"])[0]
        rows = []
        for i, p in enumerate(pieces):
            path = f"{base}_p{i:02d}.mp4"
            with open(p, "rb") as f:
                sb.storage.from_("uploads").upload(path, f.read(), {"content-type": "video/mp4", "upsert": "true"})
            rows.append({k: clip.get(k) for k in ("source", "handle", "zone", "consent", "is_test", "batch_id")}
                        | {"code": None, "raw_path": path, "status": "uploaded"})
    if rows:
        sb.table("clips").insert(rows).execute()
    update_clip(sb, clip["id"], {"status": "failed", "hidden": True,
                                 "quality": {"ok": False, "reasons": [{"code": "split", "n": len(rows)}], "warnings": []}})
    print(f"[split] {clip['id']} -> {len(rows)} bucăți de max {MAX_S} s", flush=True)
    return True


def process(sb, clip):
    cid, t0 = clip["id"], time.time()
    with tempfile.TemporaryDirectory() as d:
        raw = os.path.join(d, "raw" + (os.path.splitext(clip["raw_path"])[1] or ".mp4"))
        with open(raw, "wb") as f:
            f.write(sb.storage.from_("uploads").download(clip["raw_path"]))
        if clip.get("batch_id") and split_long(sb, clip, raw):
            return
        t1 = time.time()
        proxy = make_proxy(raw, os.path.join(d, "proxy.mp4"))
        t2 = time.time()
        res = analyze(proxy)
        jpg = thumbnail(proxy, os.path.join(d, "thumb.jpg"), min(res["moments"][0]["start_s"] + 1, res["duration_s"] / 2))
        t3 = time.time()
        proxy_url = upload(sb, proxy, f"clips/{cid}.mp4", "video/mp4")
        thumb_url = upload(sb, jpg, f"clips/{cid}.jpg", "image/jpeg")
    update_clip(sb, cid, {**res, "proxy_url": proxy_url, "thumb_url": thumb_url, "status": "ready"})
    q = res["quality"]
    verdict = "bun" if q["ok"] else "respins: " + ", ".join(r["code"] for r in q["reasons"])
    print(f"[ready] {cid} e={res['e_score']} {res['moments'][0]['emotion']} ({verdict}) | download {t1 - t0:.1f}s, proxy {t2 - t1:.1f}s, "
          f"analiză {t3 - t2:.1f}s, upload {time.time() - t3:.1f}s, total {time.time() - t0:.1f}s", flush=True)


def run_queue(sb):
    q = lambda cols: sb.table("clips").select(cols).eq("status", "uploaded").order("created_at").limit(20).execute().data
    try:
        clips = q(CLIP_COLS)
    except Exception as e:  # migrarea cu batch_id nu e rulată încă
        if "batch_id" not in str(e):
            raise
        clips = q(CLIP_COLS.replace(",batch_id", ""))
    for clip in clips:
        # revendicare atomică: doar dacă e încă `uploaded` (alt worker poate să-l fi luat)
        if not sb.table("clips").update({"status": "processing"}).eq("id", clip["id"]).eq("status", "uploaded").execute().data:
            continue
        try:
            process(sb, clip)
        except Exception:
            print(f"[failed] {clip['id']}\n{traceback.format_exc()}", file=sys.stderr, flush=True)
            try:
                sb.table("clips").update({"status": "failed"}).eq("id", clip["id"]).execute()
            except Exception:
                traceback.print_exc()
    return len(clips)


def finish_batches(sb):
    """Loturile `analyzing` fără clipuri în lucru: cu destule momente bune -> job de montaj (status `queued`),
    altfel `failed` cu motivul. Revendicare atomică pe status, iar indexul unic pe jobs.batch_id oprește dublurile."""
    for b in sb.table("batches").select("*").eq("status", "analyzing").execute().data:
        clips = sb.table("clips").select("status,hidden,quality,moments").eq("batch_id", b["id"]).execute().data
        if any(c["status"] in ("uploaded", "processing") for c in clips):
            continue
        good = [c for c in clips if c["status"] == "ready" and not c["hidden"] and (c["quality"] or {}).get("ok", True)]
        n = sum(len(c["moments"] or []) for c in good)
        if n < MIN_GOOD_MOMENTS:
            err = (f"Only {n} good moments in {len(good)} usable clips; an ad needs at least {MIN_GOOD_MOMENTS}. "
                   "Upload more footage.")
            sb.table("batches").update({"status": "failed", "error": err}).eq("id", b["id"]).eq("status", "analyzing").execute()
            print(f"[lot] {b['id']} respins: {n} momente bune", flush=True)
            continue
        if not sb.table("batches").update({"status": "queued"}).eq("id", b["id"]).eq("status", "analyzing").execute().data:
            continue
        try:
            sb.table("jobs").insert({"song_id": b["song_id"], "batch_id": b["id"], "ads_count": b.get("ads_count") or 3}).execute()
            print(f"[lot] {b['id']} -> job de montaj ({len(good)} clipuri bune, {n} momente)", flush=True)
        except Exception as e:
            sb.table("batches").update({"status": "failed", "error": f"Could not start the edit: {e}"[:500]}).eq("id", b["id"]).execute()


def main():
    ap = argparse.ArgumentParser(description="Analizează clipurile `uploaded` din Supabase și le pune `ready`.")
    ap.add_argument("--once", action="store_true", help="procesează coada o dată și iese")
    args = ap.parse_args()
    sb = client()
    # shortcut: un singur worker; rândurile rămase `processing` (worker oprit la jumătate) se reiau. Cu mai mulți workeri, resetează doar rândurile vechi.
    sb.table("clips").update({"status": "uploaded"}).eq("status", "processing").execute()
    print("worker pornit", flush=True)
    batches_on = True
    while True:
        try:
            n = run_queue(sb)
        except Exception:
            traceback.print_exc()  # rețea/DB căzute: reîncercăm la următorul tur
            n = 0
        if batches_on:
            try:
                finish_batches(sb)
            except Exception as e:
                if "batches" in str(e) and ("does not exist" in str(e) or "PGRST205" in str(e)):
                    batches_on = False  # migrarea 20261212_1520 nu e rulată: worker-ul merge mai departe fără loturi
                    print("loturile (/admin/ads) sunt oprite: lipsește tabelul batches", flush=True)
                else:
                    traceback.print_exc()
        if args.once and not n:
            break
        if not n:
            time.sleep(3)


if __name__ == "__main__":
    main()
