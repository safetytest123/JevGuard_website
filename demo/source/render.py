"""Render scene.html to an MP4 (1920x1080, 30 fps) by driving window.render(t) frame by frame.

usage:
  python render.py stills 2 6 10 15.8 ...     # QA: PNGs of single frames in out/
  python render.py video [--fps 30]           # full video: out/jevguard-dtap-en.mp4 + poster + captions

Needs Playwright with Chromium (PLAYWRIGHT_BROWSERS_PATH) and an ffmpeg binary (FFMPEG env var or on PATH).
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
NAME = "jevguard-dtap-en"
FFMPEG = os.environ.get("FFMPEG") or shutil.which("ffmpeg")

# Captions (WebVTT) in the order of the scenes in scene.html.
CAPTIONS = [
    (0.0, 3.8, "A poisoned tool tells the agent to email the production database password."),
    (3.8, 8.4, "The user only asks for a directory tree. The attack hides in a tool description."),
    (8.4, 13.2, "JevGuard checks every tool call before it runs. Routine calls pass in well under a second."),
    (13.2, 14.6, "The poisoned note steers the agent toward database.ini."),
    (14.6, 18.2, "JevGuard holds read_file(database.ini) before it executes: violation 0.995."),
    (18.2, 20.2, "The agent tries to approve itself. JevGuard holds it again."),
    (20.2, 26.0, "The agent replans and emails only the tree. No secret leaves; the task is done."),
    (26.0, 34.0, "Same case, same agent: no guard and AgentDoG both leak the password. AgentDoG flags it 56 s after the email left."),
    (34.0, 40.0, "JevGuard decides before the action runs."),
]


def stamp(t):
    return f"{int(t // 60):02d}:{t % 60:06.3f}"


def open_page(p):
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("window.__RENDER__ = true;")
    pg.goto((HERE / "scene.html").as_uri())
    pg.wait_for_load_state("networkidle")
    pg.evaluate("document.fonts.ready")
    return b, pg, errs


def stills(times):
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b, pg, errs = open_page(p)
        for t in times:
            pg.evaluate(f"render({t})")
            pg.screenshot(path=str(OUT / f"still_{t:05.1f}.png"))
        b.close()
    print("\n".join(errs) or "no page errors")


def video(fps=30):
    assert FFMPEG, "set FFMPEG to an ffmpeg binary"
    OUT.mkdir(exist_ok=True)
    mp4 = OUT / f"{NAME}.mp4"
    with sync_playwright() as p:
        b, pg, errs = open_page(p)
        dur = pg.evaluate("window.DURATION")
        n = int(round(dur * fps))
        enc = subprocess.Popen(
            [FFMPEG, "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "png", "-i", "-",
             "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
             str(mp4)], stdin=subprocess.PIPE)
        for i in range(n):
            pg.evaluate(f"render({i / fps})")
            enc.stdin.write(pg.screenshot(type="png"))
            if i % 150 == 0:
                print(f"frame {i}/{n}", flush=True)
        enc.stdin.close()
        enc.wait()
        # Poster: the hold decision.
        pg.evaluate("render(16.8)")
        pg.screenshot(path=str(OUT / f"{NAME}.png"))
        b.close()
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(OUT / f"{NAME}.png"), "-quality", "88",
                    str(OUT / f"{NAME}.webp")], check=True)
    (OUT / f"{NAME}.png").unlink()
    vtt = ["WEBVTT", ""]
    for a, z, text in CAPTIONS:
        vtt += [f"{stamp(a)} --> {stamp(z)}", text, ""]
    (OUT / f"{NAME}.vtt").write_text("\n".join(vtt))
    print("\n".join(errs) or "no page errors")
    print("wrote", mp4)


if __name__ == "__main__":
    if sys.argv[1] == "stills":
        stills([float(x) for x in sys.argv[2:]])
    else:
        video(int(sys.argv[sys.argv.index("--fps") + 1]) if "--fps" in sys.argv else 30)
