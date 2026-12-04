"""Build every Viriato model and export it as .glb into public/models.

Run: blender -b -P art/build_all.py
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import Model  # noqa: E402

OUT = os.path.join(HERE, "..", "public", "models")
os.makedirs(OUT, exist_ok=True)


def window(m, x, y, z, w=0.07, h=0.09, facing="front", shutters=True):
    """A small opening with a timber lintel, a stone sill and open shutters. (x, y) is on the wall face."""
    def bx(dx, dz, sw, sd, sh, mat):
        if facing == "front":
            m.box(x + dx, y, z + dz, sw, sd, sh, mat)
        else:
            m.box(x, y + dx, z + dz, sd, sw, sh, mat)
    bx(0, 0, w, 0.014, h, "dark")
    bx(0, h, w + 0.03, 0.022, 0.014, "timber")
    bx(0, -0.012, w + 0.03, 0.026, 0.012, "stone_light")
    bx(0, 0.0, 0.008, 0.018, h, "timber")
    if shutters:
        for s in (-1, 1):
            bx(s * (w * 0.5 + w * 0.24), 0, w * 0.46, 0.012, h, "timber_light")


def door(m, x, y, z, w=0.12, h=0.2, facing="front"):
    """Double plank door in a stone frame with a step."""
    def bx(dx, dz, sw, sd, sh, mat):
        if facing == "front":
            m.box(x + dx, y, z + dz, sw, sd, sh, mat)
        else:
            m.box(x, y + dx, z + dz, sd, sw, sh, mat)
    bx(0, 0, w, 0.014, h, "timber")
    bx(0, 0, 0.006, 0.018, h, "dark")
    for s in (-1, 1):
        bx(s * (w * 0.5 + 0.011), 0, 0.022, 0.024, h + 0.012, "stone_light")
    bx(0, h, w + 0.07, 0.03, 0.022, "stone_light")
    bx(0, -0.004, w + 0.08, 0.06, 0.012, "stone_light")


def walls(m, cx, cy, z0, sx, sy, h, mat="plaster", dado="red", dado_h=0.09, cornice=True):
    """A rendered wall block with a painted band along the foot and a moulding under the eaves."""
    m.box(cx, cy, z0, sx, sy, h, mat, bevel=0.006)
    if dado:
        m.box(cx, cy, z0, sx + 0.008, sy + 0.008, dado_h, dado, bevel=0.004)
    if cornice:
        m.box(cx, cy, z0 + h - 0.016, sx + 0.02, sy + 0.02, 0.016, "stone_light", bevel=0.004)


def amphora(m, x, y, z=0.0, s=1.0):
    m.frustum(x, y, z, 0.02 * s, 0.045 * s, 0.07 * s, "terracotta_dark", n=6)
    m.frustum(x, y, z + 0.07 * s, 0.045 * s, 0.02 * s, 0.05 * s, "terracotta_dark", n=6)


def sack(m, x, y, z=0.0):
    m.ball(x, y, z + 0.035, 0.05, "linen", sz=0.75)


def firepit(m, x, y, z=0.012):
    for i in range(7):
        a = i * 2 * math.pi / 7
        m.ball(x + math.cos(a) * 0.06, y + math.sin(a) * 0.06, z + 0.012, 0.024, "stone_dark", sz=0.7, seg=6, rings=4)
    m.box(x, y, z, 0.09, 0.02, 0.018, "char", rot=0.4)
    m.box(x, y, z, 0.09, 0.02, 0.018, "char", rot=2.0)
    m.lathe(x, y, [(z + 0.01, 0.022), (z + 0.04, 0.016), (z + 0.085, 0.002)], "ochre", n=6)


def woodpile(m, x, y, z=0.012, rot=0.0, n=4):
    c, s = math.cos(rot), math.sin(rot)
    for row in range(2):
        for i in range(n - row):
            d = (i - (n - row - 1) / 2) * 0.036
            m.capsule((x + d * c - 0.07 * -s, y + d * s - 0.07 * c, z + 0.018 + row * 0.032),
                      (x + d * c + 0.07 * -s, y + d * s + 0.07 * c, z + 0.018 + row * 0.032), 0.017, 0.017, "timber_light", n=6)


def house0():
    """A plot pegged out for settlers: boundary stones, stakes and cord, building materials waiting."""
    m = Model("house0")
    m.box(0, 0, 0, 0.84, 0.84, 0.012, "soil_light")
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.lathe(sx * 0.39, sy * 0.39, [(0.0, 0.014), (0.13, 0.012), (0.15, 0.004)], "timber", n=6)
            m.ball(sx * 0.33, sy * 0.39, 0.02, 0.03, "stone", sz=0.7, seg=6, rings=4)
    for s in (-1, 1):
        m.beam((-0.39, s * 0.39, 0.105), (0.39, s * 0.39, 0.105), 0.006, 0.006, "linen")
        m.beam((s * 0.39, -0.39, 0.105), (s * 0.39, 0.39, 0.105), 0.006, 0.006, "linen")
    # dressed stone, timber and a barrow of lime
    for i, (x, y, r) in enumerate(((0.12, 0.12, 0.1), (0.22, 0.06, 0.6), (0.15, 0.03, 1.2), (0.17, 0.1, 0.3))):
        m.box(x, y, 0.012 + (0.045 if i == 3 else 0), 0.1, 0.07, 0.045, "stone" if i % 2 else "stone_light", rot=r, bevel=0.008)
    woodpile(m, -0.16, -0.1, rot=0.3, n=5)
    m.box(-0.12, 0.2, 0.012, 0.16, 0.11, 0.05, "timber_light", rot=-0.2)
    m.box(-0.12, 0.2, 0.05, 0.13, 0.08, 0.02, "plaster", rot=-0.2)
    return m


def house1():
    """Settlers' camp: a hide tent on a ridge pole, guy ropes, a fire and their baggage."""
    m = Model("house1")
    m.box(0, 0, 0, 0.86, 0.86, 0.012, "soil_light")
    cx, y0, y1 = -0.1, -0.24, 0.38
    # sagging hide: a curved cross-section swept along the ridge
    prof = [(-0.3, 0.0), (-0.2, 0.13), (-0.1, 0.27), (0.0, 0.38), (0.1, 0.27), (0.2, 0.13), (0.3, 0.0)]
    ys = [y0 + (y1 - y0) * i / 5 for i in range(6)]
    verts = []
    for i, y in enumerate(ys):
        sag = 1.0 - 0.07 * math.sin(math.pi * i / 5)
        for u, w in prof:
            verts.append((cx + u, y, 0.012 + w * sag))
    k = len(prof)
    faces = []
    for i in range(len(ys) - 1):
        for j in range(k - 1):
            a = i * k + j
            faces.append((a, a + 1, a + k + 1, a + k))
    faces.append(tuple(range((len(ys) - 1) * k, len(ys) * k)))  # closed back
    m._add(verts, faces, "hide")
    # inside seen through the open front, flaps tied back
    m._add([(cx - 0.29, y0 + 0.01, 0.012), (cx + 0.29, y0 + 0.01, 0.012), (cx, y0 + 0.01, 0.37)], [(0, 1, 2)], "dark")
    for s in (-1, 1):
        m._add([(cx + s * 0.3, y0 - 0.004, 0.012), (cx + s * 0.13, y0 - 0.004, 0.012), (cx + s * 0.02, y0 - 0.004, 0.36)],
               [(0, 1, 2) if s < 0 else (0, 2, 1)], "hide_dark")
    for y in (y0 - 0.01, y1 + 0.01):
        m.lathe(cx, y, [(0.0, 0.013), (0.43, 0.01)], "timber", n=6)
    m.beam((cx, y0 - 0.03, 0.4), (cx, y1 + 0.03, 0.4), 0.018, 0.016, "timber")
    for s in (-1, 1):
        for y in (y0 + 0.05, y1 - 0.05):
            m.beam((cx + s * 0.2, y, 0.14), (cx + s * 0.4, y, 0.012), 0.005, 0.005, "linen")
            m.lathe(cx + s * 0.4, y, [(0.0, 0.008), (0.05, 0.006)], "timber", n=5)
    firepit(m, 0.27, -0.26)
    woodpile(m, 0.31, -0.02, rot=1.3, n=3)
    sack(m, 0.3, 0.2)
    sack(m, 0.24, 0.27)
    amphora(m, 0.34, 0.33, s=0.9)
    return m


def house2():
    """A round stone hut with a conical thatch, as in the hill villages, with a small walled yard."""
    m = Model("house2")
    m.box(0, 0, 0, 0.88, 0.88, 0.012, "soil_light")
    cx, cy = -0.05, 0.07
    m.lathe(cx, cy, [(0.012, 0.31), (0.05, 0.305), (0.16, 0.295), (0.27, 0.29)], "stone", n=16)
    m.lathe(cx, cy, [(0.012, 0.325), (0.06, 0.32), (0.07, 0.3)], "stone_dark", n=16)
    # thatch in three shaggy tiers
    m.lathe(cx, cy, [(0.23, 0.43), (0.25, 0.44), (0.4, 0.3), (0.42, 0.27)], "thatch_dark", n=16)
    m.lathe(cx, cy, [(0.38, 0.32), (0.4, 0.33), (0.55, 0.17), (0.57, 0.14)], "thatch", n=16)
    m.lathe(cx, cy, [(0.53, 0.19), (0.55, 0.2), (0.7, 0.03), (0.73, 0.012)], "thatch_dark", n=12)
    m.lathe(cx, cy, [(0.7, 0.03), (0.74, 0.04), (0.76, 0.02)], "timber", n=8)
    # doorway facing the street
    m.box(cx, cy - 0.3, 0.012, 0.11, 0.05, 0.19, "dark")
    for s in (-1, 1):
        m.box(cx + s * 0.07, cy - 0.31, 0.012, 0.03, 0.05, 0.2, "stone_light", bevel=0.008)
    m.box(cx, cy - 0.31, 0.205, 0.2, 0.06, 0.035, "stone_light", bevel=0.008)
    m.box(cx, cy - 0.34, 0.012, 0.16, 0.06, 0.012, "stone_light")
    # dry-stone yard wall along two sides
    for i in range(7):
        m.ball(0.37, -0.38 + i * 0.1, 0.045, 0.055, "stone" if i % 2 else "stone_dark", sz=0.85, seg=7, rings=5)
    for i in range(4):
        m.ball(0.3 - i * 0.1, -0.39, 0.04, 0.05, "stone_dark" if i % 2 else "stone", sz=0.85, seg=7, rings=5)
    amphora(m, 0.25, -0.28)
    amphora(m, 0.18, -0.3, s=0.8)
    woodpile(m, 0.27, 0.3, rot=0.2)
    return m


def house3():
    """A townsman's house: rendered walls, tiled roof, a walled yard with a lean-to."""
    m = Model("house3")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    m.box(0, 0.1, 0.012, 0.76, 0.54, 0.03, "stone")
    walls(m, 0, 0.1, 0.04, 0.72, 0.5, 0.36, dado="ochre")
    m.gable(0, 0.1, 0.4, 0.84, 0.64, 0.17, "terracotta", axis="x")
    door(m, -0.12, -0.152, 0.04, w=0.11, h=0.2)
    window(m, 0.16, -0.152, 0.2)
    window(m, 0.362, 0.1, 0.2, facing="side", shutters=False)
    window(m, -0.362, 0.1, 0.2, facing="side", shutters=False)
    window(m, 0.0, 0.352, 0.2, shutters=False)
    # yard wall with a gate gap, lean-to store, jars and a bench
    m.box(0.3, -0.4, 0.012, 0.26, 0.04, 0.15, "plaster_warm", bevel=0.006)
    m.box(-0.36, -0.4, 0.012, 0.14, 0.04, 0.15, "plaster_warm", bevel=0.006)
    m.box(0.41, -0.26, 0.012, 0.04, 0.24, 0.15, "plaster_warm", bevel=0.006)
    for (x, y, sx, sy) in ((0.3, -0.4, 0.28, 0.06), (-0.36, -0.4, 0.16, 0.06), (0.41, -0.26, 0.06, 0.26)):
        m.box(x, y, 0.16, sx, sy, 0.014, "terracotta")
    m.box(0.3, -0.24, 0.012, 0.16, 0.14, 0.16, "plaster_warm", bevel=0.006)
    m.beam((0.2, -0.33, 0.165), (0.2, -0.15, 0.22), 0.02, 0.012, "timber")
    m.box(0.3, -0.25, 0.175, 0.2, 0.19, 0.016, "terracotta_dark", rot=0.0)
    amphora(m, -0.34, -0.3)
    amphora(m, -0.27, -0.33, s=0.8)
    m.box(0.02, -0.19, 0.012, 0.12, 0.04, 0.035, "timber_light")
    return m


def tiled_slope(m, hi_a, hi_b, lo_a, lo_b, mat="terracotta"):
    """One plane of tiled roof between a high edge and a low edge (points in matching order)."""
    t = 0.02
    top = [hi_a, hi_b, lo_b, lo_a]
    verts = top + [(x, y, z - t) for (x, y, z) in top]
    m._add(verts, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], mat)
    m.ribs(hi_a, hi_b, lo_a, lo_b, mat)


def house4():
    """A Roman atrium house (domus): shops flank the street door, the roof slopes inward to an
    opening over a rain pool, and a colonnaded garden court lies behind."""
    m = Model("house4")
    m.box(0, 0, 0, 0.94, 0.94, 0.012, "paving")
    w = 0.43          # half width
    y0, y1 = -0.43, 0.06   # atrium block, front to back
    cy = (y0 + y1) / 2
    wall_h = 0.4
    walls(m, 0, cy, 0.012, 2 * w, y1 - y0, wall_h, dado="red", dado_h=0.1)
    # inward-sloping roof round the compluvium
    top = 0.012 + wall_h
    zo, zi, o = top + 0.12, top + 0.014, 0.07
    # the outer walls carry on up to the eaves; inside, the roof drops towards the opening
    for sgn in (-1, 1):
        m.box(0, cy + sgn * ((y1 - y0) / 2 - 0.015), top - 0.01, 2 * w, 0.03, 0.11, "plaster", bevel=0.004)
        m.box(sgn * (w - 0.015), cy, top - 0.01, 0.03, y1 - y0, 0.11, "plaster", bevel=0.004)
    A, B, C, D = (-w - 0.03, y0 - 0.03, zo), (w + 0.03, y0 - 0.03, zo), (w + 0.03, y1 + 0.03, zo), (-w - 0.03, y1 + 0.03, zo)
    a, b, c, d = (-o, cy - o, zi), (o, cy - o, zi), (o, cy + o, zi), (-o, cy + o, zi)
    for hi1, hi2, lo1, lo2 in ((A, B, a, b), (B, C, b, c), (C, D, c, d), (D, A, d, a)):
        tiled_slope(m, hi1, hi2, lo1, lo2)
    for p, q in ((A, a), (B, b), (C, c), (D, d)):
        m.beam(q, p, 0.04, 0.02, "terracotta")
    m.box(0, cy, zi - 0.03, 2 * o, 2 * o, 0.012, "dark")
    for p, q in ((A, B), (B, C), (C, D), (D, A)):
        m.beam((p[0], p[1], zo - 0.02), (q[0], q[1], zo - 0.02), 0.03, 0.03, "terracotta_dark")
    # street front: door in the middle, a shop either side with counter and shutter boards
    door(m, 0, y0 - 0.004, 0.012, w=0.1, h=0.22)
    for s in (-1, 1):
        x = s * 0.26
        m.box(x, y0 - 0.002, 0.012, 0.2, 0.014, 0.2, "dark")
        m.box(x, y0 - 0.006, 0.212, 0.25, 0.026, 0.022, "timber")
        m.box(x - s * 0.03, y0 - 0.02, 0.012, 0.13, 0.05, 0.085, "stone_light", bevel=0.006)
        m.box(x + s * 0.085, y0 - 0.008, 0.012, 0.03, 0.012, 0.2, "timber_light")
        window(m, x, y0 - 0.004, 0.33, w=0.04, h=0.06, shutters=False)
    for s in (-1, 1):
        for y in (cy - 0.12, cy + 0.12):
            window(m, s * (w + 0.004), y, 0.26, w=0.04, h=0.06, facing="side", shutters=False)
    # garden court behind: wall, colonnade with a narrow tiled walk, planting and a pool
    g0, g1 = y1, 0.44
    gcy = (g0 + g1) / 2
    for s in (-1, 1):
        m.box(s * (w - 0.015), gcy, 0.012, 0.03, g1 - g0, 0.3, "plaster", bevel=0.005)
        m.box(s * (w - 0.011), gcy, 0.012, 0.038, g1 - g0 + 0.004, 0.08, "red", bevel=0.003)
    m.box(0, g1 - 0.015, 0.012, 2 * w, 0.03, 0.3, "plaster", bevel=0.005)
    m.box(0, g1 - 0.011, 0.012, 2 * w + 0.004, 0.038, 0.08, "red", bevel=0.003)
    for x in (-0.27, -0.09, 0.09, 0.27):
        m.column(x, g1 - 0.1, 0.012, 0.2, r=0.016)
    for s in (-1, 1):
        for y in (g0 + 0.06, gcy):
            m.column(s * 0.31, y, 0.012, 0.2, r=0.016)
    zc = 0.215
    tiled_slope(m, (-w, g1, zc + 0.09), (w, g1, zc + 0.09), (-w, g1 - 0.13, zc + 0.02), (w, g1 - 0.13, zc + 0.02))
    for s in (-1, 1):
        hi_a, hi_b = (s * w, g0, zc + 0.09), (s * w, g1 - 0.13, zc + 0.09)
        lo_a, lo_b = (s * (w - 0.1), g0, zc + 0.02), (s * (w - 0.1), g1 - 0.13, zc + 0.02)
        tiled_slope(m, hi_a, hi_b, lo_a, lo_b)
    m.box(0, gcy - 0.03, 0.012, 0.52, 0.2, 0.012, "green")
    m.box(0, gcy - 0.03, 0.014, 0.16, 0.09, 0.02, "stone_light", bevel=0.005)
    m.box(0, gcy - 0.03, 0.03, 0.12, 0.06, 0.006, "water")
    for s in (-1, 1):
        m.box(s * 0.2, gcy - 0.03, 0.012, 0.03, 0.18, 0.035, "green_dark", bevel=0.012)
        m.lathe(s * 0.2, gcy - 0.03, [(0.012, 0.01), (0.05, 0.026), (0.12, 0.02), (0.2, 0.004)], "green_dark", n=8)
    return m


def well():
    m = Model("well")
    m.frustum(0, 0, 0, 0.36, 0.34, 0.02, "paving", n=10)
    m.frustum(0, 0, 0.02, 0.17, 0.16, 0.17, "stone", n=9)
    m.frustum(0, 0, 0.17, 0.125, 0.125, 0.025, "water", n=9)
    m.frustum(0, 0, 0.19, 0.18, 0.18, 0.0, "stone_dark", n=9)
    for s in (-1, 1):
        m.box(s * 0.19, 0, 0.02, 0.035, 0.035, 0.42, "timber")
    m.box(0, 0, 0.36, 0.42, 0.03, 0.03, "timber_light")
    m.gable(0, 0, 0.44, 0.5, 0.3, 0.1, "terracotta", axis="x", fill="timber", overhang=0.03)
    m.box(0.1, -0.2, 0.02, 0.07, 0.07, 0.08, "timber_light")
    return m


def farm():
    """Wheat fields with stooks drying, a tiled farmhouse, hay ricks, a threshing floor and a cart."""
    m = Model("farm")
    m.box(0, 0, 0, 2.9, 2.9, 0.014, "soil")
    for i in range(13):
        y = -1.3 + i * 0.2
        length = 2.6 if i < 8 else 1.5
        cx = 0.0 if i < 8 else -0.55
        m.box(cx, y, 0.014, length, 0.13, 0.11, "wheat", bevel=0.03)
    # stooks of cut sheaves along the track
    for i in range(5):
        x = -1.15 + i * 0.26
        m.lathe(x, 0.42, [(0.014, 0.05), (0.08, 0.03), (0.13, 0.045), (0.15, 0.03)], "thatch", n=8)
    # farmhouse
    m.box(0.86, 0.92, 0.014, 0.84, 0.66, 0.03, "stone")
    walls(m, 0.86, 0.92, 0.04, 0.8, 0.62, 0.34, mat="plaster_warm", dado="ochre", dado_h=0.08)
    m.gable(0.86, 0.92, 0.38, 0.92, 0.76, 0.2, "terracotta", axis="x", fill="plaster_warm")
    door(m, 0.68, 0.608, 0.04, w=0.11, h=0.19)
    window(m, 1.02, 0.608, 0.19)
    window(m, 1.262, 0.92, 0.19, facing="side", shutters=False)
    # lean-to byre
    m.box(0.3, 1.02, 0.014, 0.26, 0.4, 0.2, "plaster_warm", bevel=0.006)
    m.box(0.3, 1.02, 0.214, 0.32, 0.46, 0.018, "thatch_dark")
    # hay ricks, threshing floor, cart
    m.lathe(0.42, 0.34, [(0.014, 0.13), (0.1, 0.15), (0.2, 0.1), (0.27, 0.02)], "thatch", n=12)
    m.lathe(0.74, 0.28, [(0.014, 0.1), (0.08, 0.12), (0.16, 0.08), (0.21, 0.02)], "thatch_dark", n=12)
    m.lathe(1.12, -0.2, [(0.014, 0.24), (0.024, 0.235)], "paving", n=16)
    m.box(1.2, 0.3, 0.07, 0.3, 0.17, 0.06, "timber_light")
    for s in (-1, 1):
        m.capsule((1.2, 0.3 + s * 0.095, 0.06), (1.2, 0.3 + s * 0.11, 0.06), 0.06, 0.06, "timber", n=10)
        m.beam((1.34, 0.3 + s * 0.06, 0.09), (1.56, 0.3 + s * 0.06, 0.05), 0.012, 0.012, "timber")
    for i in range(12):
        t = -1.42 + i * 0.258
        for (x, y) in ((t, -1.42), (t, 1.42), (-1.42, t), (1.42, t)):
            m.lathe(x, y, [(0.014, 0.014), (0.15, 0.012), (0.165, 0.004)], "timber", n=6)
    for z in (0.07, 0.12):
        for (x, y, sx, sy) in ((0, -1.42, 2.84, 0.012), (0, 1.42, 2.84, 0.012), (-1.42, 0, 0.012, 2.84), (1.42, 0, 0.012, 2.84)):
            m.box(x, y, z, sx, sy, 0.016, "timber_light")
    return m


def granary():
    """A raised grain store in the Iberian manner: a slatted timber hall on mushroom-capped
    stone pillars that keep damp and rats out, under a tiled roof, with an open loading bay."""
    m = Model("granary")
    m.box(0, 0, 0, 2.9, 2.9, 0.014, "paving")
    cy = 0.45
    # pillars with wide cap stones
    for ix in range(6):
        for iy in range(3):
            x = -1.05 + ix * 0.42
            y = cy - 0.52 + iy * 0.52
            m.lathe(x, y, [(0.014, 0.085), (0.05, 0.07), (0.24, 0.06)], "stone", n=8)
            m.lathe(x, y, [(0.24, 0.07), (0.255, 0.13), (0.285, 0.13), (0.3, 0.1)], "stone_light", n=10)
    # floor frame
    m.box(0, cy, 0.3, 2.4, 1.36, 0.05, "timber", bevel=0.008)
    z0, h = 0.35, 0.56
    # stone corner and bay posts, slatted panels between them
    xs = [-1.14, -0.57, 0.0, 0.57, 1.14]
    for y in (cy - 0.62, cy + 0.62):
        for x in xs:
            m.box(x, y, z0, 0.12, 0.12, h, "stone_light", bevel=0.01)
        for i in range(4):
            mid = (xs[i] + xs[i + 1]) / 2
            front_open = y < cy and i in (1, 2)
            if front_open:
                continue
            m.box(mid, y, z0, 0.46, 0.03, h, "dark")
            for k in range(7):
                m.plain_box(mid, y, z0 + 0.02 + k * 0.078, 0.46, 0.05, 0.05, "timber_light")
    for x in (-1.14, 1.14):
        m.box(x, cy, z0, 0.03, 1.14, h, "dark")
        m.box(x, cy, z0, 0.12, 0.12, h, "stone_light", bevel=0.01)
        for k in range(7):
            m.plain_box(x, cy, z0 + 0.02 + k * 0.078, 0.05, 1.14, 0.05, "timber_light")
    m.box(0, cy, z0, 2.2, 1.16, 0.02, "timber_light")
    # wall plate and roof
    m.box(0, cy, z0 + h, 2.44, 1.4, 0.05, "timber", bevel=0.008)
    m.gable(0, cy, z0 + h + 0.05, 2.64, 1.66, 0.4, "terracotta", axis="x", fill="timber_light", overhang=0.1)
    # the open loading bay shows the sacks stacked inside
    for row in range(3):
        for i in range(7 - row):
            m.ball(-0.48 + row * 0.08 + i * 0.16, cy - 0.3, z0 + 0.06 + row * 0.085, 0.085, "linen", sz=0.6, seg=6, rings=4)
    for i in range(5):
        m.ball(-0.32 + i * 0.16, cy - 0.46, z0 + 0.06, 0.085, "linen", sz=0.6, seg=6, rings=4)
    # loading platform, steps and a hoist
    m.box(0, cy - 0.86, 0.26, 1.0, 0.36, 0.04, "timber_light", bevel=0.006)
    for x in (-0.44, 0.44):
        m.lathe(x, cy - 1.0, [(0.014, 0.03), (0.26, 0.026)], "timber", n=6)
    for i in range(4):
        m.box(0, cy - 1.1 - i * 0.08, 0.014, 0.6, 0.09, 0.2 - i * 0.05, "stone_light", bevel=0.006)
    m.lathe(0.62, cy - 0.74, [(0.3, 0.022), (0.9, 0.018)], "timber", n=6)
    m.beam((0.62, cy - 0.74, 0.88), (0.62, cy - 1.12, 0.98), 0.03, 0.03, "timber")
    m.beam((0.62, cy - 1.1, 0.97), (0.62, cy - 1.1, 0.5), 0.006, 0.006, "linen")
    m.ball(0.62, cy - 1.1, 0.46, 0.07, "linen", sz=0.75, seg=8, rings=5)
    # yard: sacks, jars, a handcart, crates
    for (x, y) in ((-1.0, -0.85), (-0.88, -0.9), (-0.94, -0.76), (-1.1, -0.98), (-0.8, -0.78)):
        sack(m, x, y, 0.014)
    sack(m, -0.94, -0.85, 0.07)
    for i in range(4):
        amphora(m, 0.92 + i * 0.11, -0.95, 0.014, s=1.2)
    for i in range(3):
        amphora(m, 0.97 + i * 0.11, -1.07, 0.014, s=1.2)
    m.box(-0.5, -1.1, 0.07, 0.3, 0.18, 0.06, "timber_light")
    for s_ in (-1, 1):
        m.capsule((-0.5, -1.1 + s_ * 0.1, 0.06), (-0.5, -1.1 + s_ * 0.115, 0.06), 0.06, 0.06, "timber", n=10)
    sack(m, -0.52, -1.1, 0.13)
    m.box(1.15, -0.5, 0.014, 0.22, 0.22, 0.18, "timber_light")
    m.box(1.2, -0.28, 0.014, 0.18, 0.18, 0.14, "timber")
    return m


def basket(m, x, y, z, goods, r=0.045):
    """A wicker basket heaped with produce."""
    m.lathe(x, y, [(z, r * 0.7), (z + 0.03, r), (z + 0.04, r * 0.96)], "thatch_dark", n=10)
    for i in range(6):
        a = i * math.pi / 3
        m.ball(x + math.cos(a) * r * 0.5, y + math.sin(a) * r * 0.5, z + 0.045, r * 0.34, goods, seg=6, rings=4)
    m.ball(x, y, z + 0.055, r * 0.36, goods, seg=6, rings=4)


def stall(m, x, y, awning, goods=("green", "ochre", "red")):
    """A trestle counter under a sloping cloth awning on four poles, baskets of goods on top."""
    for dx in (-0.2, 0.2):
        m.lathe(x + dx, y + 0.13, [(0.014, 0.011), (0.32, 0.009)], "timber", n=6)
        m.lathe(x + dx, y - 0.13, [(0.014, 0.011), (0.25, 0.009)], "timber", n=6)
        m.beam((x + dx, y + 0.13, 0.31), (x + dx, y - 0.17, 0.235), 0.012, 0.012, "timber")
    # awning: a thin cloth panel sloping to the front, with a hanging edge
    hw = 0.25
    v = [(x - hw, y + 0.15, 0.325), (x + hw, y + 0.15, 0.325), (x + hw, y - 0.19, 0.24), (x - hw, y - 0.19, 0.24),
         (x - hw, y + 0.15, 0.317), (x + hw, y + 0.15, 0.317), (x + hw, y - 0.19, 0.232), (x - hw, y - 0.19, 0.232)]
    m._add(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], awning)
    m.box(x, y - 0.19, 0.2, 2 * hw, 0.006, 0.04, awning)
    # counter on trestles
    m.box(x, y, 0.1, 0.4, 0.2, 0.014, "timber_light")
    for dx in (-0.15, 0.15):
        m.box(x + dx, y, 0.014, 0.02, 0.16, 0.086, "timber")
    for i, g in enumerate(goods):
        basket(m, x - 0.12 + i * 0.12, y, 0.114, g, r=0.042)


def market():
    """A market square: a tiled store with an open colonnade, cloth-covered stalls, goods stacked about."""
    m = Model("market")
    m.box(0, 0, 0, 1.92, 1.92, 0.014, "paving")
    # store range at the back with three shop openings
    m.box(0, 0.62, 0.014, 1.6, 0.52, 0.03, "stone_light")
    walls(m, 0, 0.66, 0.044, 1.5, 0.4, 0.4, dado="red", dado_h=0.1)
    for x in (-0.48, 0, 0.48):
        m.box(x, 0.458, 0.044, 0.26, 0.014, 0.25, "dark")
        m.box(x, 0.452, 0.294, 0.32, 0.026, 0.022, "timber")
        m.box(x, 0.44, 0.044, 0.2, 0.05, 0.085, "timber_light")
    # colonnade and one roof over store and walk
    for x in (-0.72, -0.24, 0.24, 0.72):
        m.column(x, 0.27, 0.044, 0.4, mat="stone_light", r=0.028)
    m.box(0, 0.27, 0.444, 1.56, 0.07, 0.03, "timber")
    m.gable(0, 0.55, 0.474, 1.68, 0.74, 0.2, "terracotta", axis="x")
    # stalls in the square
    stall(m, -0.55, -0.12, "red", ("green", "ochre", "red"))
    stall(m, 0.55, -0.12, "blue", ("linen", "green_dark", "ochre"))
    stall(m, 0, -0.58, "ochre", ("red", "wheat", "green"))
    # goods standing about
    for (x, y) in ((-0.8, -0.66), (-0.7, -0.6), (-0.76, -0.54)):
        sack(m, x, y, 0.014)
    for i in range(3):
        amphora(m, 0.68 + i * 0.09, -0.6, 0.014, s=1.0)
    amphora(m, 0.73, -0.69, 0.014, s=1.0)
    basket(m, -0.2, -0.86, 0.014, "wheat", r=0.055)
    basket(m, 0.42, -0.84, 0.014, "red", r=0.05)
    m.box(-0.08, 0.02, 0.014, 0.14, 0.14, 0.11, "timber_light")
    m.box(0.07, 0.04, 0.014, 0.12, 0.12, 0.09, "timber")
    return m


def prefecture():
    m = Model("prefecture")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    m.box(0, 0.05, 0.012, 0.52, 0.52, 0.5, "stone")
    m.box(0, 0.05, 0.012, 0.56, 0.56, 0.08, "stone_dark")
    m.box(0, 0.05, 0.51, 0.6, 0.6, 0.04, "timber")
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 0.26, 0.05 + sy * 0.26, 0.55, 0.035, 0.035, 0.24, "timber")
    for s in (-1, 1):
        m.box(0, 0.05 + s * 0.27, 0.55, 0.56, 0.02, 0.09, "timber_light")
        m.box(s * 0.27, 0.05, 0.55, 0.02, 0.56, 0.09, "timber_light")
    m.hip(0, 0.05, 0.79, 0.74, 0.74, 0.2, "terracotta")
    door(m, 0, -0.214, 0.012, w=0.12, h=0.22)
    window(m, 0, -0.213, 0.36, w=0.05, h=0.08, shutters=False)
    # banner and water buckets
    m.box(0.36, -0.34, 0.012, 0.025, 0.025, 0.62, "timber")
    m.box(0.3, -0.34, 0.46, 0.12, 0.012, 0.16, "red")
    for x in (-0.36, -0.27):
        m.frustum(x, -0.34, 0.012, 0.03, 0.04, 0.07, "timber_light", n=6)
    return m


def shrine():
    m = Model("shrine")
    m.box(0, 0, 0, 1.92, 1.92, 0.014, "paving")
    m.box(0, 0.2, 0.014, 1.2, 1.4, 0.2, "stone_light")
    for i in range(4):
        m.box(0, -0.52 - i * 0.07, 0.014, 0.8, 0.08, 0.16 - i * 0.04, "stone_light")
    walls(m, 0, 0.45, 0.214, 0.92, 0.8, 0.56, dado="red", dado_h=0.12, cornice=False)
    door(m, 0, 0.046, 0.214, w=0.24, h=0.38)
    for x in (-0.45, -0.15, 0.15, 0.45):
        m.column(x, -0.38, 0.214, 0.56, r=0.045)
    for y in (-0.1,):
        for x in (-0.45, 0.45):
            m.column(x, y, 0.214, 0.56, r=0.045)
    m.box(0, 0.2, 0.774, 1.16, 1.36, 0.07, "marble")
    m.gable(0, 0.2, 0.844, 1.24, 1.44, 0.3, "terracotta", axis="y")
    m.gable(0, -0.5, 0.86, 0.96, 0.02, 0.22, "marble", axis="y")
    m.box(0, -0.52, 0.89, 0.34, 0.012, 0.1, "ochre")
    m.box(0, 0.2, 0.2, 1.26, 1.46, 0.03, "marble", bevel=0.008)
    m.ball(0, -0.5, 1.17, 0.04, "bronze")
    for x in (-0.6, 0.6):
        m.lathe(x, -0.5, [(0.85, 0.03), (0.9, 0.012), (0.95, 0.03), (0.97, 0.004)], "marble", n=8)
    # altar with flame
    m.box(0, -1.0, 0.014, 0.3, 0.22, 0.16, "marble")
    m.box(0, -1.0, 0.174, 0.34, 0.26, 0.025, "stone_light")
    m.frustum(0, -1.0, 0.2, 0.05, 0.0, 0.1, "ochre", n=5)
    for x in (-0.78, 0.78):
        m.frustum(x, -0.78, 0.014, 0.05, 0.0, 0.42, "green_dark", n=6)
        m.frustum(x, 0.78, 0.014, 0.05, 0.0, 0.42, "green_dark", n=6)
    return m


def forum():
    m = Model("forum")
    m.box(0, 0, 0, 1.94, 1.94, 0.014, "paving")
    m.box(0, 0, 0.014, 1.8, 1.8, 0.07, "stone_light")
    # hall at the back
    walls(m, 0, 0.55, 0.084, 1.6, 0.6, 0.52, dado="red", dado_h=0.12)
    m.gable(0, 0.55, 0.604, 1.72, 0.72, 0.24, "terracotta", axis="x")
    door(m, 0, 0.246, 0.084, w=0.22, h=0.32)
    for x in (-0.55, 0.55):
        window(m, x, 0.247, 0.36, w=0.08, h=0.1)
    # colonnades down both sides
    for s in (-1, 1):
        for i in range(4):
            m.column(s * 0.74, 0.1 - i * 0.27, 0.084, 0.36, r=0.035)
        m.box(s * 0.74, -0.3, 0.444, 0.14, 1.0, 0.04, "marble")
        m.box(s * 0.76, -0.3, 0.484, 0.22, 1.04, 0.03, "terracotta")
    # steps, statue and strongbox
    for i in range(2):
        m.box(0, -0.94 - i * 0.05, 0.014, 1.0, 0.06, 0.05 - i * 0.025, "stone_light")
    m.box(0, -0.35, 0.084, 0.2, 0.2, 0.16, "marble")
    m.frustum(0, -0.35, 0.244, 0.045, 0.03, 0.2, "bronze", n=6)
    m.ball(0, -0.35, 0.47, 0.035, "bronze")
    m.box(0.4, -0.1, 0.084, 0.16, 0.11, 0.09, "timber")
    m.box(0.4, -0.1, 0.174, 0.17, 0.12, 0.02, "bronze")
    return m


def rubble():
    m = Model("rubble")
    m.box(0, 0, 0, 0.86, 0.86, 0.01, "soil")
    blocks = [(-0.2, 0.1, 0.22, 0.14, 0.1, 0.3), (0.15, 0.2, 0.18, 0.12, 0.08, 1.0), (0.2, -0.15, 0.24, 0.1, 0.07, 2.1),
              (-0.1, -0.22, 0.14, 0.12, 0.12, 0.7), (-0.3, -0.1, 0.1, 0.1, 0.06, 1.6), (0.02, 0.0, 0.16, 0.16, 0.14, 0.2)]
    for i, (x, y, sx, sy, sz, r) in enumerate(blocks):
        m.box(x, y, 0.01, sx, sy, sz, "stone" if i % 2 else "stone_dark", rot=r)
    m.box(0.05, 0.05, 0.05, 0.6, 0.04, 0.04, "char", rot=0.6)
    m.box(-0.05, -0.05, 0.08, 0.5, 0.04, 0.04, "char", rot=2.0)
    m.box(0.28, 0.3, 0.01, 0.04, 0.04, 0.2, "char", rot=0.3)
    return m


def walker(role):
    """A small rounded figure about 0.27 tall, facing -Y.

    Bare limbs and feet use untextured materials below hip / at arm's width so the
    renderer can swing them when the figure walks (see applyDetail in textures.ts).
    """
    tunic = {"settler": "tunic_cream", "cart": "tunic_brown", "buyer": "tunic_blue", "seller": "tunic_green",
             "prefect": "tunic_red", "priest": "tunic_white", "taxman": "tunic_purple"}[role]
    long_robe = role in ("priest", "taxman")
    m = Model("walker_" + role)
    # legs and sandalled feet
    for s in (-1, 1):
        m.capsule((s * 0.02, 0.0, 0.016), (s * 0.022, 0.0, 0.088), 0.011, 0.015, "skin")
        m.capsule((s * 0.02, 0.006, 0.008), (s * 0.021, -0.024, 0.007), 0.009, 0.008, "leather", n=6)
    # tunic: flared hem, belted waist, chest, rounded shoulders
    hem = 0.05 if long_robe else 0.097
    prof = [(hem, 0.05), (hem + 0.004, 0.053), (0.12, 0.046), (0.146, 0.037), (0.172, 0.045), (0.192, 0.05), (0.205, 0.04), (0.213, 0.018)]
    m.lathe(0, 0, prof, tunic, n=12, sy=0.68)
    m.lathe(0, 0, [(0.142, 0.039), (0.146, 0.041), (0.152, 0.039)], "leather", n=12, sy=0.68)
    # short sleeves, arms
    for s in (-1, 1):
        m.capsule((s * 0.058, 0.0, 0.176), (s * 0.063, -0.004, 0.106), 0.011, 0.009, "skin")
    # neck, head, hair
    m.lathe(0, 0, [(0.205, 0.014), (0.225, 0.013)], "skin", n=8)
    m.ball(0, -0.002, 0.243, 0.03, "skin", sz=1.12, seg=12, rings=8)
    m.ball(0, 0.007, 0.25, 0.031, "hair_grey" if role in ("priest", "taxman") else "hair", sz=0.95, seg=12, rings=8)
    m.ball(0, -0.03, 0.238, 0.006, "skin", seg=6, rings=4)
    for s in (-1, 1):
        m.ball(s * 0.011, -0.027, 0.248, 0.0035, "hair", seg=6, rings=4)
    if role == "prefect":
        m.ball(0, 0.002, 0.252, 0.034, "bronze", sz=0.85, seg=12, rings=8)
        m.box(0, 0.004, 0.276, 0.01, 0.06, 0.024, "red")
        m.lathe(0.085, -0.02, [(0.06, 0.022), (0.064, 0.026), (0.11, 0.03)], "timber_light", n=8)
    elif role == "priest":
        m.box(0, 0.004, 0.13, 0.1, 0.02, 0.08, "tunic_white", rot=0.5)
    elif role == "taxman":
        m.box(0, -0.036, 0.11, 0.028, 0.01, 0.1, "ochre")
        m.box(0.085, -0.02, 0.085, 0.05, 0.035, 0.035, "timber")
    elif role == "settler":
        m.ball(0, 0.048, 0.165, 0.042, "linen", sz=0.85, seg=10, rings=6)
        m.box(0.08, -0.03, 0.0, 0.01, 0.01, 0.25, "timber")
    elif role == "cart":
        m.box(0, -0.17, 0.05, 0.13, 0.17, 0.05, "timber_light")
        for s in (-1, 1):
            m.frustum(s * 0.075, -0.17, 0.0, 0.045, 0.045, 0.0, "timber", n=8)
            m.box(s * 0.075, -0.17, 0.0, 0.016, 0.09, 0.09, "timber")
            m.box(s * 0.045, -0.06, 0.085, 0.01, 0.1, 0.01, "timber")
        m.ball(-0.025, -0.16, 0.125, 0.045, "linen", sz=0.7, seg=10, rings=6)
        m.ball(0.03, -0.19, 0.125, 0.045, "linen", sz=0.7, seg=10, rings=6)
    else:  # buyer / seller carry a basket on the head
        m.lathe(0, 0, [(0.278, 0.03), (0.3, 0.046), (0.31, 0.048)], "thatch", n=10)
        m.ball(0, 0, 0.312, 0.034, "ochre" if role == "seller" else "linen", sz=0.5, seg=10, rings=5)
    return m


if __name__ == "__main__":
    # People are built separately by art/people.py.
    builders = [house0, house1, house2, house3, house4, well, farm, granary, market, prefecture, shrine, forum, rubble]
    for model in [b() for b in builders]:
        path = model.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
