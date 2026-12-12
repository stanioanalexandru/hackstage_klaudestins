"""Test local pe clipuri sintetice: python analiza/selftest.py  -> OK"""
import json, os, subprocess, sys, tempfile, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import analyze, ffmpeg, frame_motion, make_proxy, thumbnail, tool, SMALL_H, SMALL_W


def probe(path):
    """Prin ffprobe dacă există, altfel din textul `ffmpeg -i`."""
    try:
        out = subprocess.run([tool("ffprobe"), "-v", "error", "-show_streams", "-show_format", "-of", "json", path],
                             capture_output=True, check=True, text=True).stdout
        j = json.loads(out)
        v = next(s for s in j["streams"] if s["codec_type"] == "video")
        return dict(vcodec=v["codec_name"], w=v["width"], h=v["height"], pix=v["pix_fmt"],
                    audio=any(s["codec_type"] == "audio" for s in j["streams"]), dur=float(j["format"]["duration"]))
    except FileNotFoundError:
        import re
        err = subprocess.run([tool("ffmpeg"), "-hide_banner", "-i", path], capture_output=True, text=True).stderr
        w, h = map(int, re.search(r"Video: .*?(\d{3,4})x(\d{3,4})", err).groups())
        hh, mm, ss = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err).groups()
        return dict(vcodec="h264" if "Video: h264" in err else "?", w=w, h=h, pix="yuv420p" if "yuv420p" in err else "?",
                    audio="Audio:" in err, dur=int(hh) * 3600 + int(mm) * 60 + float(ss))


def main():
    # compensarea camerei: aceeași imagine deplasată (camera se mișcă, scena nu) ~ 0 mișcare
    img = (np.random.default_rng(0).random((SMALL_H, SMALL_W)) * 255).astype(np.uint8)
    img = __import__("cv2").GaussianBlur(img, (5, 5), 0)
    shifted = frame_motion(img, np.roll(img, (3, 5), (0, 1)))
    assert shifted < 2.0, f"compensarea camerei nu merge: {shifted:.2f}"

    with tempfile.TemporaryDirectory() as d:
        burst, calm = os.path.join(d, "burst.mp4"), os.path.join(d, "calm.mp4")
        # 35 s orizontal, liniștit; între 10 și 13 s: mișcare + zgomot tare
        # zgomot vizual = mișcare ne-rigidă (ca o mulțime); o translație a întregului cadru ar fi scăzută ca mișcare de cameră
        ffmpeg("-y", "-f", "lavfi", "-i", "smptebars=s=1280x720:r=30:d=35",
               "-f", "lavfi", "-i", "anoisesrc=a=0.01:r=44100:d=35",
               "-filter_complex", "[0]noise=alls=80:allf=t+u:enable='between(t,10,13)'[v];[1]volume=40:enable='between(t,10,13)'[a]",
               "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", burst)
        # 15 s calm, fără pistă audio (testează pista mută adăugată)
        ffmpeg("-y", "-f", "lavfi", "-i", "smptebars=s=1080x1920:r=30:d=15", "-c:v", "libx264", "-preset", "ultrafast", calm)

        res = {}
        for name, src in (("burst", burst), ("calm", calm)):
            t0 = time.time()
            proxy = make_proxy(src, os.path.join(d, f"{name}_proxy.mp4"))
            t1 = time.time()
            res[name] = r = analyze(proxy)
            jpg = thumbnail(proxy, os.path.join(d, f"{name}.jpg"), r["moments"][0]["start_s"])
            p = probe(proxy)
            print(f"{name}: proxy {t1 - t0:.1f} s, analiză {time.time() - t1:.1f} s, {p}")
            print(json.dumps(r, ensure_ascii=False))
            assert (p["vcodec"], p["w"], p["h"], p["pix"]) == ("h264", 720, 1280, "yuv420p"), p
            assert p["audio"] and p["dur"] <= 30.1, p
            assert os.path.getsize(jpg) > 0
            for m in r["moments"]:
                assert set(m) == {"start_s", "end_s", "score", "emotion"} and m["emotion"] in ("explozie", "energie", "atmosfera")
                assert 3 <= m["end_s"] - m["start_s"] <= 5 and 0 <= m["score"] <= 1
            assert [m["score"] for m in r["moments"]] == sorted((m["score"] for m in r["moments"]), reverse=True)

        top = res["burst"]["moments"][0]
        assert top["start_s"] < 13 and top["end_s"] > 10, f"momentul de top nu prinde burst-ul: {top}"
        assert top["emotion"] in ("explozie", "energie"), top
        assert res["calm"]["e_score"] < res["burst"]["e_score"], res
        assert res["calm"]["moments"][0]["emotion"] == "atmosfera", res["calm"]
        # poarta de calitate: primele 6 s neclare -> clipul trece, dar momentele sunt doar după 6 s; negru -> respins
        half, black = os.path.join(d, "half.mp4"), os.path.join(d, "black.mp4")
        ffmpeg("-y", "-f", "lavfi", "-i", "testsrc2=s=720x1280:r=30:d=14", "-vf", "gblur=sigma=14:enable='lt(t,6)'",
               "-c:v", "libx264", "-preset", "ultrafast", half)
        ffmpeg("-y", "-f", "lavfi", "-i", "testsrc2=s=720x1280:r=30:d=8", "-vf", "lutyuv=y=val*0.04",
               "-c:v", "libx264", "-preset", "ultrafast", black)
        rh = analyze(make_proxy(half, os.path.join(d, "half_proxy.mp4")))
        rb = analyze(make_proxy(black, os.path.join(d, "black_proxy.mp4")))
        print("half:", json.dumps(rh["quality"]), [(m["start_s"], m["end_s"]) for m in rh["moments"]])
        print("black:", json.dumps(rb["quality"]))
        assert rh["quality"]["ok"] and all(m["start_s"] >= 6 for m in rh["moments"]), rh
        assert any(w["code"] == "blurry" for w in rh["quality"]["warnings"]), rh["quality"]
        assert not rb["quality"]["ok"] and rb["quality"]["reasons"][0]["code"] == "dark", rb["quality"]
    print("OK")


if __name__ == "__main__":
    main()
