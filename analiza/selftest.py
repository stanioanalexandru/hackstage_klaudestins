"""Test local pe clipuri sintetice: python analiza/selftest.py  -> OK"""
import json, os, subprocess, sys, tempfile, time
import cv2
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
                assert set(m) == {"start_s", "end_s", "score", "emotion", "tags"} and m["emotion"] in ("explozie", "energie", "atmosfera")
                assert isinstance(m["tags"], list) and set(m["tags"]) <= {"maini_sus", "sarituri", "canta"}, m
                assert 3 <= m["end_s"] - m["start_s"] <= 5 and 0 <= m["score"] <= 1
            assert [m["score"] for m in r["moments"]] == sorted((m["score"] for m in r["moments"]), reverse=True)

        top = res["burst"]["moments"][0]
        assert top["start_s"] < 13 and top["end_s"] > 10, f"momentul de top nu prinde burst-ul: {top}"
        assert top["emotion"] in ("explozie", "energie"), top
        assert res["calm"]["e_score"] < res["burst"]["e_score"], res
        assert res["calm"]["moments"][0]["emotion"] == "atmosfera", res["calm"]

        # Analiza v2 (M7): etichete suplimentare în tags
        tex = os.path.join(d, "tex.png")
        rng = np.random.default_rng(1)
        cv2.imwrite(tex, cv2.GaussianBlur((rng.random((700, 1080)) * 255).astype(np.uint8), (9, 9), 0))
        clips = {
            # (a) o bandă texturată care urcă și coboară la 2.5 Hz peste un fundal fix -> sarituri
            "jump": ["-f", "lavfi", "-i", "smptebars=s=1080x1920:r=30:d=8", "-loop", "1", "-framerate", "30", "-i", tex,
                     "-filter_complex", "[0][1]overlay=x=0:y='610+60*sin(2*PI*2.5*t)':shortest=1[v]", "-map", "[v]"],
            # (b) mișcare puternică (zgomot în blocuri mari, ca niște mâini) doar în treimea de sus -> maini_sus
            "hands": ["-f", "lavfi", "-i", "smptebars=s=1080x1920:r=30:d=8",
                      "-filter_complex", "[0]split[a][b];[b]crop=1080:576:0:0,scale=27:14,noise=alls=90:allf=t+u,scale=1080:576:flags=neighbor[n];[a][n]overlay=0:0[v]",
                      "-map", "[v]"],
            # (c) teanc armonic tare de 220 Hz în banda vocii -> canta; zgomot alb la fel de tare -> fără canta
            "sing": ["-f", "lavfi", "-i", "smptebars=s=1080x1920:r=30:d=8", "-f", "lavfi", "-i",
                     "aevalsrc='0.25*sin(2*PI*220*t)+0.18*sin(2*PI*440*t)+0.12*sin(2*PI*660*t)+0.08*sin(2*PI*880*t)"
                     "+0.05*sin(2*PI*1320*t)':s=44100:d=8", "-map", "0:v", "-map", "1:a"],
            "noise": ["-f", "lavfi", "-i", "smptebars=s=1080x1920:r=30:d=8", "-f", "lavfi", "-i",
                      "anoisesrc=a=0.3:r=44100:d=8", "-map", "0:v", "-map", "1:a"],
        }
        for name, args in clips.items():
            src = os.path.join(d, f"{name}.mp4")
            ffmpeg("-y", *args, "-t", "8", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", src)
            t0 = time.time()
            res[name] = r = analyze(make_proxy(src, os.path.join(d, f"{name}_proxy.mp4")))
            print(f"{name}: analiză+proxy {time.time() - t0:.1f} s", json.dumps(r["moments"], ensure_ascii=False))
            assert all(isinstance(m["tags"], list) for m in r["moments"]), r
        top = lambda k: res[k]["moments"][0]["tags"]
        assert "sarituri" in top("jump") and "maini_sus" not in top("jump"), res["jump"]
        assert "maini_sus" in top("hands") and "sarituri" not in top("hands"), res["hands"]
        assert all("canta" in m["tags"] for m in res["sing"]["moments"]), res["sing"]
        assert not any("canta" in m["tags"] for k in ("noise", "burst", "calm", "jump") for m in res[k]["moments"]), res
        assert not any(m["tags"] for m in res["calm"]["moments"]), res["calm"]
    print("OK")


if __name__ == "__main__":
    main()
