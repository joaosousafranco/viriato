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


def col(m, x, y, z0, h, r=0.02, mat="marble"):
    """A light column for small repeated orders: square base and cap, eight-sided shaft."""
    m.plain_box(x, y, z0, r * 2.8, r * 2.8, 0.014, mat)
    m.lathe(x, y, [(z0 + 0.014, r), (z0 + h - 0.016, r * 0.85)], mat, n=8)
    m.plain_box(x, y, z0 + h - 0.016, r * 2.8, r * 2.8, 0.016, mat)


def arch(m, x, y, z, w, h, mat, rot=0.0, depth=0.014, n=6):
    """A round-headed slab w wide and h tall to the crown, standing on z. Turned about Z like a box."""
    c, s = math.cos(rot), math.sin(rot)
    r = w / 2
    prof = [(-r, 0.0), (r, 0.0)]
    prof += [(r * math.cos(math.pi * i / n), h - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    k = len(prof)
    verts = []
    for d in (-depth / 2, depth / 2):
        for u, v in prof:
            verts.append((x + u * c - d * s, y + u * s + d * c, z + v))
    faces = [tuple(reversed(range(k))), tuple(range(k, 2 * k))]
    for i in range(k):
        j = (i + 1) % k
        faces.append((i, j, k + j, k + i))
    m._add(verts, faces, mat)


def arched_window(m, x, y, z, w=0.08, h=0.2, rot=0.0):
    """A tall round-headed window in a stone surround. (x, y) is on the wall face."""
    arch(m, x, y, z - 0.012, w + 0.034, h + 0.03, "stone_light", rot, depth=0.016)
    arch(m, x, y, z, w, h, "dark", rot, depth=0.026)


def vault(m, cx, cy, z0, sx, sy, rise, mat="terracotta", axis="y", fill="plaster", n=8):
    """Barrel-vaulted roof springing from z0, crown along `axis`, with raised ribs and closed lunettes."""
    if axis == "y":
        span, length = sx, sy
        pt = lambda u, v, w: (cx + u, cy + v, z0 + w)
    else:
        span, length = sy, sx
        pt = lambda u, v, w: (cx + v, cy + u, z0 + w)

    def prism(half, rz, v0, v1, material):
        prof = [(half * math.cos(math.pi * i / n), rz * math.sin(math.pi * i / n)) for i in range(n + 1)]
        k = n + 1
        verts = [pt(u, v, w) for v in (v0, v1) for u, w in prof]
        faces = [tuple(reversed(range(k))), tuple(range(k, 2 * k))]
        for i in range(k):
            j = (i + 1) % k
            faces.append((i, j, k + j, k + i))
        m._add(verts, faces, material)

    l = length / 2
    prism(span / 2, rise, -l, l, mat)
    if fill:
        prism(span / 2 - 0.03, rise - 0.02, -l - 0.004, l + 0.004, fill)
    rib = mat + "_dark" if mat == "terracotta" else mat
    nr = max(2, int(round(length / 0.13)))
    for i in range(nr + 1):
        v = -l + 0.015 + (length - 0.03) * i / nr
        prism(span / 2 + 0.008, rise + 0.01, v - 0.013, v + 0.013, rib)


def ring_seg(m, cx, cy, r0, r1, z0, z1, a0, a1, mat, n=16):
    """A solid arc of ring between radii r0 and r1, heights z0 and z1, angles a0 to a1."""
    verts = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        ca, sa = math.cos(a), math.sin(a)
        verts += [(cx + ca * r0, cy + sa * r0, z0), (cx + ca * r1, cy + sa * r1, z0),
                  (cx + ca * r1, cy + sa * r1, z1), (cx + ca * r0, cy + sa * r0, z1)]
    faces = [(0, 1, 2, 3), (4 * n + 3, 4 * n + 2, 4 * n + 1, 4 * n)]
    for i in range(n):
        b = 4 * i
        for j in range(4):
            faces.append((b + j, b + 4 + j, b + 4 + (j + 1) % 4, b + (j + 1) % 4))
    m._add(verts, faces, mat)


def potted(m, x, y, z=0.012, s=1.0, plant="green_dark", tall=False):
    """A terracotta pot with a clipped shrub, or a little cypress when tall."""
    m.lathe(x, y, [(z, 0.016 * s), (z + 0.036 * s, 0.027 * s), (z + 0.042 * s, 0.023 * s)], "terracotta_dark", n=8)
    if tall:
        m.lathe(x, y, [(z + 0.036 * s, 0.01 * s), (z + 0.075 * s, 0.026 * s), (z + 0.14 * s, 0.02 * s), (z + 0.21 * s, 0.003 * s)], plant, n=8)
    else:
        m.ball(x, y, z + 0.062 * s, 0.03 * s, plant, seg=6, rings=4)


def cypress(m, x, y, z=0.012, h=0.36):
    m.lathe(x, y, [(z, 0.014), (z + 0.07, 0.01)], "timber", n=6)
    m.lathe(x, y, [(z + 0.045, 0.02), (z + 0.11, 0.052), (z + h * 0.6, 0.04), (z + h, 0.004)], "green_dark", n=8)


def statue(m=None, x=0.0, y=0.0, z=0.012, s=1.0, mat="bronze", plinth="marble"):
    """A standing figure on a moulded plinth. Called with no model it builds the `statue` monument tile."""
    if m is None:
        return _statue_monument()
    m.box(x, y, z, 0.075 * s, 0.075 * s, 0.09 * s, plinth, bevel=0.005)
    m.plain_box(x, y, z + 0.09 * s, 0.09 * s, 0.09 * s, 0.012 * s, plinth)
    zb = z + 0.102 * s
    m.lathe(x, y, [(zb, 0.022 * s), (zb + 0.05 * s, 0.017 * s), (zb + 0.085 * s, 0.024 * s), (zb + 0.108 * s, 0.011 * s)], mat, n=8, sy=0.7)
    m.ball(x, y, zb + 0.124 * s, 0.017 * s, mat, seg=8, rings=5)


def bench(m, x, y, z, length, along="x", mat="timber_light"):
    """A plain plank bench on two legs."""
    sx, sy = (length, 0.045) if along == "x" else (0.045, length)
    m.plain_box(x, y, z + 0.034, sx, sy, 0.012, mat)
    for s in (-1, 1):
        d = s * (length / 2 - 0.02)
        if along == "x":
            m.plain_box(x + d, y, z, 0.012, 0.036, 0.034, mat)
        else:
            m.plain_box(x, y + d, z, 0.036, 0.012, 0.034, mat)


def house5():
    """A prosperous two-storey town house: a shop counter and the house door on the street,
    living rooms above opening on to a covered timber balcony."""
    m = Model("house5")
    m.box(0, 0, 0, 0.92, 0.92, 0.012, "paving")
    cy, sx, sy = 0.08, 0.74, 0.6
    yf = cy - sy / 2
    z0, g, u = 0.012, 0.3, 0.28
    walls(m, 0, cy, z0, sx, sy, g + u, dado="red", dado_h=0.1)
    m.box(0, cy, z0 + g, sx + 0.016, sy + 0.016, 0.016, "stone_light", bevel=0.004)
    top = z0 + g + u
    m.gable(0, cy, top, sx + 0.12, sy + 0.12, 0.18, "terracotta", axis="x")
    # shop: wide opening, masonry counter with a marble top, shutter boards stood aside
    sxc = -0.18
    m.box(sxc, yf - 0.002, z0, 0.3, 0.014, 0.21, "dark")
    m.box(sxc, yf - 0.006, z0 + 0.21, 0.35, 0.026, 0.022, "timber")
    m.box(sxc - 0.04, yf - 0.035, z0, 0.2, 0.06, 0.085, "stone_light", bevel=0.006)
    m.plain_box(sxc - 0.04, yf - 0.035, z0 + 0.085, 0.22, 0.075, 0.01, "marble")
    for i, mat in enumerate(("terracotta_dark", "bronze", "terracotta_dark")):
        m.frustum(sxc - 0.1 + i * 0.06, yf - 0.035, z0 + 0.095, 0.014, 0.01, 0.03, mat, n=6)
    m.plain_box(sxc + 0.13, yf - 0.01, z0, 0.03, 0.012, 0.2, "timber_light")
    door(m, 0.11, yf - 0.004, z0, w=0.1, h=0.21)
    bench(m, 0.28, yf - 0.035, z0, 0.13)
    amphora(m, -0.41, yf - 0.05, z0)
    amphora(m, -0.41, yf + 0.03, z0, s=0.8)
    # balcony on brackets, with a board parapet and its own tiled pent roof on posts
    bx, bw, bd = -0.065, 0.55, 0.13
    zb = z0 + g + 0.016
    for x in (bx - bw / 2 + 0.03, bx, bx + bw / 2 - 0.03):
        m.beam((x, yf, zb - 0.1), (x, yf - bd + 0.01, zb - 0.02), 0.02, 0.02, "timber")
    m.box(bx, yf - bd / 2, zb, bw, bd, 0.02, "timber", bevel=0.004)
    zf = zb + 0.02
    yr = yf - bd + 0.01
    m.plain_box(bx, yr, zf, bw, 0.008, 0.06, "timber_light")
    m.plain_box(bx, yr, zf + 0.07, bw, 0.014, 0.014, "timber")
    for s in (-1, 1):
        xe = bx + s * (bw / 2 - 0.008)
        m.plain_box(xe, yf - bd / 2, zf, 0.008, bd, 0.06, "timber_light")
        m.plain_box(xe, yf - bd / 2, zf + 0.07, 0.014, bd, 0.014, "timber")
    for x in (bx - bw / 2 + 0.01, bx, bx + bw / 2 - 0.01):
        m.plain_box(x, yr, zf, 0.018, 0.018, 0.165, "timber")
    tiled_slope(m, (bx - bw / 2 - 0.03, yf, 0.56), (bx + bw / 2 + 0.03, yf, 0.56),
                (bx - bw / 2 - 0.03, yf - bd - 0.04, 0.51), (bx + bw / 2 + 0.03, yf - bd - 0.04, 0.51))
    # upper floor: tall shuttered door on to the balcony, shuttered windows
    window(m, -0.17, yf - 0.004, zf + 0.004, w=0.08, h=0.15)
    window(m, 0.07, yf - 0.004, 0.4, w=0.06, h=0.09)
    window(m, 0.3, yf - 0.004, 0.4, w=0.05, h=0.09)
    for s in (-1, 1):
        for y in (cy - 0.14, cy + 0.14):
            window(m, s * (sx / 2 + 0.004), y, 0.4, w=0.055, h=0.09, facing="side")
        window(m, s * (sx / 2 + 0.004), cy, 0.17, w=0.04, h=0.06, facing="side", shutters=False)
    for x in (-0.2, 0.2):
        window(m, x, cy + sy / 2 + 0.004, 0.4, w=0.055, h=0.09)
    return m


def house6():
    """A great town mansion: marble pilasters and cornices, a columned porch carrying a
    balustraded terrace, a pilastered upper floor under a tiled hip roof, statues at the door."""
    m = Model("house6")
    m.box(0, 0, 0, 0.94, 0.94, 0.012, "paving")
    cy, sx, sy = 0.08, 0.76, 0.6
    yf = cy - sy / 2
    m.box(0, cy, 0.012, sx + 0.06, sy + 0.06, 0.04, "stone_light", bevel=0.006)
    z0, g, u = 0.052, 0.38, 0.32
    walls(m, 0, cy, z0, sx, sy, g + u, dado="red", dado_h=0.11, cornice=False)
    for a in (-1, 1):
        for b in (-1, 1):
            m.box(a * (sx / 2 - 0.02), cy + b * (sy / 2 - 0.02), z0, 0.06, 0.06, g + u, "marble", bevel=0.005)
    m.box(0, cy, z0 + g, sx + 0.03, sy + 0.03, 0.022, "marble", bevel=0.004)
    top = z0 + g + u
    m.box(0, cy, top - 0.02, sx + 0.06, sy + 0.06, 0.03, "marble", bevel=0.005)
    m.hip(0, cy, top + 0.01, sx + 0.12, sy + 0.12, 0.2, "terracotta", ridge=0.28)
    for s in (-1, 1):
        m.ball(s * 0.14, cy, top + 0.235, 0.018, "bronze", seg=6, rings=4)
    # porch: steps, four columns, entablature, terrace with balustrade and potted shrubs
    pw, pd = 0.56, 0.17
    py = yf - pd / 2
    m.box(0, py, 0.012, pw, pd, 0.04, "stone_light", bevel=0.006)
    m.box(0, yf - pd - 0.02, 0.012, 0.3, 0.05, 0.022, "stone_light", bevel=0.005)
    for x in (-0.24, -0.09, 0.09, 0.24):
        m.column(x, yf - pd + 0.04, z0, 0.36, r=0.022)
    ze = z0 + 0.36
    m.box(0, py, ze, pw, pd, 0.04, "marble", bevel=0.005)
    zt = ze + 0.04
    yb = yf - pd + 0.015
    for x in (-0.265, -0.09, 0.09, 0.265):
        m.plain_box(x, yb, zt, 0.022, 0.022, 0.075, "marble")
    m.plain_box(0, yb, zt + 0.06, pw - 0.01, 0.018, 0.016, "marble")
    m.plain_box(0, yb, zt + 0.02, pw - 0.02, 0.01, 0.012, "marble")
    for s in (-1, 1):
        m.plain_box(s * 0.265, py + 0.005, zt + 0.06, 0.018, pd - 0.02, 0.016, "marble")
        m.plain_box(s * 0.265, py + 0.005, zt + 0.02, 0.01, pd - 0.02, 0.012, "marble")
        potted(m, s * 0.21, yf - 0.1, zt, s=0.8)
    door(m, 0, yf - 0.004, z0, w=0.12, h=0.25)
    # upper floor: door on to the terrace under a little pediment, windows between half-columns
    window(m, 0, yf - 0.004, zt + 0.008, w=0.09, h=0.18)
    m.gable(0, yf - 0.012, zt + 0.215, 0.18, 0.03, 0.04, "marble", axis="y")
    for s in (-1, 1):
        window(m, s * 0.25, yf - 0.004, 0.53, w=0.06, h=0.11)
        col(m, s * 0.135, yf - 0.014, zt, top - 0.02 - zt, r=0.015)
        window(m, s * 0.315, yf - 0.004, 0.24, w=0.04, h=0.07, shutters=False)
        for y in (cy - 0.14, cy + 0.14):
            window(m, s * (sx / 2 + 0.004), y, 0.53, w=0.06, h=0.11, facing="side")
            window(m, s * (sx / 2 + 0.004), y, 0.24, w=0.045, h=0.07, facing="side", shutters=False)
        window(m, s * 0.2, cy + sy / 2 + 0.004, 0.53, w=0.06, h=0.11)
        # bronze figures on plinths and cypresses in pots flank the steps
        statue(m, s * 0.37, yf - 0.09, 0.012)
        potted(m, s * 0.21, yf - pd - 0.03, 0.012, s=1.1, tall=True)
    return m


def baths():
    """Public baths: two barrel-vaulted halls and a domed hot room, the furnace and its sooty
    chimney with the fuel yard beside them, and a colonnaded court with an open pool in front."""
    m = Model("baths")
    m.box(0, 0, 0, 1.92, 1.92, 0.014, "paving")
    z0 = 0.044
    hy, hl, hh = 0.575, 0.65, 0.46
    yf = hy - hl / 2
    m.box(-0.4, hy, 0.014, 1.04, hl + 0.04, 0.03, "stone")
    for cx in (-0.65, -0.15):
        walls(m, cx, hy, z0, 0.5, hl, hh, dado="red", dado_h=0.11)
        vault(m, cx, hy, z0 + hh, 0.54, hl + 0.05, 0.21)
        arched_window(m, cx, hy + hl / 2 + 0.004, 0.2, w=0.1, h=0.25)
    door(m, -0.65, yf - 0.004, z0, w=0.12, h=0.22)
    arched_window(m, -0.65, yf - 0.004, 0.33, w=0.12, h=0.13)
    arched_window(m, -0.15, yf - 0.004, 0.2, w=0.11, h=0.26)
    for y in (hy - 0.16, hy + 0.16):
        arched_window(m, -0.904, y, 0.2, w=0.1, h=0.25, rot=math.pi / 2)
    # domed round hot room, joined to the halls by a low lobby
    dx, dy, dr = 0.52, 0.56, 0.33
    walls(m, 0.17, dy, 0.014, 0.22, 0.36, 0.42, dado="red", dado_h=0.14, cornice=False)
    m.box(0.17, dy, 0.434, 0.24, 0.4, 0.02, "terracotta", bevel=0.004)
    m.lathe(dx, dy, [(0.014, dr), (0.52, dr)], "plaster", n=16)
    m.lathe(dx, dy, [(0.014, dr + 0.006), (0.154, dr + 0.006)], "red", n=16)
    m.lathe(dx, dy, [(0.5, dr + 0.006), (0.505, dr + 0.022), (0.53, dr + 0.022)], "stone_light", n=16)
    dome = [(0.53 + 0.25 * math.sin(t), (dr + 0.005) * math.cos(t)) for t in (0.0, 0.3, 0.6, 0.9, 1.15, 1.38)]
    m.lathe(dx, dy, dome, "stone_light", n=16)
    zc = dome[-1][0]
    m.lathe(dx, dy, [(zc - 0.004, 0.085), (zc + 0.014, 0.08), (zc + 0.014, 0.05)], "stone", n=12)
    m.lathe(dx, dy, [(zc, 0.052), (zc + 0.008, 0.052)], "dark", n=12)
    for deg in (-125, -20, 15, 50):
        a = math.radians(deg)
        arched_window(m, dx + math.cos(a) * (dr - 0.001), dy + math.sin(a) * (dr - 0.001), 0.24, w=0.075, h=0.2, rot=a + math.pi / 2)
    # furnace house against the hot room: stoke hole, soot, chimney, fuel
    fx, fy = 0.6, 0.16
    m.box(fx, fy, 0.014, 0.32, 0.2, 0.22, "plaster_warm", bevel=0.006)
    tiled_slope(m, (fx - 0.19, fy + 0.11, 0.3), (fx + 0.19, fy + 0.11, 0.3), (fx - 0.19, fy - 0.14, 0.235), (fx + 0.19, fy - 0.14, 0.235))
    arch(m, fx - 0.04, fy - 0.1, 0.014, 0.13, 0.15, "stone_dark", depth=0.02)
    arch(m, fx - 0.04, fy - 0.103, 0.014, 0.09, 0.115, "char", depth=0.024)
    m.plain_box(fx - 0.04, fy - 0.101, 0.165, 0.1, 0.006, 0.055, "stone_dark")
    m.plain_box(fx - 0.04, fy - 0.103, 0.165, 0.06, 0.006, 0.04, "char")
    chx, chy = 0.77, 0.27
    m.box(chx, chy, 0.014, 0.085, 0.085, 0.64, "stone", bevel=0.006)
    m.box(chx, chy, 0.57, 0.095, 0.095, 0.07, "stone_dark", bevel=0.005)
    m.plain_box(chx, chy, 0.64, 0.105, 0.105, 0.016, "char")
    ring_seg(m, dx, dy, dr - 0.004, dr + 0.004, 0.2, 0.5, math.radians(-76), math.radians(-30), "stone_dark", n=4)
    ring_seg(m, dx, dy, dr - 0.004, dr + 0.007, 0.3, 0.5, math.radians(-62), math.radians(-44), "char", n=2)
    woodpile(m, 0.55, -0.2, z=0.014, rot=0.15, n=5)
    woodpile(m, 0.72, -0.42, z=0.014, rot=1.45, n=5)
    woodpile(m, 0.52, -0.6, z=0.014, rot=0.0, n=4)
    m.frustum(0.74, -0.14, 0.014, 0.04, 0.036, 0.05, "timber", n=8)
    m.box(0.74, -0.14, 0.064, 0.012, 0.05, 0.02, "stone_dark", rot=0.5)
    # fuel yard wall
    m.box(0.905, -0.4, 0.014, 0.03, 1.04, 0.2, "plaster_warm", bevel=0.005)
    m.box(0.6, -0.905, 0.014, 0.58, 0.03, 0.2, "plaster_warm", bevel=0.005)
    m.plain_box(0.905, -0.4, 0.214, 0.045, 1.05, 0.012, "terracotta")
    m.plain_box(0.595, -0.905, 0.214, 0.57, 0.045, 0.012, "terracotta")
    # court: high side walls with pent-roofed colonnades, open colonnade and gabled portico to the street
    ccx, xl, xr = -0.3, -0.9, 0.3
    y0c = -0.9
    clen = yf - y0c
    ccy = (yf + y0c) / 2
    for s, xw in ((-1, xl), (1, xr)):
        xin = xw - s * 0.015
        m.box(xin, ccy, 0.014, 0.03, clen, 0.39, "plaster", bevel=0.005)
        m.box(xin, ccy, 0.014, 0.038, clen + 0.004, 0.1, "red", bevel=0.003)
        xc = xw - s * 0.18
        for y in (-0.72, -0.44, -0.16, 0.12):
            col(m, xc, y, 0.014, 0.3, r=0.022)
        m.box(xc, ccy, 0.314, 0.045, clen, 0.025, "timber")
        tiled_slope(m, (xw, yf, 0.42), (xw, y0c, 0.42), (xw - s * 0.22, yf, 0.345), (xw - s * 0.22, y0c, 0.345))
    # pool: kerb and water
    px, py, pw, pl = ccx, -0.32, 0.5, 0.6
    for s in (-1, 1):
        m.box(px + s * (pw / 2 + 0.025), py, 0.014, 0.05, pl + 0.1, 0.045, "stone_light", bevel=0.006)
        m.box(px, py + s * (pl / 2 + 0.025), 0.014, pw + 0.1, 0.05, 0.045, "stone_light", bevel=0.006)
    m.plain_box(px, py, 0.014, pw + 0.01, pl + 0.01, 0.026, "water")
    # street colonnade and entrance portico
    ys = -0.85
    m.box(ccx, ys, 0.014, xr - xl - 0.07, 0.07, 0.03, "stone_light", bevel=0.005)
    for x in (-0.8, -0.62, 0.02, 0.2):
        col(m, x, ys, 0.044, 0.28, r=0.022)
    for s in (-1, 1):
        m.box(ccx + s * 0.41, ys, 0.324, 0.32, 0.06, 0.03, "marble", bevel=0.004)
    for x in (ccx - 0.2, ccx - 0.07, ccx + 0.07, ccx + 0.2):
        m.column(x, ys - 0.02, 0.044, 0.4, r=0.028)
    m.box(ccx, ys, 0.444, 0.5, 0.17, 0.04, "marble", bevel=0.005)
    m.gable(ccx, ys, 0.484, 0.56, 0.2, 0.13, "terracotta", axis="y", fill="marble", overhang=0.02)
    m.box(ccx, ys - 0.07, 0.014, 0.4, 0.05, 0.016, "stone_light", bevel=0.004)
    # court furniture: a washing basin on a stand, benches along the walls
    m.lathe(0.02, 0.1, [(0.014, 0.03), (0.03, 0.014), (0.09, 0.012), (0.11, 0.055), (0.12, 0.055), (0.12, 0.045)], "marble", n=10)
    m.lathe(0.02, 0.1, [(0.118, 0.046), (0.124, 0.046)], "water", n=10)
    bench(m, -0.82, -0.3, 0.014, 0.3, along="y", mat="stone_light")
    bench(m, 0.22, -0.3, 0.014, 0.3, along="y", mat="stone_light")
    return m


def clinic():
    """A doctor's shop: a single-storey house with a wide counter open to the street, shelves of
    jars and drying herbs inside the opening, a herb bed, pots and a waiting bench outside."""
    m = Model("clinic")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    cy, sx, sy = 0.13, 0.72, 0.46
    yf = cy - sy / 2
    m.box(0, cy, 0.012, sx + 0.04, sy + 0.04, 0.028, "stone")
    z0, h = 0.04, 0.3
    walls(m, 0, cy, z0, sx, sy, h, dado="blue", dado_h=0.09)
    m.gable(0, cy, z0 + h, sx + 0.12, sy + 0.1, 0.15, "terracotta", axis="x")
    # the open shop front
    ox, ow, oh = -0.14, 0.36, 0.23
    m.box(ox, yf - 0.002, z0, ow, 0.014, oh, "dark")
    m.box(ox, yf - 0.006, z0 + oh, ow + 0.05, 0.026, 0.022, "timber")
    for s in (-1, 1):
        m.plain_box(ox + s * (ow / 2 + 0.008), yf - 0.006, z0, 0.02, 0.022, oh, "timber")
    m.box(ox, yf - 0.04, z0 - 0.028, ow - 0.04, 0.06, 0.1, "stone_light", bevel=0.006)
    m.plain_box(ox, yf - 0.04, z0 + 0.072, ow - 0.02, 0.075, 0.01, "marble")
    zt = z0 + 0.082
    m.lathe(ox - 0.1, yf - 0.04, [(zt, 0.012), (zt + 0.02, 0.02), (zt + 0.022, 0.016)], "bronze", n=8)
    m.plain_box(ox - 0.09, yf - 0.04, zt + 0.015, 0.006, 0.006, 0.03, "timber", rot=0.4)
    m.frustum(ox + 0.02, yf - 0.045, zt, 0.013, 0.009, 0.032, "terracotta_dark", n=6)
    m.frustum(ox + 0.07, yf - 0.035, zt, 0.011, 0.008, 0.026, "blue", n=6)
    m.plain_box(ox + 0.125, yf - 0.04, zt, 0.04, 0.03, 0.006, "linen", rot=0.3)
    # shelves of jars seen through the opening, bunches of herbs hung from the lintel
    jars = ("terracotta_dark", "white", "blue", "bronze", "ochre", "green_dark", "terracotta_dark")
    for row, zs in enumerate((z0 + 0.125, z0 + 0.178)):
        m.plain_box(ox, yf - 0.014, zs, ow - 0.03, 0.022, 0.008, "timber_light")
        for i in range(7):
            m.frustum(ox - 0.135 + i * 0.045, yf - 0.016, zs + 0.008, 0.011, 0.008, 0.028, jars[(i + row * 3) % 7], n=6)
    for i in range(5):
        x = ox - 0.13 + i * 0.065
        m.lathe(x, yf - 0.016, [(z0 + oh - 0.045, 0.004), (z0 + oh - 0.035, 0.012), (z0 + oh, 0.004)], "green_dark" if i % 2 else "green", n=6)
    door(m, 0.21, yf - 0.004, z0 - 0.028, w=0.1, h=0.228)
    window(m, sx / 2 + 0.004, cy, 0.18, w=0.05, h=0.08, facing="side")
    window(m, -sx / 2 - 0.004, cy, 0.18, w=0.05, h=0.08, facing="side")
    window(m, 0.0, cy + sy / 2 + 0.004, 0.18, w=0.05, h=0.08, shutters=False)
    # outside: waiting bench, herb bed with a stone kerb, pots
    bench(m, -0.2, -0.36, 0.012, 0.24)
    bx, by = 0.2, -0.33
    m.box(bx, by, 0.012, 0.36, 0.16, 0.03, "stone", bevel=0.006)
    m.box(bx, by, 0.02, 0.32, 0.12, 0.028, "soil", bevel=0.006)
    herbs = ("green", "green_dark", "purple", "green", "white", "green_dark", "green", "purple")
    for i in range(8):
        hx = bx - 0.125 + (i // 2) * 0.083
        hy_ = by - 0.028 + (i % 2) * 0.056
        m.ball(hx, hy_, 0.06, 0.024 if herbs[i].startswith("green") else 0.016, herbs[i], seg=6, rings=4)
    potted(m, 0.33, yf - 0.04, 0.012, s=0.9)
    potted(m, -0.4, yf - 0.04, 0.012, s=1.0, plant="green")
    potted(m, -0.4, yf - 0.11, 0.012, s=0.8)
    amphora(m, 0.4, yf - 0.05, 0.012, s=0.8)
    return m


def school():
    """A school: a tiled hall with a columned porch where the class sits on benches before the
    master's chair, a table of tablets and scrolls, and a walled yard with a shade tree and a herm."""
    m = Model("school")
    m.box(0, 0, 0, 1.92, 1.92, 0.014, "paving")
    hy, hsx, hsy = 0.58, 1.6, 0.56
    yf = hy - hsy / 2
    yc = 0.0
    m.box(0, 0.42, 0.014, 1.7, 0.98, 0.03, "stone_light", bevel=0.006)
    z0, h = 0.044, 0.44
    walls(m, 0, hy, z0, hsx, hsy, h, dado="red", dado_h=0.11)
    m.gable(0, hy, z0 + h, hsx + 0.12, hsy + 0.12, 0.2, "terracotta", axis="x")
    door(m, 0, yf - 0.004, z0, w=0.16, h=0.27)
    for x in (-0.5, 0.5):
        window(m, x, yf - 0.004, 0.24, w=0.08, h=0.1)
    for s in (-1, 1):
        window(m, s * (hsx / 2 + 0.004), hy, 0.24, w=0.07, h=0.1, facing="side")
        window(m, s * 0.4, hy + hsy / 2 + 0.004, 0.24, w=0.07, h=0.1, shutters=False)
    # porch
    for i in range(6):
        m.column(-0.75 + i * 0.3, yc, z0, 0.3, mat="stone_light", r=0.026)
    m.box(0, yc, z0 + 0.3, 1.6, 0.06, 0.03, "timber")
    tiled_slope(m, (-0.84, yf, 0.455), (0.84, yf, 0.455), (-0.84, yc - 0.06, 0.39), (0.84, yc - 0.06, 0.39))
    for s in (-1, 1):
        m.beam((s * 0.8, yf, 0.39), (s * 0.8, yc, 0.374), 0.03, 0.025, "timber")
    # the class: benches facing the master's high-backed chair
    for x in (-0.64, -0.5, -0.36, -0.22):
        bench(m, x, 0.14, z0, 0.2, along="y")
    m.box(0.25, 0.14, z0, 0.065, 0.07, 0.05, "timber", bevel=0.005)
    m.plain_box(0.285, 0.14, z0, 0.014, 0.07, 0.14, "timber")
    for s in (-1, 1):
        m.plain_box(0.25, 0.14 + s * 0.035, z0 + 0.05, 0.06, 0.01, 0.03, "timber")
    # table with wax tablets and scrolls, and a pigeonhole rack of scrolls
    tx, ty = 0.5, 0.1
    m.plain_box(tx, ty, z0 + 0.07, 0.22, 0.11, 0.012, "timber_light")
    for a in (-1, 1):
        for b in (-1, 1):
            m.plain_box(tx + a * 0.095, ty + b * 0.04, z0, 0.014, 0.014, 0.07, "timber")
    zt = z0 + 0.082
    for dx_, r in ((-0.07, 0.2), (-0.015, -0.3)):
        m.plain_box(tx + dx_, ty - 0.01, zt, 0.045, 0.034, 0.006, "timber", rot=r)
        m.plain_box(tx + dx_, ty - 0.01, zt + 0.006, 0.035, 0.024, 0.002, "dark", rot=r)
    for i in range(3):
        m.capsule((tx + 0.04, ty - 0.03 + i * 0.022, zt + 0.007), (tx + 0.095, ty - 0.02 + i * 0.022, zt + 0.007), 0.007, 0.007, "linen", n=6)
    rx, ry = 0.7, 0.12
    m.box(rx, ry, z0, 0.15, 0.06, 0.17, "timber", bevel=0.004)
    m.plain_box(rx, ry - 0.029, z0 + 0.012, 0.13, 0.006, 0.146, "dark")
    for i in range(3):
        for j in range(3):
            m.plain_box(rx - 0.042 + i * 0.042, ry - 0.033, z0 + 0.024 + j * 0.047, 0.026, 0.008, 0.026, "linen")
    # walled yard with a gate
    m.box(0, -0.48, 0.014, 1.68, 0.76, 0.008, "soil_light")
    wh = 0.17
    segs = [(-0.885, -0.48, 0.04, 0.86), (0.885, -0.48, 0.04, 0.86), (-0.515, -0.89, 0.69, 0.04), (0.515, -0.89, 0.69, 0.04)]
    for (x, y, wx, wy) in segs:
        m.box(x, y, 0.014, wx, wy, wh, "plaster_warm", bevel=0.006)
        m.plain_box(x, y, 0.014 + wh, wx + (0.02 if wx < wy else -0.03), wy + 0.02, 0.014, "terracotta")
    for s in (-1, 1):
        m.box(s * 0.165, -0.89, 0.014, 0.07, 0.07, 0.25, "stone_light", bevel=0.006)
        m.ball(s * 0.165, -0.89, 0.285, 0.028, "stone_light", seg=8, rings=5)
        potted(m, s * 0.27, -0.83, 0.014, s=1.1)
    # shade tree, herm, benches
    tx, ty = -0.5, -0.45
    m.lathe(tx, ty, [(0.014, 0.034), (0.1, 0.022), (0.22, 0.026)], "timber", n=8)
    for (ox, oy, oz, r, mat) in ((0, 0, 0.32, 0.14, "green"), (0.1, 0.05, 0.27, 0.1, "green_dark"), (-0.09, -0.05, 0.28, 0.1, "green_dark"), (0.02, -0.08, 0.36, 0.09, "green")):
        m.ball(tx + ox, ty + oy, oz, r, mat, sz=0.8, seg=8, rings=5)
    m.lathe(tx, ty, [(0.014, 0.16), (0.03, 0.16), (0.03, 0.12), (0.014, 0.12)], "stone_light", n=12)
    hx, hy_ = 0.55, -0.42
    m.box(hx, hy_, 0.014, 0.08, 0.08, 0.025, "stone_light", bevel=0.005)
    m.box(hx, hy_, 0.039, 0.05, 0.045, 0.15, "stone_light", bevel=0.005)
    m.ball(hx, hy_, 0.21, 0.026, "marble", seg=8, rings=5)
    bench(m, 0.78, -0.45, 0.014, 0.3, along="y", mat="stone_light")
    bench(m, 0.2, -0.3, 0.014, 0.24, along="x")
    return m


def theatre():
    """A small theatre: a half-round of stone seats on an arcaded outer wall, a flat orchestra, a
    raised stage before a two-storey columned scene wall with three doors, and a portico behind."""
    m = Model("theatre")
    m.box(0, 0, 0, 2.9, 2.9, 0.014, "paving")
    cx, cy = 0.0, 0.18
    a0, a1 = math.pi, 2 * math.pi
    r_in, r_seat, r_out = 0.46, 1.28, 1.4
    # orchestra
    m.lathe(cx, cy, [(0.014, 0.52), (0.026, 0.52)], "marble", n=20)
    m.lathe(cx, cy, [(0.026, 0.24), (0.03, 0.24)], "stone_light", n=16)
    # seating
    tiers = 9
    step = (r_seat - r_in) / tiers
    for k in range(tiers):
        r0 = r_in + k * step
        ring_seg(m, cx, cy, r0, r0 + step, 0.014, 0.09 + k * 0.06, a0, a1, "stone_light", n=20)
    for i in range(1, 6):
        a = a0 + i * math.pi / 6
        m.beam((cx + math.cos(a) * r_in, cy + math.sin(a) * r_in, 0.03),
               (cx + math.cos(a) * r_seat, cy + math.sin(a) * r_seat, 0.57), 0.09, 0.065, "stone")
    # outer wall: two storeys of arches between pilasters
    wall_h = 0.7
    ring_seg(m, cx, cy, r_seat, r_out, 0.014, wall_h, a0, a1, "stone", n=22)
    ring_seg(m, cx, cy, r_out - 0.01, r_out + 0.015, 0.37, 0.39, a0, a1, "stone_light", n=22)
    ring_seg(m, cx, cy, r_seat - 0.01, r_out + 0.02, wall_h, wall_h + 0.03, a0, a1, "stone_light", n=22)
    bays = 11
    for i in range(bays):
        a = a0 + (i + 0.5) * math.pi / bays
        x, y = cx + math.cos(a) * (r_out - 0.004), cy + math.sin(a) * (r_out - 0.004)
        arch(m, x, y, 0.014, 0.15, 0.27, "dark", rot=a + math.pi / 2, depth=0.024)
        arch(m, x, y, 0.43, 0.1, 0.17, "dark", rot=a + math.pi / 2, depth=0.024)
    for i in range(bays + 1):
        a = a0 + i * math.pi / bays
        a = min(max(a, a0 + 0.02), a1 - 0.02)
        m.plain_box(cx + math.cos(a) * (r_out + 0.002), cy + math.sin(a) * (r_out + 0.002), 0.014, 0.05, 0.03, wall_h, "stone_light", rot=a + math.pi / 2)
    # stage
    ys = cy + 0.12
    m.box(0, ys + 0.17, 0.014, 1.9, 0.34, 0.11, "stone_light", bevel=0.006)
    m.plain_box(0, ys + 0.17, 0.124, 1.86, 0.32, 0.012, "timber_light")
    zs = 0.136
    for i in range(7):
        m.plain_box(-0.72 + i * 0.24, ys - 0.002, 0.03, 0.11, 0.008, 0.07, "red" if i % 2 else "dark")
    # scene wall
    yw = ys + 0.34
    wt = 0.12
    wall_top = 0.775
    m.box(0, yw + wt / 2, 0.014, 1.9, wt, wall_top - 0.014, "plaster", bevel=0.006)
    arch(m, 0, yw - 0.001, zs, 0.21, 0.32, "marble", depth=0.016)
    arch(m, 0, yw - 0.002, zs, 0.17, 0.3, "dark", depth=0.024)
    for s in (-1, 1):
        m.plain_box(s * 0.5, yw - 0.001, zs, 0.15, 0.016, 0.245, "marble")
        m.plain_box(s * 0.5, yw - 0.002, zs, 0.11, 0.024, 0.225, "dark")
    xs = (0.14, 0.33, 0.67, 0.86)
    lo_h, up_h = 0.32, 0.24
    ze = zs + lo_h
    zu = ze + 0.035
    for s in (-1, 1):
        for x in xs:
            col(m, s * x, yw - 0.045, zs, lo_h, r=0.022)
            col(m, s * x, yw - 0.045, zu, up_h, r=0.018)
        for x in (0.235, 0.765):
            m.plain_box(s * x, yw - 0.001, zs + 0.04, 0.11, 0.008, 0.24, "red")
            m.plain_box(s * x, yw - 0.001, zu + 0.03, 0.11, 0.008, 0.17, "ochre")
    m.box(0, yw - 0.04, ze, 1.86, 0.1, 0.035, "marble", bevel=0.004)
    m.box(0, yw - 0.04, zu + up_h, 1.86, 0.1, 0.03, "marble", bevel=0.004)
    m.box(0, yw + wt / 2 - 0.02, wall_top, 1.94, wt + 0.08, 0.025, "marble", bevel=0.004)
    m.gable(0, yw - 0.03, wall_top + 0.025, 0.5, 0.1, 0.1, "marble", axis="y")
    for x in (-0.5, 0.0, 0.5):
        arch(m, x, yw - 0.001, zu + 0.02, 0.1, 0.19, "dark", depth=0.02)
        m.lathe(x, yw - 0.03, [(zu, 0.02), (zu + 0.05, 0.015), (zu + 0.085, 0.021), (zu + 0.105, 0.01)], "bronze", n=8, sy=0.7)
        m.ball(x, yw - 0.03, zu + 0.12, 0.016, "bronze", seg=6, rings=4)
    # rooms behind the scene and the two wings that close the stage
    yb = yw + wt
    m.box(0, yb + 0.11, 0.014, 1.9, 0.22, 0.56, "plaster", bevel=0.006)
    m.box(0, yb + 0.11, 0.014, 1.908, 0.228, 0.1, "red", bevel=0.004)
    tiled_slope(m, (-0.96, yb, 0.66), (0.96, yb, 0.66), (-0.96, yb + 0.25, 0.575), (0.96, yb + 0.25, 0.575))
    for x in (-0.6, 0.0, 0.6):
        arch(m, x, yb + 0.221, 0.014, 0.13, 0.24, "dark", depth=0.02)
    wy = (ys + yb + 0.22) / 2
    wl = yb + 0.22 - ys
    for s in (-1, 1):
        wx = s * 1.165
        walls(m, wx, wy, 0.014, 0.43, wl, 0.8, dado="red", dado_h=0.1)
        m.hip(wx, wy, 0.814, 0.52, wl + 0.08, 0.15, "terracotta", ridge=0.3, axis="y")
        m.plain_box(s * 0.949, ys + 0.2, zs, 0.02, 0.1, 0.2, "dark")
        m.plain_box(s * 0.947, ys + 0.2, zs + 0.2, 0.02, 0.14, 0.02, "marble")
        arched_window(m, wx, ys - 0.004, 0.4, w=0.09, h=0.22)
        arch(m, wx, ys - 0.003, 0.014, 0.13, 0.25, "dark", depth=0.02)
        for y in (wy - 0.17, wy + 0.17):
            arched_window(m, s * 1.384, y, 0.4, w=0.09, h=0.22, rot=math.pi / 2)
    # portico behind the scene building
    yp = yb + 0.22
    m.box(0, yp + 0.12, 0.014, 2.7, 0.26, 0.02, "stone_light", bevel=0.005)
    for i in range(9):
        col(m, -1.28 + i * 0.32, yp + 0.2, 0.034, 0.3, r=0.024, mat="stone_light")
    m.box(0, yp + 0.2, 0.334, 2.64, 0.05, 0.025, "timber")
    tiled_slope(m, (-1.36, yp, 0.44), (1.36, yp, 0.44), (-1.36, yp + 0.25, 0.37), (1.36, yp + 0.25, 0.37))
    # cypresses and statues in the corners left by the curve
    for s in (-1, 1):
        cypress(m, s * 1.32, -1.3, 0.014, h=0.42)
        cypress(m, s * 1.14, -1.34, 0.014, h=0.34)
        statue(m, s * 1.3, -1.08, 0.014, s=1.2)
    return m


def garden():
    """A small public garden: clipped box hedges round four beds, gravel walks crossing at a
    basin, flowers and shrubs, a cypress, a statue on a plinth and a stone seat."""
    m = Model("garden")
    m.box(0, 0, 0, 0.92, 0.92, 0.012, "paving")
    m.box(0, 0, 0.012, 0.86, 0.86, 0.006, "plaster_warm", bevel=0.002)
    q, bs, ht = 0.255, 0.3, 0.03
    for a in (-1, 1):
        for b in (-1, 1):
            qx, qy = a * q, b * q
            m.box(qx, qy, 0.012, bs - 0.02, bs - 0.02, 0.022, "green", bevel=0.006)
            for s in (-1, 1):
                m.box(qx + s * (bs / 2 - ht / 2), qy, 0.012, ht, bs, 0.06, "green_dark", bevel=0.01)
                m.box(qx, qy + s * (bs / 2 - ht / 2), 0.012, bs, ht, 0.06, "green_dark", bevel=0.01)
    # basin with a little fountain where the walks cross
    m.lathe(0, 0, [(0.012, 0.1), (0.055, 0.095), (0.055, 0.075), (0.034, 0.075)], "stone_light", n=12)
    m.lathe(0, 0, [(0.034, 0.076), (0.045, 0.076)], "water", n=12)
    m.lathe(0, 0, [(0.04, 0.016), (0.1, 0.01), (0.108, 0.034), (0.116, 0.036), (0.116, 0.028)], "marble", n=8)
    m.ball(0, 0, 0.125, 0.011, "bronze", seg=6, rings=4)
    # planting
    cypress(m, -q, q, 0.02, h=0.36)
    statue(m, q, q, 0.02, s=0.95, mat="marble")
    flowers = ("red", "white", "purple", "ochre")
    for a in (-1, 1):
        m.ball(a * q, -q, 0.065, 0.055, "green", sz=0.8, seg=8, rings=5)
        for i in range(6):
            ang = i * math.pi / 3 + 0.3
            m.ball(a * q + math.cos(ang) * 0.085, -q + math.sin(ang) * 0.085, 0.048, 0.015, flowers[(i + (a > 0)) % 4], seg=6, rings=4)
        for i in range(4):
            ang = i * math.pi / 2 + 0.6
            m.ball(a * q + math.cos(ang) * 0.085, q + math.sin(ang) * 0.085, 0.048, 0.015, flowers[(i + 2 * (a > 0)) % 4], seg=6, rings=4)
    # stone seat at the head of the walk, pots at the street end
    bench(m, 0, 0.405, 0.018, 0.1, along="x", mat="stone_light")
    for s in (-1, 1):
        potted(m, s * 0.075, -0.41, 0.018, s=0.85, plant="green")
    return m


def slab(m, sx, sy, h, mat, step=0.21):
    """A big ground slab centred on the origin: the top is a coarse grid so it takes contact shading,
    the edges follow it, and there is no underside."""
    nx, ny = max(1, int(round(sx / step))), max(1, int(round(sy / step)))
    verts = [(-sx / 2 + sx * i / nx, -sy / 2 + sy * j / ny, h) for j in range(ny + 1) for i in range(nx + 1)]
    idx = lambda i, j: j * (nx + 1) + i
    faces = [(idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)) for j in range(ny) for i in range(nx)]
    rim = [idx(i, 0) for i in range(nx)] + [idx(nx, j) for j in range(ny)]
    rim += [idx(i, ny) for i in range(nx, 0, -1)] + [idx(0, j) for j in range(ny, 0, -1)]
    base = len(verts)
    verts += [(verts[k][0], verts[k][1], 0.0) for k in rim]
    for a in range(len(rim)):
        b = (a + 1) % len(rim)
        faces.append((rim[b], rim[a], base + a, base + b))
    m._add(verts, faces, mat)


def eloop(m, cx, cy, e, section, mat, n=32, phase=0.0):
    """Sweep a closed (radius, z) section round an oval whose Y half-axis is e longer than its X half-axis."""
    k = len(section)
    verts = []
    for i in range(n):
        t = phase + i * 2 * math.pi / n
        ct, st = math.cos(t), math.sin(t)
        verts += [(cx + r * ct, cy + (r + e) * st, z) for r, z in section]
    faces = []
    for i in range(n):
        a, b = i * k, ((i + 1) % n) * k
        for j in range(k):
            j2 = (j + 1) % k
            faces.append((a + j, b + j, b + j2, a + j2))
    m._add(verts, faces, mat)


def sheet(m, a, b, c, d, mat, t=0.006):
    """A thin flat panel through four corners given in order (cloth, awnings)."""
    top = [a, b, c, d]
    verts = top + [(x, y, z - t) for (x, y, z) in top]
    m._add(verts, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], mat)


def disc(m, x, y, z, r, mat, depth=0.008, n=10):
    """An upright round plate facing -Y, centred at height z."""
    verts = []
    for d in (-depth / 2, depth / 2):
        for i in range(n):
            a = i * 2 * math.pi / n
            verts.append((x + math.cos(a) * r, y + d, z + math.sin(a) * r))
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    m._add(verts, faces, mat)


def gcol(m, x, y, z0, h, r=0.05, mat="marble", n=10):
    """A large column with a little swelling to the shaft, a moulded base and a spreading capital."""
    m.plain_box(x, y, z0, r * 2.7, r * 2.7, r * 0.4, mat)
    zc = z0 + h - r * 0.45
    m.lathe(x, y, [(z0 + r * 0.4, r * 1.2), (z0 + r * 0.8, r), (z0 + h * 0.45, r * 0.97), (zc - r * 0.55, r * 0.82),
                   (zc, r * 1.22)], mat, n=n)
    m.plain_box(x, y, zc, r * 2.7, r * 2.7, r * 0.45, mat)


def seated(m, x, y, z, s=1.0, mat="bronze"):
    """A figure seated on a block, facing -Y, a scroll across its knees."""
    m.plain_box(x, y + 0.012 * s, z, 0.055 * s, 0.05 * s, 0.05 * s, mat)
    m.plain_box(x, y - 0.022 * s, z + 0.036 * s, 0.05 * s, 0.05 * s, 0.024 * s, mat)
    m.plain_box(x, y - 0.04 * s, z, 0.046 * s, 0.022 * s, 0.04 * s, mat)
    zb = z + 0.05 * s
    m.lathe(x, y + 0.01 * s, [(zb, 0.026 * s), (zb + 0.04 * s, 0.022 * s), (zb + 0.07 * s, 0.027 * s), (zb + 0.085 * s, 0.012 * s)], mat, n=8, sy=0.75)
    m.ball(x, y + 0.006 * s, zb + 0.102 * s, 0.018 * s, mat, seg=8, rings=5)
    m.capsule((x - 0.03 * s, y - 0.03 * s, z + 0.066 * s), (x + 0.03 * s, y - 0.03 * s, z + 0.066 * s), 0.007 * s, 0.007 * s, "linen", n=6)


def acroterion(m, x, y, z, s=1.0, mat="bronze"):
    """A leaf-shaped roof ornament."""
    m.lathe(x, y, [(z, 0.022 * s), (z + 0.02 * s, 0.012 * s), (z + 0.055 * s, 0.03 * s), (z + 0.1 * s, 0.003 * s)], mat, n=8, sy=0.5)


def bronze_door(m, x, y, z, w, h):
    """Tall double doors of bronze in a marble frame under a cornice. (x, y) is on the wall face."""
    m.plain_box(x, y, z, w, 0.014, h, "bronze")
    m.plain_box(x, y, z, 0.006, 0.018, h, "dark")
    for s in (-1, 1):
        m.plain_box(x + s * (w * 0.5 + 0.012), y, z, 0.024, 0.024, h + 0.012, "marble")
        for k in (0.3, 0.7):
            m.plain_box(x + s * w * 0.25, y, z + h * k - 0.006, w * 0.3, 0.02, 0.012, "ochre")
    m.plain_box(x, y, z + h, w + 0.075, 0.032, 0.022, "marble")


def house7():
    """A great house: three storeys, the ground floor faced in coursed marble with a columned
    doorway, a top-floor loggia open to the street under the eaves, and a belvedere room
    rising through the roof. Bronze finials on the ridge, the corners and the tower."""
    m = Model("house7")
    m.box(0, 0, 0, 0.94, 0.94, 0.012, "paving")
    cy, sx, sy = 0.085, 0.78, 0.6
    yf, yb = cy - sy / 2, cy + sy / 2
    m.box(0, cy, 0.012, sx + 0.06, sy + 0.06, 0.04, "stone_light", bevel=0.006)
    z0, g, f1, f2 = 0.052, 0.34, 0.26, 0.22
    z1, z2 = z0 + g, z0 + g + f1
    top = z2 + f2
    # ground floor: marble in courses on a darker plinth
    m.box(0, cy, z0, sx, sy, g, "marble", bevel=0.006)
    m.plain_box(0, cy, z0, sx + 0.016, sy + 0.016, 0.045, "stone")
    for k in range(1, 4):
        m.plain_box(0, cy, z0 + 0.045 + k * 0.072, sx + 0.005, sy + 0.005, 0.005, "stone_light")
    m.box(0, cy, z1 - 0.004, sx + 0.04, sy + 0.04, 0.026, "marble", bevel=0.004)
    # first floor: plaster between marble corner piers
    walls(m, 0, cy, z1, sx, sy, f1, dado="ochre", dado_h=0.05, cornice=False)
    for a in (-1, 1):
        for b in (-1, 1):
            m.box(a * (sx / 2 - 0.02), cy + b * (sy / 2 - 0.02), z1, 0.06, 0.06, f1, "marble", bevel=0.005)
    m.box(0, cy, z2 - 0.004, sx + 0.04, sy + 0.04, 0.026, "marble", bevel=0.004)
    # top floor set back behind a loggia
    zl = z2 + 0.022
    ld = 0.15
    ry = cy + ld / 2
    walls(m, 0, ry, z2, sx, sy - ld, f2, dado=None, cornice=False)
    yl = yf + ld
    m.plain_box(0, yl - 0.002, zl, sx - 0.1, 0.006, f2 - 0.05, "red")
    m.plain_box(0, yl - 0.004, zl, sx - 0.1, 0.006, 0.04, "ochre")
    m.plain_box(0, yl - 0.006, zl, 0.085, 0.01, 0.15, "dark")
    m.plain_box(0, yl - 0.007, zl + 0.15, 0.11, 0.014, 0.012, "timber")
    for s in (-1, 1):
        m.plain_box(s * 0.06, yl - 0.008, zl, 0.035, 0.008, 0.15, "timber_light")
        m.plain_box(s * 0.24, yl - 0.006, zl + 0.05, 0.06, 0.01, 0.08, "dark")
        m.plain_box(s * 0.24, yl - 0.007, zl + 0.13, 0.08, 0.014, 0.01, "timber")
    xs = (-0.365, -0.1825, 0.0, 0.1825, 0.365)
    for x in xs:
        col(m, x, yf + 0.025, zl, top - 0.02 - zl, r=0.019)
    for x in (-0.27375, -0.09125, 0.09125, 0.27375):
        m.plain_box(x, yf + 0.022, zl + 0.05, 0.15, 0.012, 0.012, "marble")
        m.plain_box(x, yf + 0.022, zl, 0.14, 0.008, 0.05, "stone_light")
    for s in (-1, 1):
        m.plain_box(s * 0.365, yf + ld / 2 + 0.012, zl + 0.05, 0.012, ld - 0.04, 0.012, "marble")
        m.plain_box(s * 0.365, yf + ld / 2 + 0.012, zl, 0.008, ld - 0.04, 0.05, "stone_light")
        potted(m, s * 0.3, yf + 0.09, zl, s=0.75)
    m.box(0, cy, top - 0.02, sx + 0.06, sy + 0.06, 0.03, "marble", bevel=0.005)
    rz = top + 0.01
    m.hip(0, cy, rz, sx + 0.11, sy + 0.1, 0.17, "terracotta", ridge=0.3)
    # belvedere
    tx, ty, tw = -0.2, cy + 0.13, 0.25
    tb, tt = top, top + 0.37
    m.box(tx, ty, tb, tw, tw, tt - tb, "plaster", bevel=0.005)
    m.plain_box(tx, ty, tt - 0.19, tw + 0.016, tw + 0.016, 0.014, "marble")
    for a in range(4):
        ang = a * math.pi / 2
        px, py = tx + math.sin(ang) * (tw / 2), ty - math.cos(ang) * (tw / 2)
        arch(m, px, py, tt - 0.176, 0.1, 0.14, "dark", rot=ang, depth=0.012)
    m.box(tx, ty, tt - 0.014, tw + 0.03, tw + 0.03, 0.024, "marble", bevel=0.004)
    m.hip(tx, ty, tt + 0.01, tw + 0.1, tw + 0.1, 0.1, "terracotta")
    m.lathe(tx, ty, [(tt + 0.1, 0.014), (tt + 0.12, 0.006), (tt + 0.135, 0.018), (tt + 0.165, 0.002)], "bronze", n=8)
    m.lathe(0.15, cy, [(rz + 0.16, 0.014), (rz + 0.185, 0.006), (rz + 0.2, 0.018), (rz + 0.23, 0.002)], "bronze", n=8)
    for a in (-1, 1):
        for b in (-1, 1):
            acroterion(m, a * (sx / 2 + 0.04), cy + b * (sy / 2 + 0.035), rz + 0.004, s=0.7)
    # street door: bronze leaves in a marble porch of two columns and a pediment, on steps
    m.box(0, yf - 0.06, 0.012, 0.36, 0.12, 0.04, "stone_light", bevel=0.005)
    m.box(0, yf - 0.14, 0.012, 0.28, 0.05, 0.02, "stone_light", bevel=0.004)
    bronze_door(m, 0, yf - 0.004, z0, 0.13, 0.24)
    for s in (-1, 1):
        col(m, s * 0.125, yf - 0.085, z0, 0.275, r=0.02)
    m.plain_box(0, yf - 0.05, z0 + 0.275, 0.32, 0.11, 0.028, "marble")
    m.gable(0, yf - 0.05, z0 + 0.303, 0.34, 0.12, 0.055, "marble", axis="y")
    m.ball(0, yf - 0.1, z0 + 0.368, 0.012, "bronze", seg=6, rings=4)
    # windows
    for s in (-1, 1):
        window(m, s * 0.27, yf - 0.004, z0 + 0.17, w=0.05, h=0.075, shutters=False)
        window(m, s * 0.25, yf - 0.004, z1 + 0.085, w=0.06, h=0.12)
        for y in (cy - 0.15, cy + 0.15):
            window(m, s * (sx / 2 + 0.004), y, z0 + 0.17, w=0.045, h=0.07, facing="side", shutters=False)
            window(m, s * (sx / 2 + 0.004), y, z1 + 0.085, w=0.06, h=0.12, facing="side")
        window(m, s * (sx / 2 + 0.004), ry, z2 + 0.07, w=0.06, h=0.1, facing="side")
        window(m, s * 0.2, yb + 0.004, z1 + 0.085, w=0.06, h=0.12)
        window(m, s * 0.2, yb + 0.004, z2 + 0.07, w=0.055, h=0.1)
        # marble figures and cypresses by the door
        statue(m, s * 0.38, yf - 0.08, 0.012, mat="marble")
        potted(m, s * 0.24, yf - 0.05, 0.012, s=1.1, tall=True)
    window(m, 0, yf - 0.004, z1 + 0.07, w=0.075, h=0.14)
    m.gable(0, yf - 0.012, z1 + 0.228, 0.16, 0.03, 0.035, "marble", axis="y")
    return m


def house8():
    """A small urban palace: a marble front of six half-columns on a podium under a full pediment,
    gilded acroteria, a bronze dome and lantern over the hall, bronze figures flanking a broad stair."""
    m = Model("house8")
    m.box(0, 0, 0, 0.94, 0.94, 0.012, "paving")
    cy, sx, sy = 0.1, 0.74, 0.56
    yf, yb = cy - sy / 2, cy + sy / 2
    m.box(0, cy, 0.012, sx + 0.06, sy + 0.06, 0.098, "stone_light", bevel=0.006)
    m.plain_box(0, cy, 0.098, sx + 0.08, sy + 0.08, 0.016, "marble")
    z0, hh = 0.114, 0.6
    zt = z0 + hh
    m.box(0, cy, z0, sx, sy, hh, "marble", bevel=0.006)
    m.plain_box(0, cy, z0, sx + 0.012, sy + 0.012, 0.03, "stone_light")
    m.plain_box(0, cy, z0 + 0.3, sx + 0.008, sy + 0.008, 0.012, "stone_light")
    # the giant order on the street front, lighter orders down the sides
    fx = (0.34, 0.215, 0.09)
    for s in (-1, 1):
        for x in fx:
            gcol(m, s * x, yf - 0.014, z0, hh, r=0.027, n=8)
        for y in (cy - 0.14, cy + 0.14):
            col(m, s * (sx / 2 + 0.004), y, z0, hh, r=0.022)
        col(m, s * (sx / 2 + 0.004), yb - 0.01, z0, hh, r=0.022)
    # entablature: architrave, gilded frieze, cornice
    m.plain_box(0, cy - 0.02, zt, sx + 0.07, sy + 0.07, 0.026, "marble")
    m.plain_box(0, cy - 0.02, zt + 0.026, sx + 0.06, sy + 0.06, 0.02, "ochre")
    m.plain_box(0, cy - 0.02, zt + 0.046, sx + 0.11, sy + 0.11, 0.022, "marble")
    zr = zt + 0.068
    m.gable(0, cy - 0.02, zr, sx + 0.15, sy + 0.16, 0.19, "terracotta", axis="y", fill="marble", overhang=0.04)
    yp = cy - 0.02 - (sy + 0.16) / 2
    disc(m, 0, yp + 0.036, zr + 0.07, 0.042, "ochre", depth=0.012, n=12)
    disc(m, 0, yp + 0.03, zr + 0.07, 0.024, "bronze", depth=0.012, n=8)
    for s in (-1, 1):
        m.plain_box(s * 0.16, yp + 0.036, zr + 0.012, 0.13, 0.012, 0.03, "ochre")
        acroterion(m, s * (sx / 2 + 0.06), yp + 0.02, zr + 0.004, s=0.9, mat="ochre")
        acroterion(m, s * (sx / 2 + 0.06), cy - 0.02 + (sy + 0.16) / 2 - 0.02, zr + 0.004, s=0.9, mat="ochre")
    acroterion(m, 0, yp + 0.02, zr + 0.19, s=1.1, mat="ochre")
    acroterion(m, 0, cy - 0.02 + (sy + 0.16) / 2 - 0.02, zr + 0.19, s=1.1, mat="ochre")
    # dome on a windowed drum over the hall, gilded lantern
    dx, dy, dr = 0.0, cy + 0.1, 0.17
    zd = zr + 0.3
    m.lathe(dx, dy, [(zr, dr), (zd, dr), (zd + 0.004, dr + 0.016), (zd + 0.02, dr + 0.016)], "marble", n=14)
    for i in range(7):
        a = math.pi / 2 + (i + 0.5) * 2 * math.pi / 7
        arch(m, dx + math.cos(a) * (dr - 0.003), dy + math.sin(a) * (dr - 0.003), zd - 0.1, 0.05, 0.08, "dark", rot=a + math.pi / 2, depth=0.014, n=4)
    dome = [(zd + 0.02 + 0.15 * math.sin(t), (dr + 0.004) * math.cos(t)) for t in (0.0, 0.3, 0.6, 0.9, 1.15, 1.38)]
    m.lathe(dx, dy, dome, "bronze", n=14)
    zc = dome[-1][0]
    m.lathe(dx, dy, [(zc - 0.006, 0.04), (zc + 0.01, 0.034), (zc + 0.045, 0.03), (zc + 0.05, 0.042), (zc + 0.058, 0.042), (zc + 0.085, 0.004)], "ochre", n=8)
    m.ball(dx, dy, zc + 0.095, 0.013, "ochre", seg=6, rings=4)
    # doorway, windows between the columns
    bronze_door(m, 0, yf - 0.004, z0, 0.115, 0.27)
    m.gable(0, yf - 0.014, z0 + 0.292, 0.2, 0.034, 0.04, "marble", axis="y")
    arch(m, 0, yf - 0.002, z0 + 0.38, 0.085, 0.15, "stone_light", depth=0.016)
    arch(m, 0, yf - 0.003, z0 + 0.39, 0.06, 0.13, "dark", depth=0.022)
    m.plain_box(0, yf - 0.012, z0 + 0.39, 0.05, 0.008, 0.05, "purple")
    for s in (-1, 1):
        for x in (0.1525, 0.2775):
            window(m, s * x, yf - 0.004, z0 + 0.1, w=0.042, h=0.09, shutters=False)
            arch(m, s * x, yf - 0.002, z0 + 0.36, 0.064, 0.15, "stone_light", depth=0.016, n=4)
            arch(m, s * x, yf - 0.003, z0 + 0.37, 0.044, 0.13, "dark", depth=0.022, n=4)
        for y in (cy - 0.07, cy + 0.07, cy - 0.2):
            window(m, s * (sx / 2 + 0.004), y, z0 + 0.1, w=0.045, h=0.09, facing="side", shutters=False)
            window(m, s * (sx / 2 + 0.004), y, z0 + 0.38, w=0.05, h=0.11, facing="side", shutters=False)
        window(m, s * 0.2, yb + 0.004, z0 + 0.38, w=0.06, h=0.11)
        col(m, s * 0.09, yb + 0.004, z0, hh, r=0.022)
        window(m, s * 0.2, yb + 0.004, z0 + 0.1, w=0.05, h=0.09, shutters=False)
    # the stair between marble cheeks carrying bronze figures; urns and cypresses beyond
    ys = cy - (sy + 0.08) / 2
    for k in range(4):
        m.plain_box(0, ys - 0.02 - (3 - k) * 0.04, 0.012, 0.36, 0.04, (k + 1) * 0.0255, "stone_light")
    for s in (-1, 1):
        m.box(s * 0.225, ys - 0.085, 0.012, 0.09, 0.17, 0.102, "marble", bevel=0.005)
        statue(m, s * 0.225, ys - 0.11, 0.114, s=1.15)
        m.lathe(s * 0.36, ys - 0.06, [(0.012, 0.022), (0.03, 0.01), (0.05, 0.012), (0.075, 0.03), (0.1, 0.022), (0.106, 0.028)], "marble", n=8)
        potted(m, s * 0.41, ys - 0.15, 0.012, s=1.15, tall=True)
    return m


def amphitheatre():
    """An amphitheatre: an oval sand arena inside a marble barrier, stone seats rising all round to
    a two-storey arcaded outer wall, gate blocks on the long axis, boxes of honour on the short
    axis, and masts for the awning round the rim."""
    m = Model("amphitheatre")
    slab(m, 2.9, 2.9, 0.014, "paving")
    e = 0.22
    n = 32
    ph = math.pi / n
    r_ar, r_seat, r_out = 0.4, 1.02, 1.14
    wall_h = 0.76
    pt = lambda r, t: (r * math.cos(t), (r + e) * math.sin(t))
    ra = r_ar + 0.02
    m.lathe(0, 0, [(0.014, ra), (0.03, ra)], "plaster_warm", n=24, sy=(ra + e) / ra)
    eloop(m, 0, 0, e, [(r_ar, 0.014), (r_ar, 0.16), (r_ar + 0.035, 0.16), (r_ar + 0.035, 0.014)], "marble", n, ph)
    # seating
    tiers = 9
    r0 = r_ar + 0.035
    step = (r_seat - r0) / tiers
    rise = 0.062
    sec = [(r0, 0.014)]
    for k in range(tiers):
        sec += [(r0 + k * step, 0.13 + k * rise), (r0 + (k + 1) * step, 0.13 + k * rise)]
    sec.append((r_seat, 0.014))
    eloop(m, 0, 0, e, sec, "stone_light", n, ph)
    for j in range(12):
        t = (j + 0.5) * math.pi / 6
        a, b = pt(r0 + 0.01, t), pt(r_seat, t)
        m.beam((a[0], a[1], 0.105), (b[0], b[1], 0.105 + tiers * rise), 0.07, 0.045, "stone")
    # outer wall: two storeys of arches between pilasters, string course, cornice
    eloop(m, 0, 0, e, [(r_seat, 0.014), (r_seat, wall_h), (r_out, wall_h), (r_out, 0.014)], "stone", n, ph)
    eloop(m, 0, 0, e, [(r_out - 0.01, 0.385), (r_out - 0.01, 0.41), (r_out + 0.018, 0.41), (r_out + 0.018, 0.385)], "stone_light", n, ph)
    eloop(m, 0, 0, e, [(r_seat - 0.012, wall_h), (r_seat - 0.012, wall_h + 0.03), (r_out + 0.022, wall_h + 0.03), (r_out + 0.022, wall_h)], "stone_light", n, ph)
    for i in range(n):
        t0 = ph + i * 2 * math.pi / n
        p0, p1 = pt(r_out, t0), pt(r_out, t0 + 2 * math.pi / n)
        rot = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        tang = math.atan2((r_out + e) * math.cos(t0), -r_out * math.sin(t0))
        q = pt(r_out + 0.004, t0)
        m.plain_box(q[0], q[1], 0.014, 0.05, 0.03, wall_h, "stone_light", rot=tang)
        if i % 2 == 0:
            q = pt(r_out - 0.035, t0)
            m.plain_box(q[0], q[1], wall_h + 0.03, 0.016, 0.016, 0.22, "timber")
            m.plain_box(q[0], q[1], wall_h + 0.03, 0.036, 0.036, 0.02, "stone")
        if i in (7, 23):
            continue
        mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
        arch(m, mx, my, 0.014, 0.15, 0.28, "dark", rot=rot, depth=0.024, n=4)
        arch(m, mx, my, 0.44, 0.11, 0.2, "dark", rot=rot, depth=0.024, n=4)
    # awning cloths stretched from the masts over the far seats
    for i in (2, 4, 10, 12):
        ta, tb = ph + i * 2 * math.pi / n + 0.025, ph + (i + 2) * 2 * math.pi / n - 0.025
        a, b, c, d = pt(r_out - 0.035, ta), pt(r_out - 0.035, tb), pt(0.72, tb), pt(0.72, ta)
        zh, zl = wall_h + 0.235, wall_h + 0.1
        sheet(m, (a[0], a[1], zh), (b[0], b[1], zh), (c[0], c[1], zl), (d[0], d[1], zl), "linen")
    for s in (-1, 1):
        # gate block on the long axis
        gy = s * (r_out + e - 0.01)
        m.box(0, gy, 0.014, 0.42, 0.13, 0.84, "stone_light", bevel=0.006)
        fy = gy + s * 0.065
        arch(m, 0, fy, 0.014, 0.25, 0.47, "marble", depth=0.012)
        arch(m, 0, fy, 0.014, 0.2, 0.44, "dark", depth=0.022)
        arch(m, 0, fy, 0.56, 0.1, 0.17, "dark", depth=0.018, n=4)
        for x in (-0.17, 0.17):
            col(m, x, fy + s * 0.004, 0.014, 0.84, r=0.022)
        m.plain_box(0, gy, 0.854, 0.47, 0.17, 0.024, "marble")
        m.gable(0, gy, 0.878, 0.47, 0.17, 0.1, "marble", axis="y")
        m.ball(0, gy, 0.99, 0.022, "bronze", seg=6, rings=4)
        # gate into the arena
        ay = s * (r_ar + e + 0.085)
        m.box(0, ay, 0.014, 0.24, 0.2, 0.27, "marble", bevel=0.005)
        arch(m, 0, ay - s * 0.1, 0.014, 0.13, 0.21, "dark", depth=0.02)
        m.plain_box(0, ay - s * 0.04, 0.284, 0.26, 0.1, 0.03, "red")
        # box of honour on the short axis
        bx = s * (r_ar + 0.14)
        m.box(bx, 0, 0.014, 0.2, 0.32, 0.31, "marble", bevel=0.005)
        m.plain_box(bx + s * 0.05, 0, 0.324, 0.07, 0.12, 0.05, "ochre")
        for a in (-1, 1):
            for b in (-1, 1):
                m.plain_box(bx + a * 0.088, b * 0.148, 0.324, 0.014, 0.014, 0.17, "bronze")
        m.plain_box(bx, 0, 0.494, 0.23, 0.35, 0.014, "red" if s > 0 else "purple")
        m.plain_box(bx - s * 0.104, 0, 0.2, 0.008, 0.2, 0.09, "red" if s > 0 else "purple")
        # trees and figures in the corners of the plot
        for a in (-1, 1):
            cypress(m, a * 1.3, s * 1.3, 0.014, h=0.44)
            cypress(m, a * 1.12, s * 1.34, 0.014, h=0.36)
        statue(m, s * 1.28, -1.08, 0.014, s=1.3)
    return m


def library():
    """A public library: a tall reading hall on a podium behind a four-column marble porch and
    pediment; through the wide doorway the scroll cupboards and a seated figure in its niche;
    high windows, an apse at the back, and a bronze of a seated author in the forecourt."""
    m = Model("library")
    slab(m, 1.9, 1.9, 0.014, "paving", step=0.16)
    z0, ph = 0.014, 0.15
    py0, py1, pw = -0.42, 0.7, 1.56
    pcy, plen = (py0 + py1) / 2, py1 - py0
    m.plain_box(0, pcy, z0, pw, plen, ph - 0.01, "stone_light")
    m.plain_box(0, pcy, z0, pw + 0.03, plen + 0.03, 0.04, "stone")
    m.plain_box(0, pcy, z0 + ph - 0.025, pw + 0.03, plen + 0.03, 0.025, "marble")
    zp = z0 + ph
    ys = py0 - 0.015
    for k in range(4):
        m.plain_box(0, ys - 0.025 - (3 - k) * 0.05, z0, 0.96, 0.05, (k + 1) * ph / 4, "stone_light")
    for s in (-1, 1):
        m.box(s * 0.53, ys - 0.1, z0, 0.1, 0.2, ph, "marble", bevel=0.005)
        potted(m, s * 0.53, ys - 0.14, zp, s=1.2)
    # the hall: body behind, marble piers and lintel in front leaving a deep doorway
    hw, hh = 1.4, 0.84
    yh0, yd, yh1 = -0.07, 0.15, 0.64
    top = zp + hh
    walls(m, 0, (yd + yh1) / 2, zp, hw, yh1 - yd, hh, dado="red", dado_h=0.12)
    dw, dh = 0.5, 0.5
    fcy, fd = (yh0 + yd) / 2, yd - yh0
    for s in (-1, 1):
        m.plain_box(s * (hw + dw) / 4, fcy, zp, (hw - dw) / 2, fd, hh, "marble")
        m.plain_box(s * (hw + dw) / 4, fcy, zp, (hw - dw) / 2 + 0.008, fd + 0.008, 0.05, "stone_light")
        m.plain_box(s * (dw / 2 + 0.02), yh0 - 0.004, zp, 0.04, 0.012, dh + 0.02, "stone_light")
        arched_window(m, s * 0.6, yh0 - 0.004, zp + 0.3, w=0.075, h=0.32)
        for y in (0.22, 0.5):
            arched_window(m, s * (hw / 2 + 0.004), y, zp + 0.36, w=0.09, h=0.3, rot=math.pi / 2)
        m.plain_box(s * (hw / 2 - 0.02), yh1 - 0.02, zp, 0.065, 0.065, hh - 0.016, "marble")
    m.plain_box(0, fcy, zp + dh, dw, fd, hh - dh, "marble")
    m.plain_box(0, yh0 - 0.004, zp + dh, dw + 0.12, 0.014, 0.03, "stone_light")
    m.plain_box(0, fcy, top - 0.016, hw + 0.02, fd + 0.02, 0.016, "stone_light")
    m.hip(0, (yh0 + yh1) / 2, top, hw + 0.12, yh1 - yh0 + 0.12, 0.2, "terracotta", ridge=0.72)
    # inside the doorway: cupboards of scrolls either side of a niche with a seated figure
    yi = yd - 0.005
    m.plain_box(0, yi, zp, dw, 0.012, dh, "dark")
    arch(m, 0, yi - 0.006, zp, 0.15, 0.36, "marble", depth=0.012)
    arch(m, 0, yi - 0.008, zp + 0.012, 0.12, 0.33, "plaster_warm", depth=0.012)
    seated(m, 0, yi - 0.05, zp + 0.012, s=1.25, mat="marble")
    m.plain_box(0, yi - 0.05, zp, 0.1, 0.1, 0.012, "marble")
    for s in (-1, 1):
        rx = s * 0.165
        m.plain_box(rx, yi - 0.03, zp, 0.15, 0.05, 0.4, "timber")
        m.plain_box(rx, yi - 0.056, zp + 0.02, 0.13, 0.006, 0.36, "dark")
        for i in range(3):
            for j in range(5):
                m.plain_box(rx - 0.042 + i * 0.042, yi - 0.059, zp + 0.035 + j * 0.07, 0.028, 0.008, 0.03, "linen" if (i + j) % 3 else "ochre")
        for j in range(1, 5):
            m.plain_box(rx, yi - 0.058, zp + 0.02 + j * 0.07, 0.13, 0.008, 0.008, "timber_light")
    # porch: four columns with a wide middle bay, entablature and pediment
    yc = py0 + 0.1
    for x in (-0.47, -0.29, 0.29, 0.47):
        gcol(m, x, yc, zp, 0.56, r=0.04, n=8)
    ze = zp + 0.56
    pd = yh0 - yc + 0.06
    m.plain_box(0, yc - 0.06 + pd / 2, ze, 1.06, pd, 0.045, "marble")
    m.plain_box(0, yc - 0.06 + pd / 2, ze + 0.045, 1.1, pd + 0.02, 0.025, "stone_light")
    m.gable(0, yc - 0.07 + (pd + 0.02) / 2, ze + 0.07, 1.18, pd + 0.06, 0.15, "terracotta", axis="y", fill="marble", overhang=0.035)
    acroterion(m, 0, yc - 0.07, ze + 0.22, s=0.9)
    for s in (-1, 1):
        acroterion(m, s * 0.56, yc - 0.07, ze + 0.07, s=0.7)
    disc(m, 0, yc - 0.068, ze + 0.12, 0.035, "bronze", depth=0.01)
    # apse behind
    ax, ay, ar = 0.0, yh1 - 0.03, 0.27
    m.lathe(ax, ay, [(z0, ar), (0.62, ar)], "plaster", n=14)
    m.lathe(ax, ay, [(z0, ar + 0.005), (zp + 0.12, ar + 0.005)], "red", n=14)
    m.lathe(ax, ay, [(0.6, ar + 0.005), (0.606, ar + 0.02), (0.63, ar + 0.02)], "stone_light", n=14)
    m.lathe(ax, ay, [(0.63 + 0.19 * math.sin(t), (ar + 0.004) * math.cos(t)) for t in (0.0, 0.35, 0.7, 1.0, 1.25, 1.5)], "stone_light", n=14)
    for deg in (40, 140):
        a = math.radians(deg)
        arched_window(m, ax + math.cos(a) * (ar - 0.001), ay + math.sin(a) * (ar - 0.001), 0.3, w=0.07, h=0.2, rot=a + math.pi / 2)
    # forecourt: the author's statue, reading benches, trees
    m.box(0.7, -0.68, z0, 0.13, 0.15, 0.1, "marble", bevel=0.005)
    m.plain_box(0.7, -0.68, z0 + 0.1, 0.15, 0.17, 0.014, "marble")
    seated(m, 0.7, -0.67, z0 + 0.114, s=1.5)
    bench(m, -0.7, -0.62, z0, 0.26, along="x", mat="stone_light")
    bench(m, -0.84, -0.3, z0, 0.26, along="y", mat="stone_light")
    bench(m, 0.84, -0.3, z0, 0.26, along="y", mat="stone_light")
    for s in (-1, 1):
        cypress(m, s * 0.84, -0.82, z0, h=0.4)
        cypress(m, s * 0.84, 0.82, z0, h=0.4)
        cypress(m, s * 0.84, 0.45, z0, h=0.34)
    return m


def barber():
    """A barber's shop: a little tiled taberna open to the street under a striped awning, the
    customer's stool by a basin on its stand, a bronze mirror on the wall, a table of razors and
    flasks, a waiting bench and a rack of striped cloths."""
    m = Model("barber")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    cy, sx, sy = 0.2, 0.62, 0.4
    yf = cy - sy / 2
    m.box(0, cy, 0.012, sx + 0.04, sy + 0.04, 0.02, "stone")
    z0, h = 0.032, 0.29
    walls(m, 0, cy, z0, sx, sy, h, dado="ochre", dado_h=0.08)
    m.gable(0, cy, z0 + h, sx + 0.12, sy + 0.1, 0.14, "terracotta", axis="x")
    # shop opening
    ox, ow, oh = -0.07, 0.36, 0.22
    m.box(ox, yf - 0.002, z0, ow, 0.014, oh, "dark")
    m.box(ox, yf - 0.006, z0 + oh, ow + 0.05, 0.026, 0.022, "timber")
    for s in (-1, 1):
        m.plain_box(ox + s * (ow / 2 + 0.008), yf - 0.006, z0, 0.02, 0.022, oh, "timber")
    m.plain_box(ox, yf - 0.014, z0 + 0.13, ow - 0.04, 0.02, 0.008, "timber_light")
    for i, mat in enumerate(("terracotta_dark", "bronze", "white", "blue", "terracotta_dark", "bronze")):
        m.frustum(ox - 0.13 + i * 0.052, yf - 0.016, z0 + 0.138, 0.011, 0.007, 0.03, mat, n=6)
    # bronze mirror hung on the wall, a towel on a peg, side window
    mx = 0.215
    disc(m, mx, yf - 0.008, z0 + 0.19, 0.042, "bronze", depth=0.008, n=12)
    disc(m, mx, yf - 0.011, z0 + 0.19, 0.03, "ochre", depth=0.006, n=10)
    m.plain_box(mx, yf - 0.008, z0 + 0.13, 0.012, 0.008, 0.03, "bronze")
    m.plain_box(mx, yf - 0.006, z0 + 0.232, 0.01, 0.012, 0.02, "timber")
    window(m, sx / 2 + 0.004, cy, 0.17, w=0.05, h=0.08, facing="side")
    window(m, -sx / 2 - 0.004, cy, 0.17, w=0.05, h=0.08, facing="side", shutters=False)
    # striped awning on two poles, with a hanging edge
    ax0, ax1 = ox - 0.25, ox + 0.25
    ya, zh, zl = yf - 0.3, z0 + 0.275, z0 + 0.2
    ns = 8
    for i in range(ns):
        xa, xb = ax0 + (ax1 - ax0) * i / ns, ax0 + (ax1 - ax0) * (i + 1) / ns
        mat = "red" if i % 2 == 0 else "linen"
        sheet(m, (xa, yf - 0.004, zh), (xb, yf - 0.004, zh), (xb, ya, zl), (xa, ya, zl), mat)
        m.plain_box((xa + xb) / 2, ya, zl - 0.03, xb - xa, 0.006, 0.03, mat)
    for x in (ax0 + 0.012, ax1 - 0.012):
        m.plain_box(x, ya + 0.012, 0.012, 0.016, 0.016, zl - 0.018, "timber")
    m.plain_box(ox, ya + 0.012, zl - 0.02, ax1 - ax0, 0.014, 0.014, "timber")
    # under it: stool, basin on a stand, jug, table of tools
    z = 0.012
    m.lathe(ox - 0.02, yf - 0.16, [(z, 0.02), (z + 0.036, 0.012), (z + 0.04, 0.026), (z + 0.048, 0.026)], "timber_light", n=8)
    bx, by = ox + 0.12, yf - 0.13
    m.lathe(bx, by, [(z, 0.026), (z + 0.012, 0.012), (z + 0.075, 0.01), (z + 0.095, 0.045), (z + 0.102, 0.045), (z + 0.102, 0.036)], "stone_light", n=10)
    m.lathe(bx, by, [(z + 0.098, 0.037), (z + 0.105, 0.037)], "water", n=10)
    m.lathe(bx + 0.08, by + 0.05, [(z, 0.012), (z + 0.02, 0.02), (z + 0.04, 0.008), (z + 0.05, 0.012)], "bronze", n=8)
    tx, ty = ox - 0.17, yf - 0.1
    m.plain_box(tx, ty, z + 0.07, 0.12, 0.09, 0.01, "timber_light")
    for a in (-1, 1):
        for b in (-1, 1):
            m.plain_box(tx + a * 0.05, ty + b * 0.035, z, 0.012, 0.012, 0.07, "timber")
    m.plain_box(tx - 0.02, ty - 0.01, z + 0.08, 0.05, 0.008, 0.004, "bronze", rot=0.4)
    m.plain_box(tx + 0.02, ty + 0.02, z + 0.08, 0.04, 0.02, 0.006, "linen", rot=-0.3)
    m.frustum(tx + 0.035, ty - 0.02, z + 0.08, 0.01, 0.006, 0.026, "blue", n=6)
    # outside the shade: waiting bench against the wall, cloths drying on a rack, water jars
    bench(m, 0.33, yf - 0.05, z, 0.2, along="x")
    rx = 0.36
    for y in (-0.36, -0.2):
        m.plain_box(rx, y, z, 0.014, 0.014, 0.16, "timber")
    m.plain_box(rx, -0.28, z + 0.15, 0.012, 0.19, 0.012, "timber")
    for i, mat in enumerate(("blue", "white", "blue", "white", "blue")):
        m.plain_box(rx, -0.34 + i * 0.03, z + 0.06, 0.02, 0.03, 0.094, mat)
    amphora(m, -0.4, yf - 0.06, z)
    amphora(m, -0.4, yf - 0.15, z, s=0.8)
    return m


def temple():
    """A great temple: a high podium climbed by a broad stair between cheek walls, a porch of six
    columns under a pediment with bronze sculpture, the cella ringed with half-columns, tiled roof
    with acroteria, the altar before the steps, and a walled precinct planted with cypresses."""
    m = Model("temple")
    slab(m, 2.9, 2.9, 0.014, "paving")
    z0, pod = 0.014, 0.36
    zp = z0 + pod
    py0, py1, pw = -0.55, 1.33, 1.56
    pcy, plen = (py0 + py1) / 2, py1 - py0
    m.plain_box(0, pcy, z0, pw, plen, pod - 0.01, "stone_light")
    m.plain_box(0, pcy, z0, pw + 0.04, plen + 0.04, 0.05, "stone")
    m.plain_box(0, pcy, zp - 0.03, pw + 0.04, plen + 0.04, 0.03, "marble")
    # stair between cheek walls
    ys = py0 - 0.02
    steps = 8
    for k in range(steps):
        m.plain_box(0, ys - 0.03 - (steps - 1 - k) * 0.06, z0, 1.2, 0.06, (k + 1) * pod / steps, "stone_light")
    for s in (-1, 1):
        m.plain_box(s * 0.69, ys - 0.24, z0, 0.18, 0.48, pod - 0.01, "stone_light")
        m.plain_box(s * 0.69, ys - 0.25, z0, 0.2, 0.5, 0.05, "stone")
        m.plain_box(s * 0.69, ys - 0.25, zp - 0.03, 0.2, 0.5, 0.03, "marble")
        statue(m, s * 0.69, ys - 0.38, zp, s=1.5)
    # porch columns
    ch, cr = 0.8, 0.058
    xs = (-0.69, -0.414, -0.138, 0.138, 0.414, 0.69)
    yc = py0 + 0.1
    for x in xs:
        gcol(m, x, yc, zp, ch, r=cr)
    for s in (-1, 1):
        gcol(m, s * 0.69, yc + 0.3, zp, ch, r=cr)
    # cella with half-columns
    cy0, cy1 = yc + 0.6, yc + 1.7
    m.plain_box(0, (cy0 + cy1) / 2, zp, 1.36, cy1 - cy0, ch, "plaster")
    m.plain_box(0, (cy0 + cy1) / 2, zp, 1.376, cy1 - cy0 + 0.016, 0.06, "stone_light")
    for i in range(5):
        y = cy0 + i * (cy1 - cy0) / 4
        for s in (-1, 1):
            col(m, s * 0.69, y, zp, ch, r=0.055)
    for x in xs[1:5]:
        col(m, x, cy1, zp, ch, r=0.055)
    bronze_door(m, 0, cy0 - 0.004, zp, 0.3, 0.52)
    m.gable(0, cy0 - 0.016, zp + 0.542, 0.42, 0.04, 0.06, "marble", axis="y")
    # entablature and roof
    ze = zp + ch
    ey0, ey1 = yc - 0.075, cy1 + 0.075
    ecy, el = (ey0 + ey1) / 2, ey1 - ey0
    m.plain_box(0, ecy, ze, 1.52, el, 0.05, "marble")
    m.plain_box(0, ecy, ze + 0.05, 1.5, el - 0.02, 0.045, "stone_light")
    m.plain_box(0, ecy, ze + 0.095, 1.62, el + 0.1, 0.035, "marble")
    for i in range(11):
        m.plain_box(-0.7 + i * 0.14, ey0 + 0.008, ze + 0.058, 0.05, 0.008, 0.03, "ochre")
    zr = ze + 0.13
    rw, rl, rh = 1.7, el + 0.18, 0.36
    m.gable(0, ecy, zr, rw, rl, rh, "terracotta", axis="y", fill="marble", overhang=0.045)
    yt = ecy - rl / 2 + 0.045
    fh = rh * (rw / 2 - 0.045) / (rw / 2)
    m.lathe(0, yt - 0.012, [(zr, 0.03), (zr + 0.08, 0.022), (zr + 0.15, 0.032), (zr + 0.185, 0.014)], "bronze", n=8, sy=0.45)
    m.ball(0, yt - 0.012, zr + 0.205, 0.022, "bronze", seg=8, rings=5)
    for s in (-1, 1):
        m.lathe(s * 0.2, yt - 0.012, [(zr, 0.026), (zr + 0.06, 0.02), (zr + 0.11, 0.028), (zr + 0.135, 0.012)], "bronze", n=8, sy=0.45)
        m.ball(s * 0.2, yt - 0.012, zr + 0.15, 0.018, "bronze", seg=6, rings=4)
        m.plain_box(s * 0.42, yt - 0.01, zr, 0.16, 0.016, 0.055, "bronze")
        m.ball(s * 0.36, yt - 0.012, zr + 0.07, 0.016, "bronze", seg=6, rings=4)
        m.plain_box(s * 0.6, yt - 0.01, zr, 0.1, 0.014, 0.025, "bronze")
        for y in (ecy - rl / 2 + 0.03, ecy + rl / 2 - 0.03):
            statue(m, s * (rw / 2 - 0.06), y, zr - 0.004, s=0.9)
    for y in (ecy - rl / 2 + 0.03, ecy + rl / 2 - 0.03):
        acroterion(m, 0, y, zr + rh - 0.01, s=1.8)
    # altar with a flame, bronze tripods
    ay = -1.27
    m.plain_box(0, ay, z0, 0.46, 0.3, 0.03, "stone_light")
    m.box(0, ay, z0 + 0.03, 0.36, 0.22, 0.16, "marble", bevel=0.006)
    m.plain_box(0, ay, z0 + 0.19, 0.4, 0.26, 0.025, "stone_light")
    m.frustum(0, ay, z0 + 0.215, 0.05, 0.0, 0.1, "ochre", n=5)
    for s in (-1, 1):
        m.lathe(s * 0.5, -1.25, [(z0, 0.035), (z0 + 0.02, 0.012), (z0 + 0.13, 0.01), (z0 + 0.16, 0.045), (z0 + 0.17, 0.045)], "bronze", n=8)
        m.frustum(s * 0.5, -1.25, z0 + 0.17, 0.03, 0.0, 0.06, "ochre", n=5)
    # precinct wall round the back and sides, gate piers, cypresses
    wh = 0.2
    m.plain_box(0, 1.42, z0, 2.86, 0.04, wh, "plaster_warm")
    m.plain_box(0, 1.42, z0 + wh, 2.86, 0.06, 0.014, "terracotta")
    for s in (-1, 1):
        m.plain_box(s * 1.41, 0.3, z0, 0.04, 2.2, wh, "plaster_warm")
        m.plain_box(s * 1.41, 0.3, z0 + wh, 0.06, 2.2, 0.014, "terracotta")
        m.box(s * 1.41, -0.82, z0, 0.08, 0.08, 0.28, "stone_light", bevel=0.006)
        m.ball(s * 1.41, -0.82, z0 + 0.3, 0.03, "stone_light", seg=8, rings=5)
        for y in (-0.45, 0.0, 0.45, 0.9):
            cypress(m, s * 1.14, y, z0, h=0.5)
    return m


def fountain():
    """A street fountain: a stone trough of slabs clamped at the corners, filled from a bronze
    spout in a carved pillar, on a paved platform with a standing step, jars and a bucket."""
    m = Model("fountain")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    m.box(0, 0.05, 0.012, 0.7, 0.56, 0.018, "stone", bevel=0.005)
    z = 0.03
    bw, bl, bh, t = 0.46, 0.32, 0.1, 0.036
    by = 0.04
    for s in (-1, 1):
        m.box(0, by + s * (bl / 2 - t / 2), z, bw - 0.03, t, bh, "stone_light", bevel=0.006)
        m.box(s * (bw / 2 - t / 2), by, z, t, bl - 0.03, bh, "stone_light", bevel=0.006)
        for b in (-1, 1):
            m.box(s * (bw / 2 - t / 2), by + b * (bl / 2 - t / 2), z, t + 0.014, t + 0.014, bh + 0.014, "stone", bevel=0.005)
    m.plain_box(0, by, z, bw - 2 * t + 0.006, bl - 2 * t + 0.006, bh - 0.022, "water")
    # spout pillar
    py = by + bl / 2 + 0.012
    m.box(0, py, z, 0.1, 0.085, 0.27, "stone_light", bevel=0.006)
    m.plain_box(0, py, z + 0.27, 0.12, 0.1, 0.016, "stone")
    m.gable(0, py, z + 0.286, 0.12, 0.1, 0.035, "stone_light", axis="y")
    yface = py - 0.0425
    disc(m, 0, yface - 0.004, z + 0.2, 0.034, "marble", depth=0.012, n=10)
    m.ball(0, yface - 0.012, z + 0.2, 0.014, "marble", seg=6, rings=4)
    m.plain_box(0, yface - 0.03, z + 0.172, 0.014, 0.045, 0.012, "bronze")
    m.plain_box(0, yface - 0.048, z + bh - 0.024, 0.008, 0.008, 0.196 - bh, "water")
    # step, overflow, vessels
    m.box(0, by - bl / 2 - 0.06, z, 0.3, 0.08, 0.025, "stone_light", bevel=0.005)
    m.plain_box(0.2, by - bl / 2 - 0.09, z, 0.03, 0.15, 0.003, "stone_dark")
    amphora(m, -0.3, -0.16, z)
    amphora(m, -0.36, -0.07, z, s=0.85)
    m.lathe(0.14, by - bl / 2 + t / 2, [(z + bh, 0.012), (z + bh + 0.02, 0.02), (z + bh + 0.04, 0.008), (z + bh + 0.05, 0.012)], "bronze", n=8)
    m.frustum(0.3, -0.2, z, 0.026, 0.032, 0.05, "timber_light", n=8)
    m.lathe(0.3, -0.2, [(z + 0.044, 0.028), (z + 0.047, 0.028)], "water", n=8)
    return m


def _statue_monument():
    """A monument: a bronze figure with its arm raised, on a tall inscribed marble plinth and a
    stepped base, with low stone bollards at the corners and a wreath left on the steps."""
    m = Model("statue")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    for i, w in enumerate((0.46, 0.38, 0.3)):
        m.box(0, 0, 0.012 + i * 0.028, w, w, 0.028, "stone_light", bevel=0.005)
    z = 0.096
    m.box(0, 0, z, 0.22, 0.22, 0.03, "marble", bevel=0.005)
    m.box(0, 0, z + 0.03, 0.17, 0.17, 0.27, "marble", bevel=0.005)
    m.box(0, 0, z + 0.3, 0.23, 0.23, 0.03, "marble", bevel=0.005)
    m.plain_box(0, -0.086, z + 0.09, 0.12, 0.004, 0.16, "stone_light")
    for i in range(5):
        m.plain_box(0, -0.0885, z + 0.215 - i * 0.026, 0.09 if i < 4 else 0.05, 0.003, 0.007, "stone_dark")
    zf = z + 0.33
    body = [(zf, 0.042), (zf + 0.02, 0.047), (zf + 0.1, 0.035), (zf + 0.17, 0.046), (zf + 0.215, 0.052), (zf + 0.236, 0.032), (zf + 0.248, 0.015)]
    m.lathe(0, 0, body, "bronze", n=10, sy=0.65)
    m.lathe(0, 0, [(zf + 0.24, 0.014), (zf + 0.262, 0.013)], "bronze", n=8)
    m.ball(0, -0.003, zf + 0.285, 0.03, "bronze", sz=1.1, seg=10, rings=6)
    m.capsule((0.046, 0.0, zf + 0.215), (0.075, -0.04, zf + 0.25), 0.014, 0.012, "bronze")
    m.capsule((0.075, -0.04, zf + 0.25), (0.095, -0.075, zf + 0.31), 0.012, 0.01, "bronze")
    m.capsule((-0.046, 0.0, zf + 0.21), (-0.052, -0.03, zf + 0.135), 0.014, 0.011, "bronze")
    m.capsule((-0.052, -0.05, zf + 0.125), (-0.052, -0.02, zf + 0.15), 0.008, 0.008, "bronze", n=6)
    m.beam((-0.03, -0.03, zf + 0.02), (0.035, 0.012, zf + 0.215), 0.03, 0.012, "bronze")
    for a in (-1, 1):
        for b in (-1, 1):
            m.lathe(a * 0.34, b * 0.34, [(0.012, 0.03), (0.07, 0.026), (0.082, 0.032), (0.098, 0.02), (0.104, 0.004)], "stone", n=8)
    m.lathe(0.08, -0.17, [(0.068, 0.03), (0.08, 0.034), (0.08, 0.02), (0.068, 0.02)], "green_dark", n=8)
    return m


def plaza():
    """Open paving: limestone flags in a darker border round a marble lozenge and a red roundel."""
    m = Model("plaza")
    m.plain_box(0, 0, 0, 0.98, 0.98, 0.008, "paving")
    m.plain_box(0, 0, 0, 0.9, 0.9, 0.011, "stone_dark")
    m.plain_box(0, 0, 0, 0.82, 0.82, 0.014, "stone_light")
    m.plain_box(0, 0, 0, 0.54, 0.54, 0.017, "marble", rot=math.pi / 4)
    m.lathe(0, 0, [(0.0, 0.15), (0.02, 0.15)], "terracotta_dark", n=12)
    return m


if __name__ == "__main__":
    # People are built separately by art/people.py.
    builders = [house0, house1, house2, house3, house4, house5, house6, house7, house8, well, farm, granary, market,
                prefecture, shrine, forum, baths, clinic, school, theatre, garden, amphitheatre, library, barber,
                temple, fountain, statue, plaza, rubble]
    for model in [b() for b in builders]:
        path = model.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
