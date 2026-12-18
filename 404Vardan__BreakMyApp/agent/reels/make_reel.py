"""Make a 16:9 or 9:16 reel for one bug.

  title card (1.2 s) -> the real frames from the verified replay, captioned with the action that
  was happening (from the trace's own timeline) -> the bug screenshot outlined in red -> end card.

Frames come from the Playwright trace saved when the bug was proven. Nothing is re-created or
animated. API-only bugs have no screen, so they show the real request and answer instead.
"""
from __future__ import annotations

import io
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FPS = 10
SIZES = {"16x9": (1280, 720), "9x16": (720, 1280)}
INK, PAPER, HAZARD, RED, DIM = (10, 10, 10), (242, 240, 230), (255, 212, 0), (255, 46, 46), (140, 140, 130)
FONT_DIRS = ["C:/Windows/Fonts", "/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/truetype/liberation",
             "/usr/share/fonts/truetype/freefont", "/usr/share/fonts"]
FONT_NAMES = {"bold": ["bahnschrift.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf", "FreeSansBold.ttf"],
              "regular": ["arial.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf", "FreeSans.ttf"],
              "mono": ["consola.ttf", "DejaVuSansMono.ttf", "LiberationMono-Regular.ttf", "FreeMono.ttf"]}
SEV_COLOUR = {"critical": RED, "high": RED, "medium": HAZARD, "low": DIM}


def font(kind: str, size: int) -> ImageFont.FreeTypeFont:
    for d in FONT_DIRS:
        for name in FONT_NAMES[kind]:
            for path in Path(d).rglob(name) if Path(d).is_dir() and d.startswith("/usr") else [Path(d) / name]:
                if path.exists():
                    return ImageFont.truetype(str(path), size)
    return ImageFont.load_default(size)


def wrap(draw: ImageDraw.ImageDraw, text: str, f, width: int) -> list[str]:
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=f) <= width or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    return lines + ([line] if line else [])


# ------------------------------------------------------------------ frames and captions from the trace

def _caption(event: dict) -> str | None:
    method, p = event.get("method") or event.get("apiName", ""), event.get("params") or {}
    sel = p.get("selector", "")
    name = re.search(r'(?:label|name)="([^"]+)"', sel)
    target = name.group(1) if name else None
    if method == "goto":
        return f"Open {re.sub(r'^https?://[^/]+', '', p.get('url', '')) or '/'}"
    if method == "fill" and target:
        value = str(p.get("value", ""))
        shown = value if len(value) <= 24 else f"{len(value):,} characters"
        return f'Type "{shown}" into "{target}"'
    if method in ("click", "dblclick") and target:
        return f'{"Double-click" if method == "dblclick" else "Click"} "{target}"'
    if method == "fetch" or method == "fetchResponse":
        return None
    return None


def trace_frames(trace: Path) -> list[tuple[bytes, str]]:
    """(jpeg, caption) for every screencast frame in the trace, in order."""
    if not trace or not trace.exists():
        return []
    with zipfile.ZipFile(trace) as z:
        names = sorted((n for n in z.namelist() if n.startswith("screencast/") and n.endswith(".jpeg")),
                       key=lambda n: int(re.search(r"-(\d+)\.jpeg$", n).group(1)))
        events = [json.loads(line) for name in z.namelist() if name.endswith(".trace")
                  for line in z.read(name).decode("utf-8", "replace").splitlines() if line.strip()]
        actions = sorted(((e.get("startTime", 0), c) for e in events if e.get("type") == "before"
                          and (c := _caption(e))), key=lambda a: a[0])
        stamps = sorted(e.get("timestamp", 0) for e in events if e.get("type") == "screencast-frame")
        out = []
        for i, name in enumerate(names):
            t = stamps[i] if i < len(stamps) else None
            caption = next((c for at, c in reversed(actions) if t is not None and at <= t), actions[0][1] if actions else "")
            out.append((z.read(name), caption))
    return out


# ------------------------------------------------------------------ drawing

def card(size, bug: dict, end: bool = False) -> Image.Image:
    w, h = size
    img = Image.new("RGB", size, INK)
    d = ImageDraw.Draw(img)
    pad = int(w * 0.07)
    for x in range(-h, w, 36):                    # hazard tape along the top
        d.polygon([(x, 0), (x + 18, 0), (x + 18 + 14, 14), (x + 14, 14)], fill=HAZARD)
    sev = bug.get("severity", "high")
    small, big = font("mono", max(18, w // 48)), font("bold", max(40, int(w / (13 if w > h else 10))))
    y = int(h * (0.22 if w > h else 0.3))
    if not end:
        d.text((pad, y), f"{bug.get('bug_no') or bug['id']}  ·  {sev.upper()}", font=small, fill=SEV_COLOUR.get(sev, RED))
        y += int(small.size * 2.2)
        for line in wrap(d, bug["title"], big, w - 2 * pad)[:4]:
            d.text((pad, y), line, font=big, fill=PAPER)
            y += int(big.size * 1.12)
    else:
        d.text((pad, y), f"PROVEN · BROKE {bug.get('reproduced', '2/2')} TIMES IN FRESH BROWSERS", font=small, fill=RED)
        y += int(small.size * 2.2)
        body = font("bold", max(30, w // 26))
        for line in wrap(d, bug.get("impact") or bug.get("actual", ""), body, w - 2 * pad)[:5]:
            d.text((pad, y), line, font=body, fill=PAPER)
            y += int(body.size * 1.2)
    brand = font("bold", max(22, w // 40))
    d.text((pad, h - pad - brand.size), "BREAK", font=brand, fill=PAPER)
    d.text((pad + d.textlength("BREAK", font=brand), h - pad - brand.size), "MY", font=brand, fill=HAZARD)
    d.text((pad + d.textlength("BREAKMY", font=brand), h - pad - brand.size), "APP", font=brand, fill=PAPER)
    return img


def framed(size, shot: Image.Image, caption: str, tag: str, alert: bool = False) -> Image.Image:
    w, h = size
    img = Image.new("RGB", size, INK)
    d = ImageDraw.Draw(img)
    cap_font, tag_font = font("bold", max(26, w // 34)), font("mono", max(16, w // 60))
    cap_lines = wrap(d, caption, cap_font, w - 80)[:3]
    cap_h = 40 + len(cap_lines) * int(cap_font.size * 1.25)
    area = (w - 48, h - cap_h - 64)
    s = shot.copy()
    s.thumbnail(area)
    x, y = (w - s.width) // 2, 24 + (area[1] - s.height) // 2
    img.paste(s, (x, y))
    d.rectangle([x - 3, y - 3, x + s.width + 2, y + s.height + 2], outline=RED if alert else (60, 60, 56), width=5 if alert else 2)
    d.text((24, h - cap_h - 28), tag, font=tag_font, fill=RED if alert else HAZARD)
    cy = h - cap_h
    for line in cap_lines:
        d.text((40, cy), line, font=cap_font, fill=PAPER)
        cy += int(cap_font.size * 1.25)
    return img


def text_panel(size, heading: str, body: str) -> Image.Image:
    w, h = size
    img = Image.new("RGB", size, (20, 20, 18))
    d = ImageDraw.Draw(img)
    mono, head = font("mono", max(16, w // 52)), font("bold", max(24, w // 34))
    d.text((40, 40), heading, font=head, fill=HAZARD)
    y = 40 + int(head.size * 1.8)
    for raw in body.splitlines()[:30]:
        for line in wrap(d, raw, mono, w - 80) or [""]:
            if y > h - 60:
                break
            d.text((40, y), line, font=mono, fill=PAPER)
            y += int(mono.size * 1.4)
    return img


# ------------------------------------------------------------------ encoding

def make_reel(bug: dict, bug_dir: Path, out: Path, fmt: str = "16x9") -> Path:
    """bug: the bug record (title, severity, steps, evidence ...). Returns the MP4 path."""
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg isn't installed, so reels can't be made here")
    size = SIZES[fmt]
    shots: list[tuple[Image.Image, int]] = [(card(size, bug), int(FPS * 1.4))]
    frames = trace_frames(bug_dir / "trace.zip")
    if len(frames) > 60:                          # keep the reel short: sample evenly
        step = len(frames) / 60
        frames = [frames[int(i * step)] for i in range(60)]
    total = len(frames)
    for i, (jpeg, caption) in enumerate(frames):
        hold = 4 if i == 0 or caption != frames[i - 1][1] else 2
        shots.append((framed(size, Image.open(io.BytesIO(jpeg)).convert("RGB"), caption or "Replaying the steps",
                             f"REPLAY · {i + 1}/{total}"), hold))
    shot_path = bug_dir / "screenshot.png"
    if shot_path.exists():
        shots.append((framed(size, Image.open(shot_path).convert("RGB"), bug.get("actual", ""), "THE BUG", alert=True),
                      int(FPS * 3)))
    elif not frames:
        calls = (bug.get("evidence") or {}).get("network") or []
        body = "\n".join(f"{c['method']} {c['path']}  →  HTTP {c['status']}" for c in calls) or "\n".join(bug.get("steps", []))
        shots.append((text_panel(size, "What was sent", body), int(FPS * 3)))
        shots.append((text_panel(size, "What came back", bug.get("actual", "")), int(FPS * 3)))
    shots.append((card(size, bug, end=True), int(FPS * 2.5)))

    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        n = 0
        for img, hold in shots:
            path = Path(tmp) / f"s{len(str(n)) and n:05d}.png"
            img.save(path)
            for _ in range(hold):
                link = Path(tmp) / f"{n:05d}.png"
                shutil.copyfile(path, link)
                n += 1
        cmd = ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(Path(tmp) / "%05d.png"),
               "-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
               "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", str(out)]
        subprocess.run(cmd, check=True, timeout=180)
    return out
