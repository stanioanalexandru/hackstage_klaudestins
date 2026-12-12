"""PULSE · revizie vizuală a momentelor alese: scrie media-local/revizie.html.

python analiza/revizie.py <clip_id...>     # sau: --ultimele N
Echipa se uită la momente cu ochii ei; scriptul nu deschide și nu trimite cadre nicăieri.
"""
import argparse, html, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from worker import client, ROOT

COLS = "id,source,zone,e_score,duration_s,moments,proxy_url,is_test,status"


def main():
    ap = argparse.ArgumentParser(description="HTML cu primele 5 momente ale clipurilor, pentru verificat din ochi.")
    ap.add_argument("ids", nargs="*"); ap.add_argument("--ultimele", type=int, help="ultimele N clipuri ready")
    ap.add_argument("--out", default=os.path.join(ROOT, "media-local", "revizie.html"))
    a = ap.parse_args()
    sb = client()
    if a.ultimele:
        rows = sb.table("clips").select(COLS).eq("status", "ready").order("created_at", desc=True).limit(a.ultimele).execute().data
    elif a.ids:
        rows = sb.table("clips").select(COLS).in_("id", a.ids).execute().data
    else:
        ap.error("dă clip_id-uri sau --ultimele N")
    parts = ["<meta charset=utf-8><title>Revizie PULSE</title><style>body{font:14px sans-serif;background:#111;color:#eee;padding:12px}"
             ".m{display:inline-block;margin:6px;vertical-align:top}video{width:180px;display:block}</style>"]
    for r in rows:
        parts.append(f"<h3>{r['id'][:8]} · {r['source']} · {r['zone']} · e_score {r['e_score']} · {r['duration_s']} s"
                     f"{' · TEST' if r['is_test'] else ''}</h3>")
        for i, m in enumerate((r["moments"] or [])[:5], 1):
            parts.append(f"<div class=m><video controls muted preload=metadata src='{html.escape(r['proxy_url'] or '')}#t={m['start_s']},{m['end_s']}'></video>"
                         f"#{i} {html.escape(m['emotion'])} · {m['score']} · {m['start_s']}-{m['end_s']} s</div>")
        print(f"{r['id']} e={r['e_score']} " + " | ".join(f"{m['start_s']}-{m['end_s']} {m['emotion']} {m['score']}" for m in r["moments"] or []))
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        f.write("\n".join(parts))
    print("scris", a.out)
    if len(rows) == 1 and rows[0]["proxy_url"]:  # tabelul per secundă (fără imagini): analiza rulează pe proxy-ul public
        import tempfile, urllib.request
        from analyze import per_second_signals
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "p.mp4"); urllib.request.urlretrieve(rows[0]["proxy_url"], p)
            s = per_second_signals(p)
        print("sec  motion sound rise quality score")
        for i in range(len(s["score"])):
            print(f"{i:3d}  {s['motion'][i]:.2f}   {s['sound'][i]:.2f}  {s['rise'][i]:.2f}  {s['quality'][i]:.2f}   {s['score'][i]:.2f}")


if __name__ == "__main__":
    main()
