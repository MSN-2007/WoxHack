"""Build the landing page's city in Blender and export it as web/public/models/city.glb.

  blender -b -P web/scripts/make_city.py -- web/public/models/city.glb

A procedural night city: blocks of towers with lit-window textures, rooftop details, streets with
lane marks and street lights. The middle is left open for the app's own district, which the page
draws itself (pages as buildings, links as streets). Everything is merged by material so the web
page draws it in a handful of calls.
"""
import math
import random
import sys

import bmesh
import bpy
import numpy as np

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "city.glb"
random.seed(7)
np.random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)

# ------------------------------------------------------------------ textures

def window_image(name, size=512, cols=16, rows=32, lit=0.22, warm=(1.0, 0.78, 0.42), cool=(0.75, 0.86, 1.0)):
    """A facade: dark glass with a grid of windows, some lit. Returns (base, emission) images."""
    base = np.zeros((size, size, 4), np.float32)
    emit = np.zeros((size, size, 4), np.float32)
    base[..., :3] = (0.035, 0.037, 0.042)
    base[..., 3] = emit[..., 3] = 1
    cw, rh = size // cols, size // rows
    for r in range(rows):
        for c in range(cols):
            x0, y0 = c * cw + 2, r * rh + 2
            x1, y1 = x0 + cw - 4, y0 + rh - 3
            glass = (0.06, 0.07, 0.085) if random.random() > 0.5 else (0.05, 0.055, 0.065)
            base[y0:y1, x0:x1, :3] = glass
            if random.random() < lit:
                col = np.array(warm if random.random() < 0.7 else cool) * random.uniform(0.55, 1.0)
                base[y0:y1, x0:x1, :3] = col * 0.6
                emit[y0:y1, x0:x1, :3] = col
    images = []
    for suffix, data in (("base", base), ("emit", emit)):
        img = bpy.data.images.new(f"{name}_{suffix}", size, size, alpha=False)
        img.pixels.foreach_set(data.ravel())
        img.file_format = "JPEG"
        img.pack()
        images.append(img)
    return images


def material(name, color=(0.05, 0.05, 0.05), rough=0.8, metal=0.0, images=None, emit_color=None, emit_strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if images:
        tb = nodes.new("ShaderNodeTexImage"); tb.image = images[0]
        te = nodes.new("ShaderNodeTexImage"); te.image = images[1]
        links.new(tb.outputs["Color"], p.inputs["Base Color"])
        links.new(te.outputs["Color"], p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = emit_strength
    elif emit_color:
        p.inputs["Emission Color"].default_value = (*emit_color, 1)
        p.inputs["Emission Strength"].default_value = emit_strength
    return m


FACADES = [material(f"facade{i}", images=window_image(f"win{i}", lit=l), rough=0.35, metal=0.3, emit_strength=1.6)
           for i, l in enumerate([0.07, 0.13, 0.2])]
ROOF = material("roof", (0.055, 0.055, 0.058), 0.9)
DETAIL = material("detail", (0.09, 0.09, 0.095), 0.7, 0.4)
ASPHALT = material("asphalt", (0.018, 0.018, 0.02), 0.95)
SIDEWALK = material("sidewalk", (0.06, 0.06, 0.062), 0.9)
LANE = material("lane", (0.6, 0.5, 0.1), 0.6, emit_color=(1.0, 0.83, 0.0), emit_strength=0.6)
LAMP = material("lamp", (1, 0.9, 0.6), 0.3, emit_color=(1.0, 0.82, 0.45), emit_strength=6.0)
BEACON = material("beacon", (1, 0.1, 0.1), 0.3, emit_color=(1.0, 0.12, 0.1), emit_strength=8.0)

# ------------------------------------------------------------------ geometry helpers

meshes: dict[str, bmesh.types.BMesh] = {}


def bm_for(mat):
    if mat.name not in meshes:
        meshes[mat.name] = bmesh.new()
    return meshes[mat.name]


def box(cx, cy, cz, sx, sy, sz, mat, side_mat=None, tile=(9.0, 8.0)):
    """A box from its bottom-centre. Side faces get world-scaled UVs so windows keep their size."""
    for target, want_side in ((side_mat, True), (mat, False)) if side_mat else ((mat, None),):
        bm = bm_for(target)
        uv = bm.loops.layers.uv.verify()
        x0, x1, y0, y1, z0, z1 = cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz, cz + sz
        v = [bm.verts.new(p) for p in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                                        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
        faces = {"bottom": (0, 3, 2, 1), "top": (4, 5, 6, 7), "s1": (0, 1, 5, 4), "s2": (1, 2, 6, 5),
                 "s3": (2, 3, 7, 6), "s4": (3, 0, 4, 7)}
        for key, idx in faces.items():
            side = key.startswith("s")
            if want_side is not None and side != want_side:
                continue
            if key == "bottom":
                continue
            f = bm.faces.new([v[i] for i in idx])
            off = random.random() * 8
            for loop in f.loops:
                co = loop.vert.co
                if side:
                    along = co.x if key in ("s1", "s3") else co.y
                    loop[uv].uv = ((along + off) / tile[0], (co.z - cz) / tile[1] * 0.5)
                else:
                    loop[uv].uv = (co.x / 8, co.y / 8)


def finish():
    for name, bm in meshes.items():
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(name, me)
        obj.data.materials.append(bpy.data.materials[name])
        bpy.context.scene.collection.objects.link(obj)
        # Blender is Z-up; glTF export converts to Y-up.


# ------------------------------------------------------------------ the city

BLOCK, STREET = 10.0, 3.2
N = 7                                   # blocks from the centre in each direction
HOLE = 1                                # blocks left open in the middle for the app district


def street_grid():
    span = (N + 1) * (BLOCK + STREET)
    box(0, 0, -0.06, span * 2.2, span * 2.2, 0.05, ASPHALT)
    for k in range(-N - 1, N + 1):
        c = k * (BLOCK + STREET) + (BLOCK + STREET) / 2
        for horizontal in (True, False):
            # a lane line down the middle of each street
            if horizontal:
                box(0, c, -0.005, span * 2, 0.07, 0.01, LANE)
            else:
                box(c, 0, -0.005, 0.07, span * 2, 0.01, LANE)


def building(x, y, w, d, h):
    side = random.choice(FACADES)
    box(x, y, 0, w, d, h, ROOF, side_mat=side)
    # a setback tower on some tall buildings
    if h > 14 and random.random() < 0.6:
        w2, d2, h2 = w * random.uniform(0.5, 0.75), d * random.uniform(0.5, 0.75), h * random.uniform(0.2, 0.45)
        box(x, y, h, w2, d2, h2, ROOF, side_mat=side)
        h += h2
        w, d = w2, d2
    # rooftop: AC units, a water tank, sometimes an antenna with a red beacon
    for _ in range(random.randint(0, 2)):
        box(x + random.uniform(-w, w) * 0.3, y + random.uniform(-d, d) * 0.3, h, random.uniform(0.5, 1.4),
            random.uniform(0.5, 1.4), random.uniform(0.3, 0.9), DETAIL)
    if h > 18 and random.random() < 0.5:
        box(x, y, h, 0.12, 0.12, random.uniform(2.5, 5), DETAIL)
        box(x, y, h + 4.6, 0.25, 0.25, 0.25, BEACON)


def block(cx, cy, dist):
    box(cx, cy, 0, BLOCK + 1.0, BLOCK + 1.0, 0.12, SIDEWALK)
    # taller towards the centre (downtown), lower towards the edges
    tall = max(0.25, 1.0 - dist / (N + 1))
    lots = random.choice([(2, 2), (2, 3), (3, 2), (3, 3), (1, 2), (2, 1)])
    lw, ld = BLOCK / lots[0], BLOCK / lots[1]
    for i in range(lots[0]):
        for j in range(lots[1]):
            if random.random() < 0.08:
                continue                                    # an empty lot now and then
            x = cx - BLOCK / 2 + lw * (i + 0.5)
            y = cy - BLOCK / 2 + ld * (j + 0.5)
            h = random.uniform(3, 9) + tall * random.uniform(4, 34) * (1.4 if random.random() < 0.12 else 1)
            building(x, y, lw * random.uniform(0.7, 0.92), ld * random.uniform(0.7, 0.92), h)
    # street lights on two block corners
    for sx, sy in ((-1, -1), (1, 1)):
            lx, ly = cx + sx * (BLOCK / 2 + 0.7), cy + sy * (BLOCK / 2 + 0.7)
            box(lx, ly, 0, 0.08, 0.08, 1.6, DETAIL)
            box(lx, ly, 1.6, 0.22, 0.22, 0.12, LAMP)


street_grid()
for bx in range(-N, N + 1):
    for by in range(-N, N + 1):
        if abs(bx) <= HOLE and abs(by) <= HOLE:
            continue
        dist = math.hypot(bx, by)
        if dist > N + 0.5:
            continue                                        # round the city off
        block(bx * (BLOCK + STREET), by * (BLOCK + STREET), dist)
finish()

if "--preview" in sys.argv:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.world = bpy.data.worlds.new("night")
    scene.world.color = (0.004, 0.004, 0.006)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = (70, -70, 55)
    cam.rotation_euler = (math.radians(58), 0, math.radians(45))
    scene.camera = cam
    sun = bpy.data.objects.new("moon", bpy.data.lights.new("moon", "SUN"))
    sun.data.energy = 0.4
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    scene.render.filepath = sys.argv[sys.argv.index("--preview") + 1]
    bpy.ops.render.render(write_still=True)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_yup=True,
                          export_image_format="JPEG", export_jpeg_quality=80)
print("exported", OUT)
