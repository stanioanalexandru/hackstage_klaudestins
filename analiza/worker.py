"""PULSE · worker: clipurile `uploaded` -> proxy + thumbnail în `media`, scor și momente -> `ready`.

python analiza/worker.py          # buclă, verifică la 3 s
python analiza/worker.py --once   # golește coada o dată și iese
Cere în .env din rădăcina repo-ului: SUPABASE_URL, SUPABASE_SECRET_KEY (sau vechiul SUPABASE_SERVICE_ROLE_KEY).
"""
import argparse, os, sys, tempfile, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import analyze, make_proxy, thumbnail

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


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


def process(sb, clip):
    cid, t0 = clip["id"], time.time()
    with tempfile.TemporaryDirectory() as d:
        raw = os.path.join(d, "raw" + (os.path.splitext(clip["raw_path"])[1] or ".mp4"))
        with open(raw, "wb") as f:
            f.write(sb.storage.from_("uploads").download(clip["raw_path"]))
        t1 = time.time()
        proxy = make_proxy(raw, os.path.join(d, "proxy.mp4"))
        t2 = time.time()
        res = analyze(proxy)
        jpg = thumbnail(proxy, os.path.join(d, "thumb.jpg"), min(res["moments"][0]["start_s"] + 1, res["duration_s"] / 2))
        t3 = time.time()
        proxy_url = upload(sb, proxy, f"clips/{cid}.mp4", "video/mp4")
        thumb_url = upload(sb, jpg, f"clips/{cid}.jpg", "image/jpeg")
    sb.table("clips").update({**res, "proxy_url": proxy_url, "thumb_url": thumb_url, "status": "ready"}).eq("id", cid).execute()
    print(f"[ready] {cid} e={res['e_score']} {res['moments'][0]['emotion']} | download {t1 - t0:.1f}s, proxy {t2 - t1:.1f}s, "
          f"analiză {t3 - t2:.1f}s, upload {time.time() - t3:.1f}s, total {time.time() - t0:.1f}s", flush=True)


def run_queue(sb):
    clips = sb.table("clips").select("id,raw_path").eq("status", "uploaded").order("created_at").limit(20).execute().data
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


def main():
    ap = argparse.ArgumentParser(description="Analizează clipurile `uploaded` din Supabase și le pune `ready`.")
    ap.add_argument("--once", action="store_true", help="procesează coada o dată și iese")
    args = ap.parse_args()
    sb = client()
    # shortcut: un singur worker; rândurile rămase `processing` (worker oprit la jumătate) se reiau. Cu mai mulți workeri, resetează doar rândurile vechi.
    sb.table("clips").update({"status": "uploaded"}).eq("status", "processing").execute()
    print("worker pornit", flush=True)
    while True:
        try:
            n = run_queue(sb)
        except Exception:
            traceback.print_exc()  # rețea/DB căzute: reîncercăm la următorul tur
            n = 0
        if args.once and not n:
            break
        if not n:
            time.sleep(3)


if __name__ == "__main__":
    main()
