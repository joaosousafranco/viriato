"""Farms, groves, pits and rural workshops for Viriato, exported as .glb into public/models.

Run: blender -b -P art/batch3_farms.py            (all models)
     blender -b -P art/batch3_farms.py -- mine    (only the named ones)
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common  # noqa: E402
from common import Model  # noqa: E402
from build_all import (OUT, amphora, arch, door, eloop, firepit, ring_seg, sack, sheet, slab,  # noqa: E402
                       tiled_slope, walls, window, woodpile)

# Colours this batch needs that the shared palette lacks. Registered here so common.py stays untouched.
for _name, _hex in (("olive", "#97a583"), ("olive_dark", "#74826a"), ("mud", "#5c4631"), ("clay", "#b8733f"),
                    ("clay_dark", "#96552f"), ("clay_light", "#cf9258"), ("plank", "#cdab72"), ("ore", "#5b504b"),
                    ("rust", "#8e5a3a"), ("glow", "#f2b23a"), ("fish", "#aeb4b6"), ("pig", "#3d3431"),
                    # ground colours that stay flat, so thin paths and patches can lie on them
                    ("earth", "#96774d"), ("turf", "#5f8b36"), ("loam", "#7b5b39")):
    common.PALETTE.setdefault(_name, _hex)
for _name, _amp in (("olive", 0.012), ("olive_dark", 0.012), ("clay", 0.004), ("clay_dark", 0.004),
                    ("clay_light", 0.004), ("ore", 0.006)):
    common.WOBBLE.setdefault(_name, _amp)

G = 0.014  # top of the ground slab
TAU = 2 * math.pi


# ---------------------------------------------------------------- helpers

def gslab(m, cx, cy, sx, sy, h, mat, step=0.21):
    """Like build_all.slab but anywhere: gridded top, edges, no underside."""
    nx, ny = max(1, int(round(sx / step))), max(1, int(round(sy / step)))
    verts = [(cx - sx / 2 + sx * i / nx, cy - sy / 2 + sy * j / ny, h) for j in range(ny + 1) for i in range(nx + 1)]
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


def rod(m, p0, p1, r, mat, n=6, r1=None):
    """A flat-ended round bar between two points."""
    r1 = r if r1 is None else r1
    d = [p1[i] - p0[i] for i in range(3)]
    length = math.sqrt(sum(k * k for k in d))
    t = [k / length for k in d]
    ref = (1.0, 0.0, 0.0) if abs(t[0]) < 0.9 else (0.0, 1.0, 0.0)
    u = [t[1] * ref[2] - t[2] * ref[1], t[2] * ref[0] - t[0] * ref[2], t[0] * ref[1] - t[1] * ref[0]]
    ul = math.sqrt(sum(k * k for k in u))
    u = [k / ul for k in u]
    v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]
    verts = []
    for p, rr in ((p0, r), (p1, r1)):
        for i in range(n):
            a = i * TAU / n
            verts.append(tuple(p[k] + (u[k] * math.cos(a) + v[k] * math.sin(a)) * rr for k in range(3)))
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    m._add(verts, faces, mat)


def log(m, p0, p1, r, bark="timber", cut="plank", n=7):
    """A felled trunk: bark outside, pale sawn wood showing at both ends."""
    rod(m, p0, p1, r, bark, n=n)
    d = [p1[i] - p0[i] for i in range(3)]
    length = math.sqrt(sum(k * k for k in d))
    e = [k / length * 0.004 for k in d]
    rod(m, tuple(p0[i] - e[i] for i in range(3)), tuple(p1[i] + e[i] for i in range(3)), r * 0.8, cut, n=n)


def fence(m, pts, z=G, h=0.13, spacing=0.22, post="timber", rail="timber_light", rails=(0.45, 0.88)):
    """Post-and-rail fence through the given ground points."""
    for k in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[k], pts[k + 1]
        length = math.hypot(bx - ax, by - ay)
        n = max(1, int(round(length / spacing)))
        for i in range(0 if k == 0 else 1, n + 1):
            f = i / n
            m.plain_box(ax + (bx - ax) * f, ay + (by - ay) * f, z, 0.024, 0.024, h, post)
        for f in rails:
            m.beam((ax, ay, z + h * f - 0.008), (bx, by, z + h * f - 0.008), 0.012, 0.016, rail)


def drywall(m, pts, rnd, h=0.09, t=0.07, z=G):
    """A low dry-stone wall: a rough footing course with loose, uneven stones on top."""
    mats = ("stone", "stone_light", "stone_dark", "stone")
    for k in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[k], pts[k + 1]
        length = math.hypot(bx - ax, by - ay)
        rot = math.atan2(by - ay, bx - ax)
        m.plain_box((ax + bx) / 2, (ay + by) / 2, z, length + t, t, h * 0.5, "stone", rot=rot)
        n = max(1, int(round(length / 0.125)))
        for i in range(n):
            f = (i + 0.5) / n
            m.plain_box(ax + (bx - ax) * f, ay + (by - ay) * f, z + h * 0.5, length / n * rnd.uniform(0.8, 0.98),
                        t * rnd.uniform(0.72, 0.95), h * rnd.uniform(0.32, 0.62), rnd.choice(mats),
                        rot=rot + rnd.uniform(-0.12, 0.12))


def ladder(m, a, b, w=0.055, rungs=5, mat="timber_light"):
    d = (b[0] - a[0], b[1] - a[1])
    n = math.hypot(d[0], d[1])
    side = (1.0, 0.0) if n < 1e-6 else (d[1] / n, -d[0] / n)
    ends = []
    for s in (-1, 1):
        p = (a[0] + side[0] * w / 2 * s, a[1] + side[1] * w / 2 * s, a[2])
        q = (b[0] + side[0] * w / 2 * s, b[1] + side[1] * w / 2 * s, b[2])
        m.beam(p, q, 0.011, 0.011, mat)
        ends.append((p, q))
    for i in range(rungs):
        f = (i + 0.7) / (rungs + 0.4)
        p = tuple(ends[0][0][k] + (ends[0][1][k] - ends[0][0][k]) * f for k in range(3))
        q = tuple(ends[1][0][k] + (ends[1][1][k] - ends[1][0][k]) * f for k in range(3))
        m.beam(p, q, 0.008, 0.008, mat)


def handcart(m, x, y, z=G, along="x"):
    """A two-wheeled handcart with shafts; the bed top is at z + 0.115."""
    if along == "x":
        m.plain_box(x, y, z + 0.055, 0.28, 0.16, 0.06, "timber_light")
        for s in (-1, 1):
            m.capsule((x, y + s * 0.09, z + 0.05), (x, y + s * 0.105, z + 0.05), 0.055, 0.055, "timber", n=10)
            m.beam((x + 0.13, y + s * 0.055, z + 0.08), (x + 0.34, y + s * 0.055, z + 0.035), 0.012, 0.012, "timber")
    else:
        m.plain_box(x, y, z + 0.055, 0.16, 0.28, 0.06, "timber_light")
        for s in (-1, 1):
            m.capsule((x + s * 0.09, y, z + 0.05), (x + s * 0.105, y, z + 0.05), 0.055, 0.055, "timber", n=10)
            m.beam((x + s * 0.055, y - 0.13, z + 0.08), (x + s * 0.055, y - 0.34, z + 0.035), 0.012, 0.012, "timber")


def dolium(m, x, y, z=G, s=1.0, top="timber", mat="terracotta"):
    """A big storage jar sunk to its shoulders in the ground, lidded or showing what it holds."""
    m.lathe(x, y, [(z, 0.07 * s), (z + 0.04 * s, 0.086 * s), (z + 0.08 * s, 0.072 * s), (z + 0.098 * s, 0.05 * s),
                   (z + 0.108 * s, 0.058 * s)], mat, n=10)
    m.lathe(x, y, [(z + 0.1 * s, 0.047 * s), (z + 0.113 * s, 0.047 * s)], top, n=10)


def basket(m, x, y, z, goods, r=0.045):
    """A wicker basket heaped with produce (lighter than build_all's: these yards hold many)."""
    m.lathe(x, y, [(z, r * 0.7), (z + 0.03, r), (z + 0.04, r * 0.96)], "thatch_dark", n=8)
    m.ball(x, y, z + 0.04, r * 0.8, goods, sz=0.45, seg=7, rings=4)
    for i in range(4):
        a = 0.5 + i * TAU / 4
        m.ball(x + math.cos(a) * r * 0.45, y + math.sin(a) * r * 0.45, z + 0.05, r * 0.3, goods, seg=5, rings=3)


def hedge(m, x0, x1, y, z0, w, h, mat, seg=0.3):
    """A leafy bar along X with a six-sided section: a trained vine row."""
    n = max(1, int(round((x1 - x0) / seg)))
    sec = [(-w * 0.3, 0.0), (-w / 2, h * 0.5), (-w * 0.28, h), (w * 0.28, h), (w / 2, h * 0.5), (w * 0.3, 0.0)]
    verts = [(x0 + (x1 - x0) * i / n, y + dy, z0 + dz) for i in range(n + 1) for dy, dz in sec]
    faces = [tuple(range(6)), tuple(reversed(range(n * 6, n * 6 + 6)))]
    for i in range(n):
        for j in range(6):
            k = (j + 1) % 6
            faces.append((i * 6 + j, i * 6 + k, (i + 1) * 6 + k, (i + 1) * 6 + j))
    m._add(verts, faces, mat)


def pot(m, x, y, z, s=1.0, mat="terracotta", n=6):
    m.lathe(x, y, [(z, 0.012 * s), (z + 0.018 * s, 0.024 * s), (z + 0.036 * s, 0.018 * s), (z + 0.044 * s, 0.021 * s)], mat, n=n)


def tree(m, x, y, rnd, h=0.4, r=0.16, crown=("green", "green_dark"), trunk="timber", fruit=None, flat=0.8,
         nfruit=8, lobes=3, tr=0.03):
    """A round-headed tree: trunk, a main crown and a few lobes, optionally dotted with fruit."""
    th = max(0.06, h - r * flat * 2)
    m.lathe(x, y, [(G, tr), (G + th * 0.5, tr * 0.7), (G + th + r * 0.5, tr * 0.5)], trunk, n=6)
    cz = G + th + r * flat * 0.95
    m.ball(x, y, cz, r, crown[0], sz=flat, seg=8, rings=5)
    a0 = rnd.uniform(0, TAU)
    for i in range(lobes):
        a = a0 + i * TAU / lobes + rnd.uniform(-0.3, 0.3)
        rr = r * rnd.uniform(0.55, 0.72)
        m.ball(x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55, cz + rnd.uniform(-0.25, 0.2) * r, rr,
               crown[(i + 1) % len(crown)], sz=flat, seg=7, rings=4)
    if fruit:
        for i in range(nfruit):
            a = rnd.uniform(0, TAU)
            el = rnd.uniform(-0.15, 1.15)
            m.ball(x + math.cos(a) * math.cos(el) * r * 1.0, y + math.sin(a) * math.cos(el) * r * 1.0,
                   cz + math.sin(el) * r * flat * 1.0, 0.02, fruit, seg=5, rings=3)


def olive(m, x, y, rnd, s=1.0):
    """A gnarled olive: a short twisted trunk forking under a broad, silvery, lumpy crown."""
    a = rnd.uniform(0, TAU)
    kx, ky, kz = x + math.cos(a) * 0.045 * s, y + math.sin(a) * 0.045 * s, G + 0.13 * s
    m.lathe(x, y, [(G, 0.055 * s), (G + 0.03 * s, 0.04 * s)], "tunic_drab", n=6)
    m.capsule((x, y, G + 0.03 * s), (kx, ky, kz), 0.04 * s, 0.03 * s, "tunic_drab", n=5)
    cx, cy = x + math.cos(a) * 0.02 * s, y + math.sin(a) * 0.02 * s
    for i in range(4):
        b = a + 0.6 + i * TAU / 4 + rnd.uniform(-0.3, 0.3)
        dist = rnd.uniform(0.09, 0.125) * s
        lx, ly, lz = cx + math.cos(b) * dist, cy + math.sin(b) * dist, G + rnd.uniform(0.25, 0.3) * s
        if i % 2 == 0:
            m.beam((kx, ky, kz - 0.01 * s), (lx, ly, lz - 0.03 * s), 0.03 * s, 0.024 * s, "tunic_drab")
        m.ball(lx, ly, lz, rnd.uniform(0.105, 0.135) * s, "olive" if i % 2 else "olive_dark", sz=0.68, seg=6, rings=4)
    m.ball(cx, cy, G + 0.335 * s, 0.135 * s, "olive", sz=0.7, seg=7, rings=4)


def pig(m, x, y, rot, s=1.0, z=G, mat="pig", lying=False):
    """A dark Iberian pig: barrel body, drooping ears, pale snout."""
    c, sn = math.cos(rot), math.sin(rot)
    bz = z + (0.028 if lying else 0.05) * s
    L = 0.04 * s
    m.capsule((x - c * L, y - sn * L, bz), (x + c * L, y + sn * L, bz), 0.034 * s, 0.03 * s, mat, n=7)
    hx, hy = x + c * (L + 0.038 * s), y + sn * (L + 0.038 * s)
    m.ball(hx, hy, bz - 0.004 * s, 0.024 * s, mat, seg=6, rings=4)
    m.ball(hx + c * 0.024 * s, hy + sn * 0.024 * s, bz - 0.012 * s, 0.012 * s, "hide_dark", seg=5, rings=3)
    for sd in (-1, 1):
        m.plain_box(hx - sn * sd * 0.016 * s - c * 0.004 * s, hy + c * sd * 0.016 * s - sn * 0.004 * s, bz + 0.008 * s,
                    0.014 * s, 0.012 * s, 0.014 * s, mat, rot=rot)
        if not lying:
            for f in (-1, 1):
                m.plain_box(x + c * f * L * 0.9 - sn * sd * 0.018 * s, y + sn * f * L * 0.9 + c * sd * 0.018 * s, z,
                            0.013 * s, 0.013 * s, 0.03 * s, mat, rot=rot)


def boulder(m, x, y, r, h, mat, rnd, n=8, z0=0.0):
    """A craggy rock: rings of unevenly pushed points rising to a blunt top."""
    prof = [(0.0, 1.0), (0.28, 1.0), (0.58, 0.8), (0.84, 0.5), (1.0, 0.16)]
    verts = []
    for f, k in prof:
        for i in range(n):
            a = i * TAU / n + f * 0.5
            rr = r * k * rnd.uniform(0.84, 1.0)
            verts.append((x + math.cos(a) * rr, y + math.sin(a) * rr, z0 + (h * f * rnd.uniform(0.9, 1.04) if f else 0.0)))
    rings = len(prof) - 1
    faces = [tuple(reversed(range(n))), tuple(range(rings * n, (rings + 1) * n))]
    for k in range(rings):
        for i in range(n):
            j = (i + 1) % n
            faces.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    m._add(verts, faces, mat)


def heap(m, x, y, r, h, mat, z=G, n=9, sy=1.0):
    m.lathe(x, y, [(z, r), (z + h * 0.45, r * 0.72), (z + h * 0.85, r * 0.32), (z + h, r * 0.06)], mat, n=n, sy=sy)


def shovel(m, x, y, z, dx, dy, top=0.2):
    m.beam((x, y, z + 0.03), (x + dx, y + dy, z + top), 0.009, 0.009, "timber_light")
    m.plain_box(x, y, z, 0.034, 0.012, 0.045, "hair_grey", rot=math.atan2(dy, dx) + math.pi / 2)


def post(m, x, y, z, h, w=0.03, mat="timber"):
    m.plain_box(x, y, z, w, w, h, mat)


def tuft(m, x, y, s=1.0, mat="green"):
    m.ball(x, y, G + 0.008, 0.035 * s, mat, sz=0.5, seg=5, rings=3)


# ---------------------------------------------------------------- 3 x 3 farms

def orchard():
    """A walled fruit orchard: rows of apple, pear and fig trees inside a dry-stone wall, a tiled
    tool shed, a picker's ladder against a tree and baskets of fruit by the gate path."""
    m = Model("orchard")
    rnd = random.Random(11)
    slab(m, 2.9, 2.9, G, "turf")
    e = 1.36
    drywall(m, [(-0.33, -e), (-e, -e), (-e, e), (e, e), (e, -e), (0.15, -e)], rnd)
    for x in (-0.33, 0.15):
        m.box(x, -e, G, 0.085, 0.085, 0.17, "stone_light", bevel=0.01)
    m.plain_box(-0.09, -0.325, G, 0.2, 2.07, 0.005, "earth")
    m.plain_box(0.41, 0.62, G, 0.8, 0.18, 0.005, "earth")
    xs = (-1.0, -0.42, 0.24, 0.84)
    ys = (-0.95, -0.33, 0.29, 0.93)
    kinds = (
        dict(h=0.42, r=0.165, crown=("green", "green_dark"), fruit="red", flat=0.82),
        dict(h=0.5, r=0.14, crown=("green", "green"), fruit="tunic_yellow", flat=1.05),
        dict(h=0.36, r=0.185, crown=("green_dark", "green"), fruit="purple", flat=0.7, trunk="tunic_drab"),
        dict(h=0.42, r=0.165, crown=("green", "green_dark"), fruit="red", flat=0.82),
    )
    for j, y in enumerate(ys):
        for i, x in enumerate(xs):
            if j == 3 and i >= 2:
                continue
            k = dict(kinds[j])
            if (i + j) % 3 == 2:
                k["fruit"] = None
            jx, jy = rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.03)
            m.lathe(x + jx, y + jy, [(G, 0.11), (G + 0.005, 0.1)], "loam", n=8)
            tree(m, x + jx, y + jy, rnd, **k)
    # tool shed in the back corner
    sx, sy_, cx, cy = 0.6, 0.44, 0.84, 1.0
    m.box(cx, cy, G, sx + 0.04, sy_ + 0.04, 0.02, "stone")
    walls(m, cx, cy, G + 0.02, sx, sy_, 0.27, mat="plaster_warm", dado="ochre", dado_h=0.07)
    m.gable(cx, cy, G + 0.29, sx + 0.12, sy_ + 0.12, 0.15, "terracotta", axis="x", fill="plaster_warm")
    yf = cy - sy_ / 2
    door(m, cx - 0.12, yf - 0.002, G + 0.02, w=0.1, h=0.18)
    window(m, cx + 0.14, yf - 0.002, G + 0.14, w=0.06, h=0.07)
    # fruit gathered by the shed
    basket(m, 0.42, 0.72, G, "red", r=0.055)
    basket(m, 0.54, 0.76, G, "tunic_yellow", r=0.05)
    basket(m, 0.3, 0.76, G, "purple", r=0.05)
    m.plain_box(1.2, 0.68, G, 0.14, 0.14, 0.1, "timber_light")
    basket(m, 1.2, 0.68, G + 0.1, "red", r=0.05)
    # picking: ladder against an apple tree, baskets under the trees
    ladder(m, (-0.42 + 0.2, -0.99, G), (-0.42 + 0.07, -0.97, G + 0.31))
    basket(m, -0.2, -0.82, G, "red", r=0.05)
    basket(m, -0.72, -0.72, G, "red", r=0.045)
    basket(m, 0.52, -0.3, G, "tunic_yellow", r=0.05)
    basket(m, -0.7, 0.42, G, "purple", r=0.05)
    handcart(m, 0.1, -0.66, G, along="y")
    basket(m, 0.1, -0.61, G + 0.115, "tunic_yellow", r=0.048)
    basket(m, 0.1, -0.71, G + 0.115, "red", r=0.048)
    # windfalls
    for (x, y, c) in ((-1.1, -0.78, "red"), (-0.9, -1.1, "red"), (0.34, -1.08, "red"), (0.95, -0.2, "tunic_yellow"),
                      (-0.3, -0.2, "tunic_yellow"), (0.1, 0.42, "purple"), (-0.88, 0.2, "purple")):
        m.ball(x, y, G + 0.012, 0.018, c, seg=4, rings=2)
    return m


def pigfarm():
    """A pig farm: muddy timber-fenced pens in front of a long tiled sty, dark Iberian pigs rooting
    about, feeding troughs, an oak-shaded paddock for acorns and the herdsman's round thatched hut."""
    m = Model("pigfarm")
    rnd = random.Random(5)
    slab(m, 2.9, 2.9, G, "earth")
    x0, x1, xm = -1.32, 0.38, -0.47
    zm = G + 0.006
    m.plain_box((x0 + x1) / 2, -0.62, G, x1 - x0, 1.3, 0.006, "mud")
    for (x, y, r) in ((-0.95, -0.7, 0.13), (-0.05, -0.62, 0.11)):
        m.lathe(x, y, [(zm, r), (zm + 0.003, r * 0.94)], "water", n=9, sy=0.7)
    fence(m, [(x0, 0.03), (x0, -1.27), (x1, -1.27), (x1, 0.03)], h=0.14)
    fence(m, [(xm, -1.27), (xm, 0.03)], h=0.14)
    # sty: stone back and ends, open front on posts, one tiled slope
    m.box((x0 + x1) / 2, 0.44, G, x1 - x0 + 0.06, 0.07, 0.3, "stone", bevel=0.008)
    for x in (x0, xm, x1):
        m.box(x, 0.25, G, 0.07, 0.4, 0.2, "stone", bevel=0.008)
    for x in (x0, -0.9, xm, -0.04, x1):
        post(m, x, 0.06, G, 0.19, w=0.04)
    for (a, b) in ((x0, -0.9), (-0.04, x1)):
        m.box((a + b) / 2, 0.06, G, b - a, 0.05, 0.09, "stone", bevel=0.006)
    m.plain_box((x0 + x1) / 2, 0.25, G, x1 - x0 - 0.06, 0.34, 0.012, "thatch")
    m.plain_box((x0 + x1) / 2, 0.06, 0.2, x1 - x0 + 0.08, 0.04, 0.02, "timber")
    tiled_slope(m, (x0 - 0.08, 0.52, 0.37), (x1 + 0.08, 0.52, 0.37), (x0 - 0.08, -0.02, 0.215), (x1 + 0.08, -0.02, 0.215))
    for x in (x0 - 0.04, x1 + 0.04):
        m.beam((x, 0.5, 0.33), (x, 0.0, 0.185), 0.03, 0.02, "timber")
    pig(m, -1.1, 0.24, 0.3, z=G + 0.012, lying=True)
    pig(m, -0.2, 0.27, 2.8, z=G + 0.012, lying=True)
    # troughs
    for x in (-0.9, -0.05):
        m.plain_box(x, -1.16, zm, 0.34, 0.085, 0.045, "timber")
        m.plain_box(x, -1.16, zm + 0.04, 0.3, 0.05, 0.008, "wheat")
    # pigs in the pens
    for (x, y, r, s) in ((-1.1, -1.03, -0.6, 1.0), (-0.72, -1.02, -2.2, 1.05), (-0.74, -0.42, 2.0, 1.0),
                         (-1.12, -0.3, 1.0, 0.95), (-0.92, -0.72, 0.2, 1.1), (-0.25, -1.02, -1.2, 1.0),
                         (0.14, -1.0, -2.0, 1.05), (0.12, -0.35, 0.7, 1.0), (-0.27, -0.3, 2.6, 0.95)):
        pig(m, x, y, r, s=s, z=zm)
    for (x, y, r) in ((-0.62, -0.2, 0.5), (-0.56, -0.28, 1.4), (-0.66, -0.3, 2.9), (0.2, -0.7, 1.9)):
        pig(m, x, y, r, s=0.6, z=zm)
    # oak paddock
    m.plain_box(0.9, -0.42, G, 0.92, 1.7, 0.005, "turf")
    fence(m, [(x1, -1.27), (1.36, -1.27), (1.36, 0.43), (0.62, 0.43)], h=0.13)
    tree(m, 0.92, -0.5, rnd, h=0.78, r=0.3, crown=("green_dark", "green"), flat=0.72, lobes=5, tr=0.055)
    for (x, y, r, s) in ((0.72, -0.82, 0.4, 1.0), (1.12, -0.86, 2.4, 1.0), (0.66, -0.2, -0.8, 1.05), (1.14, -0.1, 3.4, 0.9)):
        pig(m, x, y, r, s=s, z=G + 0.005)
    for i in range(14):
        a = i * 2.4
        d = 0.12 + 0.03 * (i % 6)
        m.ball(0.92 + math.cos(a) * d * 1.3, -0.5 + math.sin(a) * d * 1.3, G + 0.012, 0.011, "bronze", seg=4, rings=2)
    m.plain_box(1.18, 0.3, G + 0.005, 0.26, 0.08, 0.04, "stone_light")
    m.plain_box(1.18, 0.3, G + 0.04, 0.22, 0.045, 0.008, "water")
    # back yard: herdsman's round hut, fire, a second oak, straw rick
    hx, hy = -0.9, 0.98
    m.frustum(hx, hy, G, 0.27, 0.26, 0.2, "stone", n=12)
    m.lathe(hx, hy, [(0.2, 0.34), (0.26, 0.3), (0.43, 0.17), (0.56, 0.06), (0.62, 0.015)], "thatch", n=12)
    m.lathe(hx, hy, [(0.55, 0.075), (0.585, 0.055)], "thatch_dark", n=8)
    m.plain_box(hx, hy - 0.262, G, 0.1, 0.03, 0.16, "dark")
    m.plain_box(hx, hy - 0.27, G + 0.16, 0.15, 0.04, 0.022, "timber")
    for s in (-1, 1):
        m.plain_box(hx + s * 0.06, hy - 0.27, G, 0.02, 0.04, 0.16, "timber")
    firepit(m, -0.42, 0.82, G)
    woodpile(m, -0.45, 1.2, G, rot=1.57, n=4)
    m.plain_box(-0.6, 0.72, G, 0.16, 0.05, 0.03, "timber_light")
    tree(m, 0.18, 1.05, rnd, h=0.62, r=0.23, crown=("green_dark", "green"), flat=0.72, lobes=4, tr=0.045)
    m.lathe(0.78, 0.95, [(G, 0.14), (0.1, 0.16), (0.2, 0.1), (0.27, 0.02)], "thatch", n=12)
    m.lathe(0.78, 0.95, [(0.27, 0.012), (0.36, 0.008)], "timber", n=5)
    handcart(m, 1.12, 1.12, G, along="y")
    sack(m, 1.12, 1.14, G + 0.11)
    for (x, y) in ((0.45, 0.72), (0.53, 0.78), (0.5, 0.66)):
        sack(m, x, y, G)
    fence(m, [(-1.36, 0.56), (-1.36, 1.36), (1.36, 1.36), (1.36, 0.62)], h=0.12)
    return m


def olivegrove():
    """An olive grove: gnarled silver-leaved trees planted in staggered rows on dry earth, a rubble
    stone hut, a harvest cloth spread under one tree with beating poles, baskets of dark olives."""
    m = Model("olivegrove")
    rnd = random.Random(23)
    slab(m, 2.9, 2.9, G, "earth")
    rows = (-1.06, -0.46, 0.14, 0.74)
    cloth_tree = (0.0, -0.46)
    for j, y in enumerate(rows):
        xs = (-1.05, -0.35, 0.35, 1.05) if j % 2 == 0 else (-0.7, 0.0, 0.7)
        for x in xs:
            if j == 3 and x < -0.5:
                continue
            tx, ty = (x, y) if (x, y) == cloth_tree else (x + rnd.uniform(-0.05, 0.05), y + rnd.uniform(-0.05, 0.05))
            if (x, y) != cloth_tree:
                m.lathe(tx, ty, [(G, 0.14), (G + 0.005, 0.125)], "loam", n=8)
            olive(m, tx, ty, rnd, s=rnd.uniform(0.95, 1.18))
    for x in (-0.35, 0.35, 1.05):
        olive(m, x + rnd.uniform(-0.04, 0.04), 1.22, rnd, s=0.95)
    # harvest cloth, fallen olives, beating poles, ladder
    cx, cy = cloth_tree
    c, s = math.cos(0.3), math.sin(0.3)
    hw = 0.3
    cs = [(cx + (a * c - b * s) * hw, cy + (a * s + b * c) * hw, G + 0.009) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    sheet(m, cs[0], cs[1], cs[2], cs[3], "linen", t=0.008)
    for i in range(20):
        a = rnd.uniform(0, TAU)
        d = rnd.uniform(0.07, 0.25)
        m.ball(cx + math.cos(a) * d, cy + math.sin(a) * d, G + 0.014, 0.011, "char" if i % 4 else "green_dark", seg=4, rings=2)
    m.beam((cx + 0.26, cy - 0.2, G), (cx + 0.1, cy - 0.06, G + 0.42), 0.009, 0.009, "timber_light")
    m.beam((cx - 0.3, cy - 0.1, G + 0.012), (cx - 0.05, cy - 0.34, G + 0.012), 0.009, 0.009, "timber_light")
    ladder(m, (0.7 + 0.2, -0.46 - 0.04, G), (0.7 + 0.06, -0.46, G + 0.3))
    basket(m, cx - 0.36, cy + 0.12, G, "char", r=0.055)
    basket(m, cx + 0.38, cy + 0.1, G, "char", r=0.05)
    basket(m, 0.92, -0.62, G, "green_dark", r=0.05)
    # rubble hut with a lean-to store
    hx, hy, sx, sy_ = -0.98, 0.98, 0.6, 0.46
    m.box(hx, hy, G, sx + 0.04, sy_ + 0.04, 0.02, "stone_dark")
    walls(m, hx, hy, G + 0.02, sx, sy_, 0.27, mat="stone", dado="stone_dark", dado_h=0.07, cornice=False)
    m.gable(hx, hy, G + 0.29, sx + 0.12, sy_ + 0.12, 0.15, "terracotta", axis="y", fill="stone")
    yf = hy - sy_ / 2
    door(m, hx, yf - 0.002, G + 0.02, w=0.1, h=0.18)
    window(m, hx + sx / 2 + 0.002, hy, G + 0.14, w=0.06, h=0.07, facing="side", shutters=False)
    for x in (-0.56, -0.42):
        post(m, x, 0.8, G, 0.2, w=0.03)
        post(m, x, 1.16, G, 0.2, w=0.03)
    sheet(m, (-0.69, 0.76, 0.25), (-0.69, 1.2, 0.25), (-0.38, 1.2, 0.215), (-0.38, 0.76, 0.215), "thatch_dark", t=0.02)
    for i in range(3):
        amphora(m, -0.6 + (i % 2) * 0.1, 0.9 + i * 0.1, G, s=1.1)
    basket(m, -0.5, 1.1, G, "char", r=0.05)
    basket(m, -0.98, 0.6, G, "char", r=0.055)
    basket(m, -0.84, 0.64, G, "green_dark", r=0.05)
    handcart(m, -0.2, 0.84, G, along="x")
    basket(m, -0.26, 0.84, G + 0.115, "char", r=0.05)
    basket(m, -0.14, 0.84, G + 0.115, "char", r=0.05)
    # boundary: an old dry-stone wall along the back and one side, sun-dried grass
    e = 1.37
    drywall(m, [(-0.2, -e), (-e, -e), (-e, e), (0.75, e)], rnd, h=0.08)
    for i in range(14):
        x, y = rnd.uniform(-1.25, 1.3), rnd.uniform(-1.25, 1.3)
        tuft(m, x, y, s=rnd.uniform(0.6, 1.0), mat="wheat" if i % 3 else "green")
    return m


def vine_row(m, x0, x1, y, rnd):
    length = x1 - x0
    n = max(1, int(round(length / 0.37)))
    for i in range(n + 1):
        post(m, x0 + length * i / n, y, G, 0.225, w=0.024, mat="timber_light")
    hedge(m, x0 - 0.03, x1 + 0.03, y, G + 0.075, 0.075, 0.095, "green")
    k = max(1, int(length / 0.16))
    for i in range(k):
        x = x0 + (i + 0.5) * length / k + rnd.uniform(-0.03, 0.03)
        sd = -1 if i % 2 == 0 else 1
        m.ball(x, y + sd * 0.04, G + 0.075, 0.026, "purple", sz=1.3, seg=5, rings=3)
        if i % 3 == 1:
            m.ball(x + 0.06, y, G + 0.155, 0.045, "green_dark", sz=0.55, seg=5, rings=3)


def vineyard():
    """A vineyard: parallel rows of staked vines heavy with dark grapes either side of a cart
    path, a small tiled press-house at the back, harvest baskets and a cart."""
    m = Model("vineyard")
    rnd = random.Random(31)
    slab(m, 2.9, 2.9, G, "loam")
    m.plain_box(0.0, -0.3, G, 0.22, 2.28, 0.005, "earth")
    m.plain_box(0.735, 0.66, G, 1.25, 0.2, 0.005, "earth")
    for i in range(13):
        y = -1.28 + i * 0.2
        vine_row(m, -1.3, -0.2, y, rnd)
        if i < 9:
            vine_row(m, 0.2, 1.3, y, rnd)
    # press-house
    cx, cy, sx, sy_ = 0.78, 1.04, 0.84, 0.5
    m.box(cx, cy, G, sx + 0.04, sy_ + 0.04, 0.02, "stone")
    walls(m, cx, cy, G + 0.02, sx, sy_, 0.3, mat="plaster", dado="purple", dado_h=0.08)
    m.gable(cx, cy, G + 0.32, sx + 0.12, sy_ + 0.12, 0.17, "terracotta", axis="x")
    yf = cy - sy_ / 2
    m.box(cx - 0.14, yf - 0.002, G + 0.02, 0.24, 0.014, 0.21, "dark")
    m.box(cx - 0.14, yf - 0.006, G + 0.23, 0.3, 0.026, 0.022, "timber")
    for s in (-1, 1):
        m.plain_box(cx - 0.14 + s * 0.128, yf - 0.006, G + 0.02, 0.02, 0.022, 0.21, "timber")
    m.plain_box(cx - 0.14, yf - 0.02, G + 0.02, 0.16, 0.05, 0.07, "stone_light")
    m.plain_box(cx - 0.14, yf - 0.02, G + 0.09, 0.13, 0.035, 0.006, "purple")
    window(m, cx + 0.22, yf - 0.002, G + 0.16, w=0.06, h=0.08)
    # harvest
    for i, (x, y) in enumerate(((0.3, 0.76), (0.42, 0.8), (0.24, 0.86), (1.24, 0.72), (1.14, 0.76))):
        basket(m, x, y, G, "purple", r=0.052)
    dolium(m, 1.28, 0.9, G, s=0.9)
    dolium(m, 1.28, 1.07, G, s=0.9, top="purple")
    handcart(m, 0.0, -0.4, G, along="y")
    basket(m, 0.0, -0.35, G + 0.115, "purple", r=0.05)
    basket(m, 0.0, -0.45, G + 0.115, "purple", r=0.05)
    basket(m, -0.06, 0.6, G, "purple", r=0.05)
    basket(m, 0.07, -1.2, G, "purple", r=0.05)
    for i in range(4):
        amphora(m, 0.22 + i * 0.09, 1.3, G, s=1.0)
    return m


# ---------------------------------------------------------------- 2 x 2 works

def fishery():
    """A fishing wharf on the river bank: a blue-banded tiled hut, racks of drying fish, a net hung
    out to dry, salting vats and sauce amphorae, and a short timber jetty with a moored boat at the back."""
    m = Model("fishery")
    rnd = random.Random(3)
    yb = 0.5  # bank edge; behind it is water
    gslab(m, 0, (yb - 0.96) / 2, 1.92, yb + 0.96, G, "earth")
    m.plain_box(0, (yb + 0.96) / 2, 0, 1.92, 0.96 - yb, 0.006, "water")
    for i in range(15):
        x = -0.9 + i * 0.128
        m.ball(x * 0.97 + rnd.uniform(-0.01, 0.01), yb + 0.005, 0.03, rnd.uniform(0.05, 0.065), rnd.choice(("stone", "stone_dark", "stone_light")),
               sz=0.55, seg=6, rings=4)
    for (x, y) in ((-0.88, 0.62), (-0.8, 0.66), (-0.84, 0.7), (0.86, 0.6), (0.8, 0.64)):
        m.lathe(x, y, [(0.0, 0.02), (0.1, 0.014), (0.19, 0.002)], "green_dark", n=5)
    # jetty
    jx, jw, jz = -0.14, 0.24, 0.075
    y0, y1 = 0.36, 0.92
    n = 11
    for i in range(n):
        y = y0 + (i + 0.5) * (y1 - y0) / n
        m.plain_box(jx, y, jz, jw, (y1 - y0) / n - 0.006, 0.014, "plank" if i % 3 else "timber_light")
    for s in (-1, 1):
        m.beam((jx + s * (jw / 2 - 0.02), y0, jz - 0.018), (jx + s * (jw / 2 - 0.02), y1, jz - 0.018), 0.02, 0.018, "timber")
        for y in (0.56, 0.74, 0.905):
            rod(m, (jx + s * (jw / 2 + 0.008), y, 0.0), (jx + s * (jw / 2 + 0.008), y, 0.14 if y > 0.8 else 0.1), 0.017, "timber", n=6)
    m.plain_box(jx, y0 - 0.03, G, jw, 0.08, 0.04, "stone_light")
    # moored boat
    bx, by = 0.18, 0.71
    m.lathe(bx, by, [(0.004, 0.012), (0.03, 0.047), (0.062, 0.06)], "timber", n=12, sy=3.3)
    m.lathe(bx, by, [(0.058, 0.047), (0.066, 0.049)], "timber_light", n=12, sy=3.6)
    for dy in (-0.07, 0.06):
        m.plain_box(bx, by + dy, 0.064, 0.105, 0.03, 0.01, "timber")
    m.beam((bx - 0.03, by - 0.15, 0.072), (bx + 0.03, by + 0.13, 0.078), 0.012, 0.01, "plank")
    m.ball(bx, by + 0.13, 0.078, 0.032, "thatch_dark", sz=0.6, seg=6, rings=4)
    m.beam((bx - 0.04, by + 0.16, 0.06), (jx + jw / 2 + 0.008, 0.905, 0.12), 0.006, 0.006, "linen")
    # an upturned boat on the bank
    m.lathe(-0.7, 0.24, [(G, 0.058), (G + 0.03, 0.046), (G + 0.055, 0.014)], "timber", n=12, sy=3.2)
    m.beam((-0.7, 0.07, G + 0.056), (-0.7, 0.41, G + 0.056), 0.012, 0.008, "timber_light")
    # hut
    cx, cy, sx, sy_ = -0.45, -0.46, 0.66, 0.46
    m.box(cx, cy, G, sx + 0.04, sy_ + 0.04, 0.02, "stone")
    walls(m, cx, cy, G + 0.02, sx, sy_, 0.29, mat="plaster", dado="blue", dado_h=0.08)
    m.gable(cx, cy, G + 0.31, sx + 0.12, sy_ + 0.12, 0.16, "terracotta", axis="x")
    yf = cy - sy_ / 2
    door(m, cx - 0.13, yf - 0.002, G + 0.02, w=0.1, h=0.19)
    window(m, cx + 0.15, yf - 0.002, G + 0.15, w=0.06, h=0.08)
    window(m, cx + sx / 2 + 0.002, cy, G + 0.15, w=0.06, h=0.08, facing="side", shutters=False)
    for i in range(4):
        amphora(m, -0.04, -0.66 + i * 0.1, G, s=1.1)
    for i in range(3):
        amphora(m, 0.06, -0.61 + i * 0.1, G, s=1.1)
    # drying racks hung with fish
    for ry in (-0.02, 0.2):
        rx0, rx1 = 0.12, 0.84
        for x in (rx0, rx1):
            post(m, x, ry, G, 0.25, w=0.022)
            m.beam((x, ry - 0.07, G), (x, ry, G + 0.18), 0.012, 0.012, "timber")
        m.plain_box((rx0 + rx1) / 2, ry, G + 0.235, rx1 - rx0 + 0.06, 0.016, 0.016, "timber_light")
        for i in range(11):
            x = rx0 + 0.06 + i * 0.06
            m.plain_box(x, ry, G + 0.14 + (i % 2) * 0.012, 0.03, 0.01, 0.085, "fish" if i % 3 else "stone_light")
            m.plain_box(x, ry, G + 0.125 + (i % 2) * 0.012, 0.018, 0.01, 0.02, "hair_grey")
    # salting vats
    vx, vy = 0.5, -0.6
    m.box(vx, vy, G, 0.62, 0.36, 0.1, "stone_light", bevel=0.01)
    for i, c in enumerate(("rust", "terracotta_dark")):
        m.plain_box(vx - 0.15 + i * 0.3, vy, G + 0.1, 0.24, 0.28, 0.003, "dark")
        m.plain_box(vx - 0.15 + i * 0.3, vy, G + 0.1, 0.21, 0.25, 0.007, c)
    for i in range(4):
        amphora(m, 0.3 + i * 0.105, -0.86, G, s=1.0)
    # net drying over a frame
    nx, ny = -0.36, 0.14
    for x in (nx - 0.24, nx + 0.24):
        post(m, x, ny, G, 0.22, w=0.02)
    m.plain_box(nx, ny, G + 0.21, 0.54, 0.014, 0.014, "timber_light")
    for sd in (-1, 1):
        sheet(m, (nx - 0.22, ny, G + 0.228), (nx + 0.22, ny, G + 0.228), (nx + 0.25, ny + sd * 0.15, G + 0.012),
              (nx - 0.25, ny + sd * 0.15, G + 0.012), "thatch_dark", t=0.005)
        for i in range(6):
            m.ball(nx - 0.23 + i * 0.092, ny + sd * 0.155, G + 0.014, 0.014, "timber_light", seg=5, rings=3)
        for f in (0.33, 0.66):
            m.beam((nx - 0.235, ny + sd * 0.15 * f, G + 0.229 - 0.216 * f), (nx + 0.235, ny + sd * 0.15 * f, G + 0.229 - 0.216 * f),
                   0.006, 0.004, "hide_dark")
    # baskets of the catch, rope
    basket(m, 0.02, 0.26, G, "fish", r=0.055)
    basket(m, 0.0, -0.14, G, "fish", r=0.05)
    basket(m, 0.1, -0.2, G, "fish", r=0.045)
    m.lathe(0.08, 0.4, [(G, 0.04), (G + 0.02, 0.04), (G + 0.02, 0.02)], "thatch", n=8)
    m.plain_box(0.86, -0.3, G, 0.1, 0.1, 0.09, "timber_light")
    return m


def claypit():
    """A clay pit: a stepped oval digging in red-ochre clay with seepage water at the bottom inside
    its spoil bank, heaps of dug clay, a thatched shelter over cut blocks, a handcart, a hand
    barrow, ladder, shovels."""
    m = Model("claypit")
    slab(m, 1.92, 1.92, G, "earth")
    cx, cy, e = -0.2, 0.16, 0.06
    eloop(m, cx, cy, e, [(0.7, 0.0), (0.61, 0.13), (0.54, 0.13), (0.54, 0.0)], "soil_light", n=28)
    eloop(m, cx, cy, e, [(0.56, 0.0), (0.56, 0.1), (0.42, 0.1), (0.42, 0.0)], "clay_light", n=28)
    eloop(m, cx, cy, e, [(0.44, 0.0), (0.44, 0.07), (0.3, 0.07), (0.3, 0.0)], "clay", n=28)
    eloop(m, cx, cy, e, [(0.32, 0.0), (0.32, 0.04), (0.17, 0.04), (0.17, 0.0)], "clay_dark", n=28)
    eloop(m, cx, cy, e, [(0.19, 0.0), (0.19, 0.02), (0.001, 0.02), (0.001, 0.0)], "clay", n=28)
    m.lathe(cx - 0.02, cy + 0.03, [(0.02, 0.12), (0.024, 0.11)], "water", n=10, sy=1.25)
    # diggings: loose heaps on the steps, ladder up the side, plank ramp over the bank
    heap(m, cx + 0.33, cy + 0.1, 0.06, 0.05, "clay_light", z=0.07, n=7)
    heap(m, cx - 0.2, cy - 0.3, 0.055, 0.045, "clay_dark", z=0.07, n=7)
    heap(m, cx - 0.34, cy + 0.32, 0.06, 0.05, "clay", z=0.1, n=7)
    ladder(m, (cx + 0.16, cy - 0.16, 0.02), (cx + 0.47, cy - 0.38, 0.14), w=0.06, rungs=6)
    m.beam((cx + 0.66, cy - 0.02, G), (cx + 0.5, cy - 0.02, 0.132), 0.09, 0.012, "plank")
    m.beam((cx + 0.52, cy - 0.02, 0.13), (cx + 0.36, cy - 0.02, 0.1), 0.09, 0.012, "plank")
    shovel(m, cx + 0.08, cy + 0.3, 0.04, 0.03, 0.05, top=0.2)
    shovel(m, cx - 0.36, cy - 0.12, 0.07, -0.04, 0.02, top=0.2)
    m.frustum(cx + 0.2, cy + 0.16, 0.04, 0.022, 0.028, 0.04, "timber", n=6)
    m.frustum(cx - 0.12, cy - 0.38, 0.07, 0.022, 0.028, 0.04, "timber", n=6)
    # heaps of clay waiting to be carted
    heap(m, 0.72, 0.2, 0.15, 0.14, "clay", n=9)
    heap(m, 0.74, 0.5, 0.13, 0.11, "clay_light", n=9)
    heap(m, 0.62, 0.74, 0.12, 0.1, "clay_dark", n=9)
    shovel(m, 0.72, 0.2, G + 0.1, 0.05, -0.03, top=0.19)
    # shelter with cut blocks drying
    sx, sy_ = 0.56, -0.62
    for dx in (-0.24, 0.24):
        for dy in (-0.18, 0.18):
            post(m, sx + dx, sy_ + dy, G, 0.26, w=0.03)
    for dy in (-0.18, 0.18):
        m.plain_box(sx, sy_ + dy, G + 0.25, 0.56, 0.03, 0.025, "timber")
    m.gable(sx, sy_, G + 0.275, 0.66, 0.54, 0.15, "thatch", axis="x")
    m.gable(sx, sy_, G + 0.415, 0.7, 0.1, 0.03, "thatch_dark", axis="x")
    for row in range(3):
        for i in range(4 - row):
            m.plain_box(sx - 0.15 + i * 0.085 + row * 0.04, sy_ + 0.05, G + row * 0.042, 0.075, 0.12, 0.04,
                        "clay" if (i + row) % 2 else "clay_light")
    for i in range(3):
        m.plain_box(sx - 0.12 + i * 0.1, sy_ - 0.1, G, 0.085, 0.085, 0.045, "clay_dark" if i % 2 else "clay")
    shovel(m, sx + 0.3, sy_ - 0.1, G, -0.045, 0.0, top=0.21)
    # handcart loaded with clay, hand barrow, water butt
    handcart(m, -0.58, -0.72, G, along="x")
    m.ball(-0.58, -0.72, G + 0.115, 0.085, "clay", sz=0.5, seg=7, rings=4)
    bx, by = 0.05, -0.8
    for s in (-1, 1):
        m.beam((bx - 0.2, by + s * 0.05, G + 0.03), (bx + 0.2, by + s * 0.05, G + 0.03), 0.012, 0.012, "timber")
        for dx in (-0.1, 0.1):
            post(m, bx + dx, by + s * 0.05, G, 0.03, w=0.012)
    m.plain_box(bx, by, G + 0.04, 0.22, 0.12, 0.012, "plank")
    m.ball(bx, by, G + 0.055, 0.07, "clay_light", sz=0.5, seg=7, rings=4)
    m.frustum(-0.82, -0.82, G, 0.05, 0.058, 0.1, "timber_light", n=8)
    m.lathe(-0.82, -0.82, [(G + 0.094, 0.05), (G + 0.102, 0.05)], "water", n=8)
    m.frustum(0.86, -0.2, G, 0.03, 0.036, 0.05, "timber", n=6)
    return m


def lumberyard():
    """A timber yard: a staked pile of felled trunks, stacks of sawn planks on bearers, a log on
    trestles under a two-man saw, an open tiled drying shed, an axe in a stump and a timber cart."""
    m = Model("lumberyard")
    slab(m, 1.92, 1.92, G, "earth")
    # pile of trunks
    r = 0.056
    for row, cnt in enumerate((4, 3, 2)):
        for i in range(cnt):
            x = -0.67 + (i - (cnt - 1) / 2) * (2 * r + 0.004)
            y0 = -0.02 + 0.03 * ((i + row) % 2)
            log(m, (x, y0, G + r + row * r * 1.74), (x, y0 + 0.82, G + r + row * r * 1.74), r)
    for x in (-0.67 - 0.245, -0.67 + 0.245):
        for y in (0.14, 0.64):
            m.beam((x, y, G), (x, y, G + 0.2), 0.024, 0.024, "timber_light")
    # stacks of sawn planks, layers kept apart by bearers
    def stack(cx, cy, sx, sy, layers, along="x"):
        for k in range(layers):
            z = G + 0.02 + k * 0.034
            for t in (-0.36, 0.0, 0.36):
                if along == "x":
                    m.plain_box(cx + t * sx, cy, z - 0.012, 0.024, sy, 0.012, "timber")
                else:
                    m.plain_box(cx, cy + t * sy, z - 0.012, sx, 0.024, 0.012, "timber")
            for b in range(3):
                off = (b - 1) * (sy if along == "x" else sx) / 3
                d = 0.012 * ((k + b) % 3 - 1)
                if along == "x":
                    m.plain_box(cx + d, cy + off, z, sx, sy / 3 - 0.008, 0.022, "plank" if (k + b) % 4 else "timber_light")
                else:
                    m.plain_box(cx + off, cy + d, z, sx / 3 - 0.008, sy, 0.022, "plank" if (k + b) % 4 else "timber_light")
    stack(-0.1, 0.68, 0.52, 0.27, 5)
    stack(-0.08, 0.32, 0.46, 0.24, 3)
    # open drying shed
    cx, cy = 0.58, 0.46
    for dx in (-0.25, 0.25):
        for dy in (-0.33, 0.0, 0.33):
            post(m, cx + dx, cy + dy, G, 0.36, w=0.04)
        m.plain_box(cx + dx, cy, G + 0.35, 0.045, 0.74, 0.03, "timber")
    for dy in (-0.33, 0.33):
        m.plain_box(cx, cy + dy, G + 0.35, 0.54, 0.035, 0.03, "timber")
    m.gable(cx, cy, G + 0.38, 0.64, 0.86, 0.17, "terracotta", axis="y", fill="timber_light", overhang=0.07)
    stack(cx - 0.02, cy + 0.1, 0.3, 0.5, 4, along="y")
    for i in range(5):
        m.beam((cx - 0.18 + i * 0.07, cy - 0.3, G), (cx - 0.18 + i * 0.07, cy - 0.22, G + 0.33), 0.05, 0.012, "plank" if i % 2 else "timber_light")
    # saw trestles
    sx, sy_ = 0.0, -0.36
    m.lathe(sx + 0.04, sy_, [(G, 0.24), (G + 0.004, 0.22)], "plank", n=10, sy=0.8)
    for x in (sx - 0.2, sx + 0.2):
        m.beam((x, sy_ - 0.11, G), (x, sy_ + 0.09, G + 0.2), 0.026, 0.022, "timber")
        m.beam((x, sy_ + 0.11, G), (x, sy_ - 0.09, G + 0.2), 0.026, 0.022, "timber")
    m.beam((sx - 0.2, sy_, G + 0.06), (sx + 0.2, sy_, G + 0.06), 0.02, 0.02, "timber")
    lz = G + 0.178
    log(m, (sx - 0.34, sy_, lz), (sx + 0.32, sy_, lz), 0.05)
    m.plain_box(sx + 0.06, sy_, lz + 0.02, 0.008, 0.36, 0.04, "hair_grey")
    for s in (-1, 1):
        m.plain_box(sx + 0.06, sy_ + s * 0.19, lz + 0.01, 0.016, 0.02, 0.085, "timber_light")
    log(m, (sx - 0.36, sy_ - 0.24, G + 0.045), (sx - 0.14, sy_ - 0.28, G + 0.045), 0.045)
    m.frustum(sx + 0.32, sy_ - 0.22, G, 0.047, 0.047, 0.07, "timber", n=7)
    m.lathe(sx + 0.32, sy_ - 0.22, [(G + 0.066, 0.038), (G + 0.074, 0.038)], "plank", n=7)
    # chopping stump with an axe, split firewood
    px, py = 0.62, -0.66
    m.frustum(px, py, G, 0.075, 0.062, 0.085, "timber", n=8)
    m.lathe(px, py, [(G + 0.08, 0.05), (G + 0.09, 0.05)], "plank", n=8)
    m.plain_box(px, py, G + 0.085, 0.045, 0.012, 0.04, "hair_grey", rot=0.5)
    m.beam((px, py, G + 0.105), (px + 0.11, py + 0.06, G + 0.2), 0.012, 0.012, "timber_light")
    woodpile(m, 0.8, -0.34, G, rot=0.0, n=4)
    woodpile(m, 0.42, -0.84, G, rot=1.57, n=3)
    for (x, y, rt) in ((0.76, -0.78, 0.4), (0.5, -0.56, 1.3), (0.72, -0.52, 2.2)):
        m.plain_box(x, y, G, 0.07, 0.022, 0.02, "plank", rot=rt)
    # timber cart with a trunk aboard
    tx, ty = -0.62, -0.58
    m.plain_box(tx, ty, G + 0.07, 0.2, 0.44, 0.03, "timber_light")
    for sd in (-1, 1):
        for dy in (-0.13, 0.13):
            m.capsule((tx + sd * 0.11, ty + dy, G + 0.062), (tx + sd * 0.125, ty + dy, G + 0.062), 0.062, 0.062, "timber", n=10)
        m.beam((tx + sd * 0.085, ty - 0.2, G + 0.1), (tx + sd * 0.085, ty - 0.2, G + 0.19), 0.016, 0.016, "timber")
        m.beam((tx + sd * 0.085, ty + 0.2, G + 0.1), (tx + sd * 0.085, ty + 0.2, G + 0.19), 0.016, 0.016, "timber")
    log(m, (tx - 0.035, ty - 0.27, G + 0.15), (tx - 0.035, ty + 0.3, G + 0.15), 0.048)
    log(m, (tx + 0.045, ty - 0.24, G + 0.142), (tx + 0.045, ty + 0.26, G + 0.142), 0.04)
    m.beam((tx, ty - 0.22, G + 0.08), (tx, ty - 0.37, G + 0.04), 0.016, 0.016, "timber")
    return m


def mine():
    """A mine: a craggy outcrop with a timber-propped adit running into it, a plank barrow-way
    down to ore heaps, a windlass over an air shaft, a washing table fed from a tank and a tiled
    tool shed."""
    m = Model("mine")
    rnd = random.Random(8)
    slab(m, 1.92, 1.92, G, "earth")
    # outcrop
    for (x, y, r, h, mat) in ((-0.3, 0.46, 0.46, 0.6, "stone"), (0.24, 0.52, 0.4, 0.5, "stone_dark"),
                              (-0.66, 0.28, 0.26, 0.32, "stone_dark"), (0.58, 0.44, 0.3, 0.34, "stone"),
                              (-0.02, 0.6, 0.32, 0.7, "stone"), (-0.52, 0.66, 0.26, 0.44, "stone_dark"),
                              (0.1, 0.22, 0.2, 0.2, "stone")):
        boulder(m, x, y, r, h, mat, rnd, n=9)
    for (x, y, r) in ((-0.84, 0.02, 0.07), (0.34, 0.08, 0.08), (0.78, 0.12, 0.06), (-0.78, -0.2, 0.05), (0.86, 0.72, 0.06)):
        boulder(m, x, y, r, r * 0.9, "stone_dark", rnd, n=6)
    for (x, y) in ((-0.82, 0.62), (0.72, 0.8), (0.4, 0.86)):
        tuft(m, x, y, s=1.4, mat="green_dark")
    # adit: a dark mouth cut into the rock, boxed in with props and lagging
    ax, ay = -0.3, -0.02
    m.box(ax, ay + 0.16, G, 0.4, 0.3, 0.36, "stone_dark", bevel=0.03)
    m.plain_box(ax, ay + 0.06, G, 0.21, 0.4, 0.235, "char")
    for y in (ay - 0.15, ay - 0.03):
        for s in (-1, 1):
            m.beam((ax + s * 0.135, y, G), (ax + s * 0.115, y, G + 0.25), 0.04, 0.04, "timber")
        m.plain_box(ax, y, G + 0.245, 0.34, 0.045, 0.04, "timber")
    for i in range(5):
        m.plain_box(ax - 0.12 + i * 0.06, ay - 0.09, G + 0.285, 0.052, 0.2, 0.014, "plank" if i % 2 else "timber_light")
    for s in (-1, 1):
        m.plain_box(ax + s * 0.128, ay - 0.09, G + 0.15, 0.012, 0.14, 0.085, "timber_light")
    # barrow-way of planks with an ore sledge
    for i in range(10):
        m.plain_box(ax, ay - 0.2 - i * 0.068, G, 0.17, 0.05, 0.01, "plank" if i % 3 else "timber_light")
    for s in (-1, 1):
        m.plain_box(ax + s * 0.07, ay - 0.52, G + 0.01, 0.014, 0.7, 0.01, "timber")
    m.plain_box(ax, ay - 0.5, G + 0.02, 0.13, 0.19, 0.05, "timber")
    m.ball(ax, ay - 0.5, G + 0.07, 0.06, "ore", sz=0.55, seg=7, rings=4)
    # ore heaps, sorted
    for (x, y, r, h) in ((-0.68, -0.52, 0.17, 0.15), (-0.72, -0.2, 0.11, 0.09), (-0.08, -0.82, 0.13, 0.11)):
        heap(m, x, y, r, h, "ore", n=9)
        for i in range(9):
            a = i * 2.4 + x
            f = 0.25 + 0.07 * (i % 5)
            m.ball(x + math.cos(a) * r * (1 - f) * 0.92, y + math.sin(a) * r * (1 - f) * 0.92, G + h * f * 1.15 + 0.008, 0.017,
                   "bronze" if i % 4 == 0 else "rust", seg=5, rings=3)
    m.lathe(-0.7, -0.82, [(G, 0.05), (G + 0.03, 0.062), (G + 0.04, 0.06)], "thatch_dark", n=8)
    m.ball(-0.7, -0.82, G + 0.04, 0.045, "ore", sz=0.5, seg=6, rings=4)
    shovel(m, -0.5, -0.4, G, -0.06, -0.03, top=0.2)
    # windlass over a stone-collared shaft
    wx, wy = 0.1, -0.3
    ring_seg(m, wx, wy, 0.06, 0.105, G, G + 0.06, 0, TAU, "stone", n=10)
    m.lathe(wx, wy, [(G, 0.062), (G + 0.02, 0.062)], "char", n=10)
    for s in (-1, 1):
        m.beam((wx + s * 0.14, wy - 0.07, G), (wx + s * 0.14, wy, G + 0.24), 0.022, 0.022, "timber")
        m.beam((wx + s * 0.14, wy + 0.07, G), (wx + s * 0.14, wy, G + 0.24), 0.022, 0.022, "timber")
    rod(m, (wx - 0.17, wy, G + 0.215), (wx + 0.17, wy, G + 0.215), 0.022, "timber_light", n=7)
    m.beam((wx + 0.18, wy, G + 0.215), (wx + 0.18, wy - 0.05, G + 0.17), 0.012, 0.012, "timber")
    m.beam((wx + 0.17, wy - 0.05, G + 0.17), (wx + 0.23, wy - 0.05, G + 0.17), 0.012, 0.012, "timber")
    m.plain_box(wx, wy, G + 0.09, 0.006, 0.006, 0.12, "linen")
    m.frustum(wx, wy, G + 0.05, 0.022, 0.028, 0.045, "timber", n=6)
    # washing table: tank, sloping trough, settling box
    tx0, tx1, ty = 0.06, 0.58, -0.72
    m.frustum(tx0 - 0.02, ty, G, 0.06, 0.066, 0.2, "timber_light", n=8)
    m.lathe(tx0 - 0.02, ty, [(G + 0.19, 0.056), (G + 0.204, 0.056)], "water", n=8)
    m.beam((tx0, ty, G + 0.15), (tx1, ty, G + 0.06), 0.15, 0.012, "plank")
    for s in (-1, 1):
        m.beam((tx0, ty + s * 0.07, G + 0.15), (tx1, ty + s * 0.07, G + 0.06), 0.014, 0.035, "timber")
    m.beam((tx0 + 0.03, ty, G + 0.158), (tx1, ty, G + 0.068), 0.08, 0.006, "water")
    for f in (0.2, 0.75):
        x = tx0 + (tx1 - tx0) * f
        for s in (-1, 1):
            post(m, x, ty + s * 0.07, G, 0.15 - 0.09 * f, w=0.02)
    m.box(tx1 + 0.12, ty, G, 0.24, 0.24, 0.07, "stone_light", bevel=0.008)
    m.plain_box(tx1 + 0.12, ty, G + 0.07, 0.18, 0.18, 0.004, "water")
    heap(m, tx1 + 0.14, ty + 0.22, 0.07, 0.06, "ore", n=7)
    # tool shed
    cx, cy, sx, sy_ = 0.66, -0.2, 0.42, 0.36
    m.box(cx, cy, G, sx + 0.04, sy_ + 0.04, 0.02, "stone")
    walls(m, cx, cy, G + 0.02, sx, sy_, 0.25, mat="plaster_warm", dado="stone_dark", dado_h=0.07)
    m.gable(cx, cy, G + 0.27, sx + 0.1, sy_ + 0.1, 0.13, "terracotta", axis="y", fill="plaster_warm")
    door(m, cx - sx / 2 - 0.002, cy, G + 0.02, w=0.1, h=0.17, facing="side")
    window(m, cx, cy - sy_ / 2 - 0.002, G + 0.13, w=0.06, h=0.07, shutters=False)
    # pit props stacked ready
    for i, (dy, dz) in enumerate(((0.0, 0.0), (0.06, 0.0), (0.03, 0.05))):
        log(m, (-0.52, -0.92 + dy, G + 0.03 + dz), (-0.2, -0.92 + dy, G + 0.03 + dz), 0.028, n=6)
    return m


def pottery():
    """A potter's works: plastered tiled workshop, a domed brick kiln with fire showing at the
    stoke-hole and vent, pots and amphorae drying on boards under a striped awning and in the sun,
    the wheel, a clay heap and a sherd dump."""
    m = Model("pottery")
    slab(m, 1.92, 1.92, G, "earth")
    # workshop
    cx, cy, sx, sy_ = -0.38, 0.52, 0.92, 0.56
    m.box(cx, cy, G, sx + 0.04, sy_ + 0.04, 0.02, "stone")
    z0, h = G + 0.02, 0.32
    walls(m, cx, cy, z0, sx, sy_, h, mat="plaster", dado="terracotta_dark", dado_h=0.09)
    m.gable(cx, cy, z0 + h, sx + 0.12, sy_ + 0.12, 0.19, "terracotta", axis="x")
    yf = cy - sy_ / 2
    m.box(cx + 0.2, yf - 0.002, z0, 0.3, 0.014, 0.23, "dark")
    m.box(cx + 0.2, yf - 0.006, z0 + 0.23, 0.36, 0.026, 0.022, "timber")
    for s in (-1, 1):
        m.plain_box(cx + 0.2 + s * 0.158, yf - 0.006, z0, 0.02, 0.022, 0.23, "timber")
    window(m, cx - 0.24, yf - 0.002, z0 + 0.14, w=0.07, h=0.08)
    window(m, cx - sx / 2 - 0.002, cy, z0 + 0.14, w=0.06, h=0.08, facing="side", shutters=False)
    # striped awning over the drying shelves
    ax0, ax1 = cx - 0.44, cx + 0.44
    ya, zh, zl = yf - 0.42, z0 + 0.31, z0 + 0.22
    ns = 9
    for i in range(ns):
        xa, xb = ax0 + (ax1 - ax0) * i / ns, ax0 + (ax1 - ax0) * (i + 1) / ns
        mat = "ochre" if i % 2 == 0 else "linen"
        sheet(m, (xa, yf - 0.004, zh), (xb, yf - 0.004, zh), (xb, ya, zl), (xa, ya, zl), mat)
        m.plain_box((xa + xb) / 2, ya, zl - 0.03, xb - xa, 0.006, 0.03, mat)
    for x in (ax0 + 0.015, cx, ax1 - 0.015):
        post(m, x, ya + 0.015, G, zl - G - 0.006, w=0.022)
    m.plain_box(cx, ya + 0.015, zl - 0.022, ax1 - ax0, 0.016, 0.016, "timber")
    # shelving against the wall, two boards of ware
    for k, z in enumerate((G + 0.06, G + 0.15)):
        m.plain_box(cx - 0.24, yf - 0.07, z, 0.4, 0.09, 0.012, "timber_light")
        for i in range(7):
            pot(m, cx - 0.41 + i * 0.057, yf - 0.07, z + 0.012, s=0.95, mat="terracotta" if (i + k) % 3 else "clay_light")
    for x in (cx - 0.43, cx - 0.05):
        m.plain_box(x, yf - 0.07, G, 0.016, 0.09, 0.15, "timber")
    # wheel under the awning edge
    wx, wy = cx + 0.2, yf - 0.28
    m.lathe(wx, wy, [(G, 0.035), (G + 0.045, 0.014), (G + 0.055, 0.066), (G + 0.068, 0.066)], "stone_light", n=10)
    pot(m, wx, wy, G + 0.068, s=1.3, mat="clay", n=8)
    m.lathe(wx - 0.11, wy + 0.05, [(G, 0.022), (G + 0.04, 0.014), (G + 0.046, 0.03), (G + 0.054, 0.03)], "timber_light", n=7)
    m.frustum(wx + 0.11, wy + 0.06, G, 0.03, 0.036, 0.045, "timber", n=7)
    # boards of ware drying in the sun
    for r, y in enumerate((-0.5, -0.66, -0.82)):
        m.plain_box(-0.42, y, G, 0.8, 0.1, 0.014, "plank")
        if r < 2:
            for i in range(12):
                pot(m, -0.78 + i * 0.066, y, G + 0.014, s=1.15 if r == 0 else 1.0, mat=("terracotta", "clay_light", "clay")[(i // 4 + r) % 3])
        else:
            for i in range(8):
                amphora(m, -0.76 + i * 0.097, y, G + 0.014, s=0.95)
    # kiln
    kx, ky = 0.5, 0.36
    m.frustum(kx, ky, G, 0.275, 0.26, 0.17, "terracotta_dark", n=14)
    m.lathe(kx, ky, [(G + 0.17, 0.268), (G + 0.19, 0.268)], "stone_dark", n=14)
    m.lathe(kx, ky, [(G + 0.19, 0.25), (G + 0.29, 0.22), (G + 0.37, 0.16), (G + 0.42, 0.095), (G + 0.435, 0.08)], "terracotta", n=14)
    ring_seg(m, kx, ky, 0.042, 0.085, G + 0.42, G + 0.475, 0, TAU, "stone_dark", n=10)
    m.lathe(kx, ky, [(G + 0.43, 0.044), (G + 0.46, 0.044)], "glow", n=10)
    # stoke-hole in a short brick fire tunnel
    m.box(kx, ky - 0.3, G, 0.24, 0.16, 0.19, "terracotta_dark", bevel=0.012)
    arch(m, kx, ky - 0.381, G, 0.16, 0.16, "stone_dark", depth=0.012)
    arch(m, kx, ky - 0.384, G, 0.12, 0.13, "char", depth=0.012)
    arch(m, kx, ky - 0.387, G, 0.085, 0.07, "glow", depth=0.012)
    m.lathe(kx, ky - 0.5, [(G, 0.11), (G + 0.004, 0.1)], "char", n=9, sy=0.7)
    woodpile(m, kx + 0.3, ky - 0.36, G, rot=1.57, n=4)
    woodpile(m, kx + 0.3, ky - 0.58, G, rot=1.57, n=3)
    # clay heap and soaking trough, finished jars, sherd dump
    heap(m, 0.2, -0.74, 0.12, 0.1, "clay", n=9)
    m.box(0.44, -0.78, G, 0.22, 0.14, 0.06, "stone_light", bevel=0.008)
    m.plain_box(0.44, -0.78, G + 0.06, 0.17, 0.09, 0.004, "water")
    dolium(m, 0.74, -0.52, G, s=1.0, top="dark")
    dolium(m, 0.78, -0.74, G, s=0.9, top="dark")
    for (x, y) in ((0.14, -0.36), (0.24, -0.4), (0.16, -0.47)):
        amphora(m, x, y, G, s=1.1)
    heap(m, 0.72, 0.8, 0.12, 0.07, "terracotta_dark", n=8)
    for i in range(8):
        a = i * 0.8
        m.plain_box(0.72 + math.cos(a) * 0.1, 0.8 + math.sin(a) * 0.08, G + 0.01 + (i % 3) * 0.012, 0.045, 0.03, 0.012,
                    "terracotta" if i % 2 else "clay_light", rot=a * 1.7)
    return m


def oilpress():
    """An olive-oil works: a stone press-house whose open bay shows the long lever press bearing
    on a stack of pressing mats, its beam running out into the yard to a windlass and stone weight;
    a round crushing mill (trapetum), sunk storage jars along the wall, a settling vat, amphorae."""
    m = Model("oilpress")
    slab(m, 1.92, 1.92, G, "earth")
    gslab(m, 0.0, 0.36, 1.8, 1.04, G + 0.006, "paving")
    z0, h = G + 0.02, 0.36
    # closed range on the left, open bay on the right, one roof over both
    cx, cy, sx, sy_ = -0.3, 0.52, 1.02, 0.56
    m.box(0, cy, G, 1.68, sy_ + 0.06, 0.02, "stone_dark")
    walls(m, cx, cy, z0, sx, sy_, h, mat="stone", dado="stone_dark", dado_h=0.09, cornice=False)
    yf, ybk = cy - sy_ / 2, cy + sy_ / 2
    bx0, bx1 = cx + sx / 2, 0.8
    m.box((bx0 + bx1) / 2, ybk - 0.04, z0, bx1 - bx0, 0.08, h, "stone", bevel=0.006)
    m.box(bx1 - 0.045, cy, z0, 0.09, sy_, 0.13, "stone", bevel=0.006)
    for y in (yf + 0.05, ybk - 0.05):
        m.box(bx1 - 0.05, y, z0, 0.1, 0.1, h, "stone_light", bevel=0.01)
    m.plain_box(0, yf + 0.03, z0 + h - 0.03, 1.66, 0.06, 0.03, "timber")
    m.gable(0, cy, z0 + h, 1.8, sy_ + 0.14, 0.2, "terracotta", axis="x", fill="stone")
    door(m, cx + 0.22, yf - 0.002, z0, w=0.11, h=0.2)
    window(m, cx - 0.1, yf - 0.002, z0 + 0.2, w=0.06, h=0.07, shutters=False)
    window(m, cx - sx / 2 - 0.002, cy, z0 + 0.18, w=0.06, h=0.08, facing="side", shutters=False)
    # lever press: bed, mats, long beam from the back wall out to the yard
    px = (bx0 + bx1) / 2 - 0.03
    m.frustum(px, cy + 0.04, z0, 0.13, 0.13, 0.045, "stone_light", n=12)
    for i in range(5):
        m.lathe(px, cy + 0.04, [(z0 + 0.045 + i * 0.022, 0.085), (z0 + 0.063 + i * 0.022, 0.085)], "thatch_dark" if i % 2 else "thatch", n=10)
    m.plain_box(px, cy + 0.04, z0 + 0.155, 0.16, 0.16, 0.02, "timber")
    by0, by1 = ybk - 0.08, -0.4
    m.beam((px, by0, z0 + 0.175), (px, by1, z0 + 0.2), 0.075, 0.07, "timber")
    for s in (-1, 1):
        post(m, px + s * 0.07, ybk - 0.13, z0, 0.3, w=0.045)
        post(m, px + s * 0.075, -0.3, G, 0.34, w=0.04)
    m.plain_box(px, -0.3, G + 0.33, 0.21, 0.045, 0.035, "timber")
    rod(m, (px - 0.13, -0.3, G + 0.09), (px + 0.13, -0.3, G + 0.09), 0.024, "timber_light", n=7)
    m.beam((px + 0.14, -0.3, G + 0.09), (px + 0.14, -0.38, G + 0.15), 0.012, 0.012, "timber")
    m.plain_box(px, -0.4, G + 0.09, 0.008, 0.008, 0.13, "linen")
    m.box(px, -0.44, G, 0.17, 0.15, 0.1, "stone", bevel=0.02)
    # oil runs to a settling vat beside the bay
    m.box(0.78, 0.04, G, 0.24, 0.24, 0.08, "stone_light", bevel=0.008)
    m.plain_box(0.78, 0.04, G + 0.08, 0.18, 0.18, 0.004, "tunic_ochre")
    m.plain_box(0.7, 0.19, G, 0.04, 0.12, 0.03, "stone_light")
    # trapetum
    tx, ty = -0.36, -0.42
    ring_seg(m, tx, ty, 0.14, 0.225, G, G + 0.12, 0, TAU, "stone_light", n=16)
    m.lathe(tx, ty, [(G, 0.145), (G + 0.05, 0.145)], "olive_dark", n=14)
    m.frustum(tx, ty, G + 0.05, 0.04, 0.035, 0.11, "stone", n=8)
    a = 0.5
    c, s = math.cos(a), math.sin(a)
    for sd in (-1, 1):
        m.ball(tx + sd * c * 0.095, ty + sd * s * 0.095, G + 0.125, 0.066, "stone_dark", seg=8, rings=5)
    m.beam((tx - c * 0.4, ty - s * 0.4, G + 0.115), (tx + c * 0.4, ty + s * 0.4, G + 0.115), 0.022, 0.022, "timber")
    # sunk storage jars along the wall, amphorae, olives coming in
    for i in range(4):
        dolium(m, cx - 0.4 + i * 0.165, yf - 0.12, G + 0.006, s=0.95, top="timber" if i != 2 else "tunic_ochre")
    for i in range(4):
        amphora(m, 0.5 + i * 0.1, -0.76, G, s=1.1)
    for i in range(3):
        amphora(m, 0.55 + i * 0.1, -0.86, G, s=1.1)
    basket(m, -0.74, -0.62, G, "char", r=0.058)
    basket(m, -0.8, -0.44, G, "char", r=0.052)
    basket(m, -0.68, -0.78, G, "green_dark", r=0.052)
    basket(m, -0.04, -0.72, G, "char", r=0.052)
    for (x, y) in ((-0.3, -0.84), (-0.19, -0.8)):
        sack(m, x, y, G)
    return m


def winery():
    """A winery: a tiled press-house with a porch over the stone treading vat, must running to a
    sunk jar, a walled yard of half-buried dolia, stacked amphorae and a vine-covered pergola."""
    m = Model("winery")
    rnd = random.Random(17)
    slab(m, 1.92, 1.92, G, "earth")
    z0, h = G + 0.02, 0.34
    cx, cy, sx, sy_ = -0.32, 0.54, 1.06, 0.56
    m.box(cx, cy, G, sx + 0.04, sy_ + 0.04, 0.02, "stone")
    walls(m, cx, cy, z0, sx, sy_, h, mat="plaster_warm", dado="purple", dado_h=0.09)
    m.gable(cx, cy, z0 + h, sx + 0.12, sy_ + 0.12, 0.2, "terracotta", axis="x", fill="plaster_warm")
    yf = cy - sy_ / 2
    door(m, cx + 0.34, yf - 0.002, z0, w=0.11, h=0.2)
    window(m, cx + sx / 2 + 0.002, cy, z0 + 0.17, w=0.06, h=0.08, facing="side", shutters=False)
    m.box(cx - 0.2, yf - 0.002, z0, 0.3, 0.014, 0.22, "dark")
    m.box(cx - 0.2, yf - 0.006, z0 + 0.22, 0.36, 0.026, 0.022, "timber")
    # porch over the treading vat
    px0, px1 = cx - sx / 2 + 0.02, cx + 0.14
    yp = yf - 0.3
    tiled_slope(m, (px0 - 0.03, yf + 0.0, z0 + 0.33), (px1 + 0.03, yf + 0.0, z0 + 0.33), (px0 - 0.03, yp - 0.04, z0 + 0.235), (px1 + 0.03, yp - 0.04, z0 + 0.235))
    for x in (px0 + 0.02, px1 - 0.02):
        post(m, x, yp, G, z0 + 0.2 - G, w=0.035)
    m.plain_box((px0 + px1) / 2, yp, z0 + 0.195, px1 - px0, 0.04, 0.025, "timber")
    vx, vy = (px0 + px1) / 2, yf - 0.36
    m.box(vx, vy, G, 0.52, 0.4, 0.13, "stone_light", bevel=0.01)
    m.plain_box(vx, vy, G + 0.13, 0.44, 0.32, 0.003, "dark")
    m.plain_box(vx, vy, G + 0.13, 0.41, 0.29, 0.007, "purple")
    for (dx, dy) in ((-0.1, 0.03), (0.07, -0.06), (0.12, 0.08), (-0.04, -0.09)):
        m.ball(vx + dx, vy + dy, G + 0.135, 0.03, "tunic_purple", sz=0.5, seg=6, rings=4)
    m.plain_box(vx, vy - 0.225, G + 0.07, 0.04, 0.07, 0.02, "stone_light")
    dolium(m, vx, vy - 0.32, G, s=0.95, top="purple")
    m.plain_box(vx + 0.33, vy - 0.05, G, 0.12, 0.2, 0.05, "stone_light")
    basket(m, vx - 0.34, vy - 0.24, G, "purple", r=0.055)
    basket(m, vx + 0.3, vy - 0.3, G, "purple", r=0.052)
    basket(m, vx - 0.2, vy - 0.4, G, "purple", r=0.05)
    # dolium yard behind a low wall
    x0, x1, y0, y1 = 0.3, 0.92, 0.1, 0.9
    m.plain_box((x0 + x1) / 2, (y0 + y1) / 2, G, x1 - x0, y1 - y0, 0.006, "soil")
    for (ax, ay, bx, by) in ((x0, y0, 0.48, y0), (0.74, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1)):
        m.box((ax + bx) / 2, (ay + by) / 2, G, abs(bx - ax) + 0.05, abs(by - ay) + 0.05, 0.1, "stone", bevel=0.01)
    for j in range(4):
        for i in range(3):
            top = "purple" if (i, j) in ((1, 0), (2, 2)) else ("timber" if (i + j) % 2 else "timber_light")
            dolium(m, 0.42 + i * 0.175, 0.22 + j * 0.185, G + 0.006, s=0.92, top=top)
    # pergola hung with vines over a table
    gx0, gx1, gy0, gy1 = 0.18, 0.8, -0.8, -0.36
    zt = G + 0.27
    for x in (gx0, (gx0 + gx1) / 2, gx1):
        for y in (gy0, gy1):
            post(m, x, y, G, 0.27, w=0.03)
        m.plain_box(x, (gy0 + gy1) / 2, zt, 0.03, gy1 - gy0 + 0.1, 0.025, "timber")
    for i in range(6):
        y = gy0 + i * (gy1 - gy0) / 5
        m.plain_box((gx0 + gx1) / 2, y, zt + 0.025, gx1 - gx0 + 0.1, 0.02, 0.018, "timber_light")
    for i in range(20):
        x, y = rnd.uniform(gx0, gx1), rnd.uniform(gy0, gy1)
        if i < 4:
            x, y = (gx0, gx1)[i % 2], (gy0, gy1)[i // 2]
        m.ball(x, y, zt + 0.05, rnd.uniform(0.07, 0.095), "green" if i % 3 else "green_dark", sz=0.4, seg=6, rings=4)
    for i in range(12):
        x, y = rnd.uniform(gx0, gx1), rnd.uniform(gy0, gy1)
        m.ball(x, y, zt - 0.025, 0.022, "purple", sz=1.4, seg=6, rings=4)
    for (x, y) in ((gx0, gy0), (gx1, gy1), (gx1, gy0)):
        m.capsule((x + 0.03, y + 0.02, G), (x + 0.01, y, zt), 0.014, 0.01, "tunic_drab", n=5)
    tx, ty = (gx0 + gx1) / 2, (gy0 + gy1) / 2
    m.plain_box(tx, ty, G + 0.075, 0.3, 0.14, 0.012, "timber_light")
    for sd in (-1, 1):
        m.plain_box(tx + sd * 0.12, ty, G, 0.02, 0.11, 0.075, "timber")
        m.plain_box(tx, ty + sd * 0.14, G + 0.04, 0.26, 0.045, 0.012, "timber_light")
        for dx in (-0.11, 0.11):
            m.plain_box(tx + dx, ty + sd * 0.14, G, 0.012, 0.036, 0.04, "timber_light")
    pot(m, tx - 0.06, ty, G + 0.087, s=0.9, mat="terracotta_dark")
    pot(m, tx + 0.07, ty + 0.02, G + 0.087, s=0.7, mat="bronze")
    # amphorae stacked ready for the carter
    for row in range(3):
        for i in range(5 - row % 2):
            amphora(m, -0.86 + i * 0.095 + (row % 2) * 0.047, -0.68 - row * 0.09, G, s=1.1)
    m.plain_box(-0.67, -0.6, G + 0.085, 0.5, 0.02, 0.016, "timber")
    for x in (-0.9, -0.44):
        post(m, x, -0.6, G, 0.09, w=0.022)
    return m


BUILDERS = [orchard, pigfarm, fishery, olivegrove, vineyard, claypit, lumberyard, mine, pottery, oilpress, winery]

if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for builder in BUILDERS:
        if wanted and builder.__name__ not in wanted:
            continue
        model = builder()
        path = model.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
