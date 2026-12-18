#!/usr/bin/env python3
"""Cut the creative dev's sprite sheet into a drop-in 'frames' skin (public/skins/hero-sheet).
Usage: python3 tools/make-skin-from-sheet.py [art/source/hero_sheet.png]
The sheet is a 6 x 5 grid on a white background. Background is removed by flood-fill from the border (interior whites such as the eyes stay)."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC = sys.argv[1] if len(sys.argv) > 1 else 'art/source/hero_sheet.png'
OUT = 'public/skins/hero-sheet'
COLS, ROWS = 6, 5
im = Image.open(SRC).convert('RGB'); a = np.array(im).astype(np.int16); H, W, _ = a.shape
light = a.min(axis=2) >= 225
lab, n = ndi.label(light)
border = set(np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
areas = ndi.sum(light, lab, index=np.arange(1, n + 1))
big = {i + 1 for i, s in enumerate(areas) if s > 60}   # enclosed white pockets (between arm and torso) are background; tiny ones are the eyes
bg = np.isin(lab, list(border | big))
alpha = np.where(bg, 0, 255).astype(np.float32)
edge = ndi.binary_dilation(bg, iterations=2) & ~bg
alpha[edge] = np.clip((255 - a.min(axis=2)[edge]) * 1.7, 0, 255)
rgba = np.dstack([a.clip(0, 255).astype(np.uint8), alpha.astype(np.uint8)])
cw, ch = W / COLS, H / ROWS

def cell(r, c):
    x0, x1 = int(c * cw), int((c + 1) * cw); y0, y1 = int(r * ch), int((r + 1) * ch)
    sub = rgba[y0:y1, x0:x1].copy(); ys, xs = np.where(sub[..., 3] > 16)
    if not len(ys): return None
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1); sub = sub[box[1]:box[3], box[0]:box[2]]
    dark = (sub[..., :3].max(axis=2) < 80) & (sub[..., 3] > 200); dy, dx = np.where(dark)
    ax = float(np.median(dx)) if len(dx) else sub.shape[1] / 2
    return sub, ax

MAP = {
  'idle': [(3, 0), (3, 5)], 'idle_armed': [(2, 0)],
  'run': [(0, i) for i in range(6)], 'sprint': [(1, i) for i in range(6)],
  'jump': [(4, 1)], 'fall': [(4, 3)], 'crouch': [(4, 4)], 'hurt': [(4, 0)], 'dash': [(1, 1)],
  'slash': [(2, 0), (2, 3), (2, 2)], 'heavy': [(2, 0), (2, 5), (2, 5)], 'sprintSlash': [(1, 1), (2, 2), (2, 2)], 'plunge': [(4, 3)],
}
need = sorted({rc for v in MAP.values() for rc in v}); cells = {rc: cell(*rc) for rc in need}
cells = {k: v for k, v in cells.items() if v}
left = max(v[1] for v in cells.values()); right = max(v[0].shape[1] - v[1] for v in cells.values()); hh = max(v[0].shape[0] for v in cells.values())
CWpx, CHpx = int(2 * max(left, right)) + 2, hh + 2
stand = cells[(3, 0)][0].shape[0]; pxPerM = stand / 1.38
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
names = {}
for rc, (sub, ax) in cells.items():
    canvas = Image.new('RGBA', (CWpx, CHpx), (0, 0, 0, 0)); x = int(CWpx / 2 - ax); y = CHpx - sub.shape[0] - 1
    canvas.alpha_composite(Image.fromarray(sub, 'RGBA'), (x, y)); nm = f'f{rc[0]}{rc[1]}.png'; canvas.save(os.path.join(OUT, nm)); names[rc] = nm
states = {k: [names[rc] for rc in v if rc in names] for k, v in MAP.items()}
man = {'id': 'hero-sheet', 'name': 'Hero sheet (artist)', 'author': 'creative dev', 'mode': 'frames', 'eyes': False, 'ribbon': False,
       'note': 'Sliced from art/source/hero_sheet.png by tools/make-skin-from-sheet.py',
       'frames': {'fps': 11, 'height': round(CHpx / pxPerM, 3), 'anchor': [0.5, 1.0], 'states': states}}
json.dump(man, open(os.path.join(OUT, 'skin.json'), 'w'), indent=1)
print('frames', len(names), 'canvas', CWpx, CHpx, 'height_m', man['frames']['height'])
