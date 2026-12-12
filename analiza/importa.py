"""PULSE · import de filmări în `clips` (M4 camere, M6 demo) și curățarea lor.

python analiza/importa.py camera filmare.mp4 --zona main_stage [--test] [--asteapta]
python analiza/importa.py demo media-local/demo --zona plaja [--sursa telefon] [--handle @x]
python analiza/importa.py sterge-demo [--da]
Analiza o face `analiza/worker.py` (pornit separat); `demo` îl rulează inline dacă nu e nimeni care să o facă.
"""
import argparse, glob, os, subprocess, sys, tempfile, time, traceback, uuid
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import ffmpeg, tool
from worker import client, process

ZONES = ["main_stage", "cafenea", "distractie", "plaja", "camping"]
VIDEO_EXT = (".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi")
PIECE_S, MIN_PIECE_S = 30, 3


def dur(path):
    r = subprocess.run([os.path.join(os.path.dirname(tool("ffmpeg")), "ffprobe"),
                        "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
                       capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def cut(src, outdir):
    """Bucăți consecutive de cel mult 30 s, recodate, fiecare începe pe keyframe (primul cadru al fișierului nou).
    Tăiere explicită -ss/-t: garantează <= 30 s (muxerul `segment` ieșea la 38 s când keyframe-ul forțat nu cădea la fix)."""
    total, pieces = dur(src), []
    for i in range(int(total // PIECE_S) + 1):
        start = i * PIECE_S
        if total - start < MIN_PIECE_S:
            break  # coada prea scurtă se aruncă
        out = os.path.join(outdir, f"p{i:04d}.mp4")
        ffmpeg("-y", "-ss", str(start), "-i", src, "-t", str(PIECE_S), "-map", "0:v:0", "-map", "0:a:0?",
               "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
               "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2", "-movflags", "+faststart", out)
        if dur(out) >= MIN_PIECE_S:
            pieces.append(out)
    return pieces


def add_clip(sb, local, raw_path, zone, source, handle, is_test):
    with open(local, "rb") as f:
        sb.storage.from_("uploads").upload(raw_path, f.read(), {"content-type": "video/mp4", "upsert": "true"})
    row = {"source": source, "code": None, "handle": handle, "zone": zone,
           "consent": True,  # camere: filmările organizatorilor, acoperite de acordul cu festivalul; demo: date de test
           "raw_path": raw_path, "status": "uploaded", "is_test": is_test}
    return sb.table("clips").insert(row).execute().data[0]["id"]


def wait(sb, ids, timeout=1800):
    t0 = time.time()
    while True:
        rows = sb.table("clips").select("id,status").in_("id", ids).execute().data
        if all(r["status"] in ("ready", "failed") for r in rows) or time.time() - t0 > timeout:
            break
        time.sleep(3)
    n = {s: sum(r["status"] == s for r in rows) for s in ("ready", "failed")}
    print(f"gata în {time.time() - t0:.0f} s: {n['ready']} ready, {n['failed']} failed, {len(rows) - n['ready'] - n['failed']} rămase")
    return rows


def cmd_camera(a):
    sb = client()
    ids = []
    with tempfile.TemporaryDirectory() as d:
        t0 = time.time()
        pieces = cut(a.video, d)
        print(f"{len(pieces)} bucăți tăiate în {time.time() - t0:.0f} s")
        for p in pieces:
            ids.append(add_clip(sb, p, f"camera/{uuid.uuid4()}.mp4", a.zona, "camera", None, a.test))
            print(f"  încărcat {ids[-1]} ({dur(p):.1f} s)")
    print("ids:", " ".join(ids))
    if a.asteapta and ids:
        wait(sb, ids)


def cmd_demo(a):
    sb = client()
    files = sorted(f for f in glob.glob(os.path.join(a.folder, "*")) if f.lower().endswith(VIDEO_EXT))
    if not files:
        sys.exit("niciun video în folder")
    ids = [add_clip(sb, f, f"demo/{uuid.uuid4()}.mp4", a.zona, a.sursa, a.handle, True) for f in files]
    print(f"{len(ids)} clipuri demo încărcate (is_test=true)")
    # analiză inline: simplu, fără să depindem de un worker pornit (revendicare atomică, ca în worker.py)
    for i in ids:
        row = sb.table("clips").select("id,raw_path").eq("id", i).eq("status", "uploaded").execute().data
        if not row or not sb.table("clips").update({"status": "processing"}).eq("id", i).eq("status", "uploaded").execute().data:
            continue  # l-a luat un worker
        try:
            process(sb, row[0])
        except Exception:
            traceback.print_exc()
            sb.table("clips").update({"status": "failed"}).eq("id", i).execute()
    rows = wait(sb, ids)
    ok = [r["id"] for r in rows if r["status"] == "ready"]
    if ok:
        sb.table("clips").update({"approved": True}).in_("id", ok).execute()
    print(f"{len(ok)} aprobate")


def cmd_sterge(a):
    sb = client()
    rows = []
    for pre in ("demo/", "camera/"):
        rows += sb.table("clips").select("id,raw_path").eq("is_test", True).like("raw_path", pre + "%").execute().data
    print(f"{len(rows)} clipuri de șters (is_test=true, raw_path demo/ sau camera/)")
    if not rows:
        return
    if not a.da and input("Ștergi? [d/N] ").strip().lower() not in ("d", "da", "y"):
        return
    sb.storage.from_("uploads").remove([r["raw_path"] for r in rows])
    sb.storage.from_("media").remove([f"clips/{r['id']}.{e}" for r in rows for e in ("mp4", "jpg")])
    for r in rows:
        sb.table("clips").delete().eq("id", r["id"]).execute()
    print("șterse")


def main():
    ap = argparse.ArgumentParser(description="Import de clipuri în Supabase (camere, demo).")
    sp = ap.add_subparsers(dest="cmd", required=True)
    c = sp.add_parser("camera", help="taie o filmare lungă în bucăți de max 30 s și le urcă (source=camera)")
    c.add_argument("video"); c.add_argument("--zona", required=True, choices=ZONES)
    c.add_argument("--test", action="store_true", help="marchează is_test=true")
    c.add_argument("--asteapta", action="store_true", help="așteaptă până workerul le face ready/failed")
    c.set_defaults(f=cmd_camera)
    d = sp.add_parser("demo", help="urcă videourile dintr-un folder ca date de test, le analizează și le aprobă")
    d.add_argument("folder"); d.add_argument("--zona", required=True, choices=ZONES)
    d.add_argument("--sursa", default="telefon", choices=["telefon", "camera"]); d.add_argument("--handle")
    d.set_defaults(f=cmd_demo)
    s = sp.add_parser("sterge-demo", help="șterge clipurile is_test create de acest script (demo/, camera/)")
    s.add_argument("--da", action="store_true", help="fără confirmare"); s.set_defaults(f=cmd_sterge)
    a = ap.parse_args()
    a.f(a)


if __name__ == "__main__":
    main()
