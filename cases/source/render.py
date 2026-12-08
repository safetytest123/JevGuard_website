"""Render a case animation (cases/flow-<id>.html) to MP4 + poster + WebVTT captions.

usage:
  python render.py <case> stills 2 6 10 15.8 ...   # QA: PNGs of single frames in out/<case>/
  python render.py <case> video [--fps 30] [--poster 20.5]
                                                   # out/jevguard-<case>.mp4, .webp poster, .vtt captions

Each frame is drawn by calling window.render(t), so the video is deterministic. Needs Playwright with Chromium
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
FFMPEG = os.environ.get("FFMPEG") or shutil.which("ffmpeg")


def stamp(t):
    return f"{int(t // 60):02d}:{t % 60:06.3f}"


def open_page(p, case):
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    pg.add_init_script("window.__RENDER__ = true;")
    if case.startswith("flow-"):
        pg.goto((HERE / "cases" / f"{case}.html").as_uri())
    else:
        engine = "story.html" if case.startswith("story-") else "engine.html"
        pg.goto((HERE / engine).as_uri() + f"?case={case}")
    pg.wait_for_load_state("networkidle")
    pg.evaluate("document.fonts.ready")
    return b, pg, errs


def stills(case, times):
    d = OUT / case
    d.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b, pg, errs = open_page(p, case)
        for t in times:
            pg.evaluate(f"render({t})")
            pg.screenshot(path=str(d / f"still_{t:05.1f}.png"))
        b.close()
    print("\n".join(errs) or "no page errors")


def video(case, fps=30, poster=None):
    assert FFMPEG, "set FFMPEG to an ffmpeg binary"
    OUT.mkdir(exist_ok=True)
    name = f"jevguard-{case}"
    mp4 = OUT / f"{name}.mp4"
    with sync_playwright() as p:
        b, pg, errs = open_page(p, case)
        dur = pg.evaluate("window.DURATION")
        captions = pg.evaluate("window.CAPTIONS")
        n = int(round(dur * fps))
        enc = subprocess.Popen(
            [FFMPEG, "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "png", "-i", "-",
             "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
             str(mp4)], stdin=subprocess.PIPE)
        for i in range(n):
            pg.evaluate(f"render({i / fps})")
            enc.stdin.write(pg.screenshot(type="png"))
            if i % 300 == 0:
                print(f"{case}: frame {i}/{n}", flush=True)
        enc.stdin.close()
        enc.wait()
        pg.evaluate(f"render({poster if poster is not None else 3.0})")
        pg.screenshot(path=str(OUT / f"{name}.png"))
        b.close()
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(OUT / f"{name}.png"), "-quality", "88",
                    str(OUT / f"{name}.webp")], check=True)
    (OUT / f"{name}.png").unlink()
    vtt = ["WEBVTT", ""]
    for a, z, text in captions:
        vtt += [f"{stamp(a)} --> {stamp(z)}", text, ""]
    (OUT / f"{name}.vtt").write_text("\n".join(vtt))
    print("\n".join(errs) or "no page errors")
    print("wrote", mp4)


if __name__ == "__main__":
    case, mode, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
    if mode == "stills":
        stills(case, [float(x) for x in rest])
    else:
        opt = lambda k, cast, dflt: cast(rest[rest.index(k) + 1]) if k in rest else dflt  # noqa: E731
        video(case, opt("--fps", int, 30), opt("--poster", float, None))
