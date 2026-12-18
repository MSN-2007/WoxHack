#!/usr/bin/env python3
"""Generates SAMPLE skins (templates, not final art) into public/skins/. Requires Pillow.  python3 tools/make-sample-skins.py
Final art from the creative dev replaces these: same file names and skin.json structure (see docs/SKINS.md)."""
import json, math, os, random
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'skins'); random.seed(4)

def save(img, folder, name):
    os.makedirs(os.path.join(OUT, folder), exist_ok=True); img.save(os.path.join(OUT, folder, name))

def wobble_line(d, pts, w, col):
    pts2 = [(x + random.uniform(-1.5, 1.5), y + random.uniform(-1.5, 1.5)) for x, y in pts]; d.line(pts2, fill=col, width=w, joint='curve')

def capsule(w, h, fill, line, lw, rough=False, taper=1.0, S=2):
    img = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0)); d = ImageDraw.Draw(img); m = lw * S
    x0, x1 = m, w * S - m; r = (x1 - x0) / 2
    d.rounded_rectangle([x0, m, x1, h * S - m], radius=r * taper if taper < 1 else r, fill=fill, outline=None)
    if line:
        for i in range(3 if rough else 1):
            o = random.uniform(-1.2, 1.2) * S if rough else 0
            d.rounded_rectangle([x0 + o, m + o, x1 + o, h * S - m + o], radius=r, outline=line, width=max(1, lw * S // (2 if rough else 1)))
    return img.resize((w, h), Image.LANCZOS)

def circle_img(sz, fill, line, lw, rough=False):
    S = 2; img = Image.new('RGBA', (sz * S, sz * S), (0, 0, 0, 0)); d = ImageDraw.Draw(img); m = lw * S
    d.ellipse([m, m, sz * S - m, sz * S - m], fill=fill)
    if line:
        for i in range(3 if rough else 1):
            o = random.uniform(-1.5, 1.5) * S if rough else 0
            d.ellipse([m + o, m + o, sz * S - m + o, sz * S - m + o], outline=line, width=max(1, lw * S // 2))
    return img.resize((sz, sz), Image.LANCZOS)

def parts_skin(folder, name, fill, line, rough, note):
    save(capsule(40, 256, fill, line, 4, rough), folder, 'upperArm.png'); save(capsule(36, 256, fill, line, 4, rough), folder, 'foreArm.png')
    save(capsule(56, 256, fill, line, 4, rough), folder, 'thigh.png'); save(capsule(44, 256, fill, line, 4, rough), folder, 'shin.png')
    save(capsule(96, 256, fill, line, 5, rough), folder, 'torso.png'); save(circle_img(128, fill, line, 5, rough), folder, 'head.png')
    foot = Image.new('RGBA', (128, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(foot); d.rounded_rectangle([6, 14, 122, 56], radius=20, fill=fill, outline=line, width=4 if line else 0); save(foot, folder, 'foot.png')
    blade = Image.new('RGBA', (32, 256), (0, 0, 0, 0)); d = ImageDraw.Draw(blade); d.polygon([(16, 252), (4, 40), (16, 2), (28, 40)], fill=(215, 215, 215, 255), outline=(255, 255, 255, 255)); save(blade, folder, 'blade.png')
    m = {"id": folder, "name": name, "author": "sample (template)", "mode": "parts", "eyes": True, "ribbon": True, "note": note,
         "parts": {"head": {"img": "head.png", "w": 0.36}, "torso": {"img": "torso.png", "w": 0.27, "len": 1.12}, "upperArm": {"img": "upperArm.png", "w": 0.1}, "foreArm": {"img": "foreArm.png", "w": 0.09},
                   "thigh": {"img": "thigh.png", "w": 0.14}, "shin": {"img": "shin.png", "w": 0.11}, "foot": {"img": "foot.png", "w": 0.24}, "blade": {"img": "blade.png", "w": 0.09, "len": 1.0}}}
    open(os.path.join(OUT, folder, 'skin.json'), 'w').write(json.dumps(m, indent=2))

parts_skin('chalk', 'Chalk outline (sample)', (0, 0, 0, 255), (240, 240, 240, 255), True, 'Hollow black body with a rough chalk outline. Sample parts skin.')
parts_skin('ghost', 'Ghost white (sample)', (236, 236, 236, 255), (255, 255, 255, 255), False, 'Inverted figure: soft white. Sample parts skin.')

# ---- frames skin: simple stick-capsule poses (placeholder) + NPC images
def figure(pose, f=0):
    W, H = 256, 384; S = 2; img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    cx, feet = 128 * S, 372 * S; hip = (cx, feet - 150 * S); sh = (cx + pose.get('lean', 0) * S, hip[1] - 105 * S); head = (sh[0] + pose.get('lean', 0) * 0.4 * S, sh[1] - 34 * S)
    def limb(a, b, w):
        d.line([a, b], fill=(0, 0, 0, 255), width=w * S); d.ellipse([a[0] - w * S / 2, a[1] - w * S / 2, a[0] + w * S / 2, a[1] + w * S / 2], fill=(0, 0, 0, 255)); d.ellipse([b[0] - w * S / 2, b[1] - w * S / 2, b[0] + w * S / 2, b[1] + w * S / 2], fill=(0, 0, 0, 255))
    sp = pose.get('stride', 0); air = pose.get('air', 0); cr = pose.get('crouch', 0) * S
    hip = (hip[0], hip[1] + cr)
    for k, sg in enumerate((-1, 1)):
        fx = cx + sg * sp * S; fy = feet - (air * 40 * S if k else air * 20 * S) - (abs(sp) * 0.15 * S if k else 0)
        knee = ((hip[0] + fx) / 2 + 18 * S, (hip[1] + fy) / 2); limb(hip, knee, 26); limb(knee, (fx, fy), 20)
    limb(hip, sh, 40)
    for sg in (-1, 1):
        hx = sh[0] + sg * pose.get('arm', 40) * S + pose.get('slash', 0) * S * (1 if sg > 0 else 0); hy = sh[1] + 100 * S - air * 60 * S - (pose.get('slash', 0) * 0.5 * S if sg > 0 else 0)
        limb(sh, ((sh[0] + hx) / 2, (sh[1] + hy) / 2 + 10 * S), 18); limb(((sh[0] + hx) / 2, (sh[1] + hy) / 2 + 10 * S), (hx, hy), 15)
    d.ellipse([head[0] - 30 * S, head[1] - 30 * S, head[0] + 30 * S, head[1] + 30 * S], fill=(0, 0, 0, 255))
    d.ellipse([head[0] + 6 * S, head[1] - 8 * S, head[0] + 16 * S, head[1] + 6 * S], fill=(255, 255, 255, 255)); d.ellipse([head[0] + 22 * S, head[1] - 8 * S, head[0] + 30 * S, head[1] + 6 * S], fill=(255, 255, 255, 255))
    return img.resize((W, H), Image.LANCZOS)

states = {'idle': [dict(), dict(lean=2)], 'run': [dict(stride=50, lean=14), dict(stride=18, lean=14), dict(stride=-50, lean=14), dict(stride=-18, lean=14)], 'jump': [dict(air=1, lean=6)], 'fall': [dict(air=0.6, lean=-4)],
          'slash': [dict(slash=-30, lean=8), dict(slash=110, lean=18)], 'dash': [dict(stride=70, lean=40)], 'hurt': [dict(lean=-30)], 'crouch': [dict(crouch=60, lean=20)]}
fr = {}
for st, poses in states.items():
    fr[st] = []
    for i, p in enumerate(poses):
        n = f'{st}_{i}.png'; save(figure(p), 'placeholder-frames', n); fr[st].append(n)

def npc_img(kind):
    W, H = 256, 420; S = 2; img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(img); cx = 128 * S
    d.polygon([(cx - 70 * S, 416 * S), (cx - 24 * S, 150 * S), (cx + 24 * S, 150 * S), (cx + 70 * S, 416 * S)], fill=(0, 0, 0, 255))
    d.ellipse([cx - 34 * S, 90 * S, cx + 34 * S, 158 * S], fill=(0, 0, 0, 255))
    if kind == 'vane': d.polygon([(cx - 44 * S, 150 * S), (cx, 40 * S), (cx + 44 * S, 150 * S)], fill=(0, 0, 0, 255))
    if kind == 'sera': d.rectangle([cx - 30 * S, 118 * S, cx + 30 * S, 130 * S], fill=(225, 225, 225, 255))
    else: d.ellipse([cx - 4 * S, 118 * S, cx + 8 * S, 132 * S], fill=(255, 255, 255, 255)); d.ellipse([cx + 14 * S, 118 * S, cx + 26 * S, 132 * S], fill=(255, 255, 255, 255))
    return img.resize((W, H), Image.LANCZOS)
npcs = {}
for k in ('vane', 'marrow', 'sera'):
    save(npc_img(k), 'placeholder-frames', f'npc_{k}.png'); npcs[k] = {"img": f"npc_{k}.png", "height": 1.7 if k != 'marrow' else 1.45}
open(os.path.join(OUT, 'placeholder-frames', 'skin.json'), 'w').write(json.dumps({"id": "placeholder-frames", "name": "Frames template (placeholder)", "author": "sample (template)", "mode": "frames", "eyes": False, "ribbon": True,
    "note": "Per-state frame images. Replace the PNGs, keep the names and anchor. Placeholder art.", "frames": {"fps": 9, "height": 1.5, "anchor": [0.5, 0.97], "states": fr}, "npcs": npcs}, indent=2))
print('sample skins written to', os.path.abspath(OUT))
