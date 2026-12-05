"""Viriato models, batch 3: workshops, stores, water, games, civic and military buildings.

Run: blender -b -P art/batch3_civic.py
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import Model  # noqa: E402
import build_all as B  # noqa: E402
from build_all import (acroterion, amphora, arched_window, bronze_door, col, cypress, disc, door, gcol,  # noqa: E402
                       potted, sack, sheet, slab, tiled_slope, walls, window, woodpile)

arc = B.arch          # the round-headed slab helper (this file has its own `arch` builder)
fig = B.statue        # a standing figure on a plinth
OUT = B.OUT
Z = 0.014
PI = math.pi
HEX = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]


# ---------------------------------------------------------------- helpers

def arch_wall(m, x, y, z, w, h, top, depth, mat, rot=0.0, side=0.0, n=6):
    """A wall panel `top` high pierced by a real round-headed opening w wide and h to the crown.
    `side` is the width of solid pier either side. Width runs along the direction `rot`."""
    c, s = math.cos(rot), math.sin(rot)
    r, d = w / 2, depth / 2
    pt = lambda u, v, zz: (x + u * c - v * s, y + u * s + v * c, z + zz)
    for i in range(n):
        a0, a1 = PI * i / n, PI * (i + 1) / n
        q = [(r * math.cos(a0), h - r + r * math.sin(a0)), (r * math.cos(a1), h - r + r * math.sin(a1)),
             (r * math.cos(a1), top), (r * math.cos(a0), top)]
        m._add([pt(u, -d, zz) for u, zz in q] + [pt(u, d, zz) for u, zz in q], HEX, mat)
    if side > 0:
        for sg in (-1, 1):
            k = sg * (r + side / 2)
            m.plain_box(x + k * c, y + k * s, z, side, depth, top, mat, rot=rot)


def sweep(m, path, section, mat, closed=False):
    """Sweep a closed (offset along the outward normal, z) section along a path of (x, y, nx, ny).
    The last section point should be the outer foot: open ends are capped as a fan from it."""
    k, n = len(section), len(path)
    verts = []
    for x, y, nx, ny in path:
        verts += [(x + nx * o, y + ny * o, zz) for o, zz in section]
    faces = []
    for i in range(n if closed else n - 1):
        a, b = i * k, ((i + 1) % n) * k
        for j in range(k):
            j2 = (j + 1) % k
            faces.append((a + j, b + j, b + j2, a + j2))
    if not closed:
        for base in (0, (n - 1) * k):
            for j in range(k - 2):
                faces.append((base + k - 1, base + j, base + j + 1))
    m._add(verts, faces, mat)


def stadium_path(x0, x1, hw, n=20, sub=5):
    """Open path: along y=+hw from x0 to x1, round a half circle, back along y=-hw."""
    p = [(x0 + (x1 - x0) * i / sub, hw, 0.0, 1.0) for i in range(sub)]
    for i in range(n + 1):
        a = PI / 2 - PI * i / n
        p.append((x1 + hw * math.cos(a), hw * math.sin(a), math.cos(a), math.sin(a)))
    p += [(x1 + (x0 - x1) * i / sub, -hw, 0.0, -1.0) for i in range(1, sub + 1)]
    return p


def rrect_path(hw, hh, r, n=5):
    """Closed rounded rectangle, anticlockwise, with outward normals."""
    p = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n + 1):
            a = q * PI / 2 + PI / 2 * i / n
            p.append((sx * (hw - r) + r * math.cos(a), sy * (hh - r) + r * math.sin(a), math.cos(a), math.sin(a)))
    return p


def along(path, spacing, closed=False):
    """Evenly spaced stations along a path."""
    pts = path + ([path[0]] if closed else [])
    out, carry = [], spacing / 2
    for a, b in zip(pts, pts[1:]):
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        t = carry
        while t < length:
            f = t / length
            nx, ny = a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f
            k = math.hypot(nx, ny)
            out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, nx / k, ny / k))
            t += spacing
        carry = t - length
    return out


def vdisc(m, x, y, zc, r, rot, t, mat, n=10):
    """An upright wheel centred at (x, y, zc) that would roll along heading `rot`; t thick."""
    c, s = math.cos(rot), math.sin(rot)
    verts = []
    for d in (-t / 2, t / 2):
        for i in range(n):
            a = i * 2 * PI / n
            u = math.cos(a) * r
            verts.append((x + u * c - d * s, y + u * s + d * c, zc + math.sin(a) * r))
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    m._add(verts, faces, mat)


def crenels(m, x0, y0, x1, y1, z, mat="stone", w=0.06, h=0.055, t=0.035, n=None):
    """Merlons along a straight parapet from (x0, y0) to (x1, y1)."""
    length = math.hypot(x1 - x0, y1 - y0)
    n = n or max(2, int(round(length / (w * 2))))
    rot = math.atan2(y1 - y0, x1 - x0)
    for i in range(n):
        f = (i + 0.5) / n
        m.plain_box(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z, w, t, h, mat, rot=rot)


def buttress(m, x, y, z, h, ox, oy, w=0.1, d=0.09, mat="stone_light"):
    """A two-stage buttress against a wall face at (x, y), standing out along (ox, oy)."""
    for dd, z0, hh in ((d, 0.0, h * 0.62), (d * 0.55, h * 0.62, h * 0.38)):
        sx, sy = (dd, w) if ox else (w, dd)
        m.plain_box(x + ox * dd / 2, y + oy * dd / 2, z + z0, sx, sy, hh, mat)


def slit(m, x, y, z, ox, oy, w=0.028, h=0.1):
    """A narrow dark opening on a wall face at (x, y) that looks out along (ox, oy)."""
    sx, sy = (0.012, w) if ox else (w, 0.012)
    m.plain_box(x, y, z, sx, sy, h, "dark")
    sx, sy = (0.02, w + 0.03) if ox else (w + 0.03, 0.02)
    m.plain_box(x, y, z - 0.012, sx, sy, 0.012, "stone_light")


def basin(m, cx, cy, z, sx, sy, h, t, body="stone", rim="stone_light", drop=0.04):
    """A masonry tank: solid body, a raised rim t thick, water lying `drop` below the rim top."""
    m.plain_box(cx, cy, z, sx, sy, h - drop, body)
    for s in (-1, 1):
        m.plain_box(cx, cy + s * (sy / 2 - t / 2), z + h - drop, sx, t, drop, rim)
        m.plain_box(cx + s * (sx / 2 - t / 2), cy, z + h - drop, t, sy - 2 * t, drop, rim)
    m.plain_box(cx, cy, z + h - drop, sx - 2 * t, sy - 2 * t, drop * 0.35, "water")


def crate(m, x, y, z=Z, s=0.12, rot=0.0, mat="timber_light"):
    m.plain_box(x, y, z, s, s, s * 0.8, mat, rot=rot)
    for k in (0.12, 0.62):
        m.plain_box(x, y, z + s * k, s + 0.008, s + 0.008, s * 0.1, "timber", rot=rot)


def bale(m, x, y, z=Z, rot=0.0, mat="linen", s=1.0):
    m.box(x, y, z, 0.13 * s, 0.085 * s, 0.07 * s, mat, rot=rot, bevel=0.012)
    c, sn = math.cos(rot), math.sin(rot)
    for k in (-0.035, 0.035):
        m.plain_box(x + k * s * c, y + k * s * sn, z, 0.012 * s, 0.09 * s, 0.073 * s, "tunic_brown", rot=rot)


def stool(m, x, y, z=Z, s=0.06, h=0.05, mat="timber_light"):
    m.plain_box(x, y, z + h - 0.01, s, s, 0.01, mat)
    for a in (-1, 1):
        for b in (-1, 1):
            m.plain_box(x + a * (s / 2 - 0.006), y + b * (s / 2 - 0.006), z, 0.009, 0.009, h - 0.01, "timber")


def table(m, x, y, z, sx, sy, h, mat="timber_light", legs="timber"):
    m.plain_box(x, y, z + h - 0.014, sx, sy, 0.014, mat)
    for a in (-1, 1):
        for b in (-1, 1):
            m.plain_box(x + a * (sx / 2 - 0.012), y + b * (sy / 2 - 0.012), z, 0.014, 0.014, h - 0.014, legs)


def plank_stack(m, x, y, z=Z, rot=0.0, n=5, length=0.34, w=0.13):
    c, s = math.cos(rot), math.sin(rot)
    for k in (-0.11, 0.11):
        m.plain_box(x + k * c, y + k * s, z, 0.022, w + 0.02, 0.014, "timber", rot=rot)
    for i in range(n):
        j = 0.008 * ((i * 7) % 3 - 1)
        m.plain_box(x + j * c, y + j * s, z + 0.014 + i * 0.017, length, w - 0.01 * (i % 2), 0.014,
                    "timber_light" if i % 2 else "thatch", rot=rot)


def handcart(m, x, y, z=Z, rot=0.0, load=None):
    c, s = math.cos(rot), math.sin(rot)
    w = lambda u, v, zz: (x + u * c - v * s, y + u * s + v * c, z + zz)
    m.plain_box(x, y, z + 0.055, 0.22, 0.13, 0.014, "timber_light", rot=rot)
    for v in (-0.065, 0.065):
        p = w(0, v, 0.069)
        m.plain_box(p[0], p[1], p[2], 0.22, 0.01, 0.035, "timber_light", rot=rot)
        p = w(0, v * 1.25, 0.05)
        vdisc(m, p[0], p[1], p[2], 0.05, rot, 0.014, "timber")
        m.beam(w(0.1, v, 0.07), w(0.26, v, 0.1), 0.01, 0.01, "timber")
    p = w(-0.11, 0, 0.069)
    m.plain_box(p[0], p[1], p[2], 0.01, 0.13, 0.035, "timber_light", rot=rot)
    p = w(0.1, 0, 0)
    m.plain_box(p[0], p[1], p[2], 0.01, 0.01, 0.055, "timber", rot=rot)
    if load == "sacks":
        for u in (-0.05, 0.04):
            p = w(u, 0, 0.068)
            m.ball(p[0], p[1], p[2] + 0.03, 0.045, "linen", sz=0.7, seg=6, rings=4)
    elif load == "crate":
        p = w(-0.02, 0, 0.069)
        crate(m, p[0], p[1], p[2], s=0.1, rot=rot)


def beast(m, x, y, rot=0.0, s=1.0, mat="hide_dark", z=Z, pack=False, ears=0.03, fine=True):
    """A simple pack animal or horse, head towards heading `rot`."""
    c, sn = math.cos(rot), math.sin(rot)
    w = lambda u, v, zz: (x + (u * c - v * sn) * s, y + (u * sn + v * c) * s, z + zz * s)
    m.capsule(w(-0.04, 0, 0.088), w(0.04, 0, 0.09), 0.03 * s, 0.027 * s, mat, n=8 if fine else 6)
    for u in (-0.05, 0.048):
        for v in (-0.016, 0.016):
            p = w(u, v, 0)
            m.plain_box(p[0], p[1], p[2], 0.013 * s, 0.013 * s, 0.07 * s, mat, rot=rot)
    if fine:
        m.capsule(w(0.055, 0, 0.1), w(0.082, 0, 0.135), 0.015 * s, 0.012 * s, mat, n=6)
        m.capsule(w(0.086, 0, 0.14), w(0.115, 0, 0.126), 0.013 * s, 0.009 * s, mat, n=6)
    else:
        m.beam(w(0.05, 0, 0.085), w(0.09, 0, 0.135), 0.03 * s, 0.03 * s, mat)
        m.beam(w(0.08, 0, 0.13), w(0.125, 0, 0.112), 0.024 * s, 0.024 * s, mat)
    for v in (-0.009, 0.009):
        p = w(0.08, v, 0.148)
        m.plain_box(p[0], p[1], p[2], 0.007 * s, 0.007 * s, ears * s, mat)
    m.beam(w(-0.07, 0, 0.095), w(-0.084, 0, 0.04), 0.008 * s, 0.008 * s, mat)
    if pack:
        for v in (-0.036, 0.036):
            p = w(0, v, 0.085)
            m.ball(p[0], p[1], p[2], 0.03 * s, "linen", sz=0.9, seg=6, rings=4)
        p = w(0, 0, 0.114)
        m.plain_box(p[0], p[1], p[2], 0.05 * s, 0.074 * s, 0.012 * s, "tunic_red", rot=rot)


def person(m, x, y, z, s=1.0, mat="tunic_red", head="skin"):
    m.lathe(x, y, [(z, 0.02 * s), (z + 0.05 * s, 0.016 * s), (z + 0.09 * s, 0.022 * s), (z + 0.11 * s, 0.01 * s)], mat, n=6, sy=0.7)
    m.ball(x, y, z + 0.125 * s, 0.016 * s, head, seg=6, rings=4)


def chariot(m, x, y, rot, colour, z=Z, s=1.0, horses=("hide_dark", "tunic_white"), car="timber_light", driver_head="skin"):
    c, sn = math.cos(rot), math.sin(rot)
    w = lambda u, v, zz: (x + (u * c - v * sn) * s, y + (u * sn + v * c) * s, z + zz * s)
    p = w(-0.07, 0, 0.03)
    m.plain_box(p[0], p[1], p[2], 0.06 * s, 0.07 * s, 0.012 * s, car, rot=rot)
    p = w(-0.045, 0, 0.04)
    m.plain_box(p[0], p[1], p[2], 0.012 * s, 0.07 * s, 0.05 * s, colour, rot=rot)
    for v in (-0.035, 0.035):
        p = w(-0.07, v, 0.04)
        m.plain_box(p[0], p[1], p[2], 0.06 * s, 0.008 * s, 0.035 * s, colour, rot=rot)
        p = w(-0.075, v * 1.3, 0.032)
        vdisc(m, p[0], p[1], p[2], 0.032 * s, rot, 0.01 * s, "timber" if car != "bronze" else "bronze", n=8)
    m.beam(w(-0.04, 0, 0.04), w(0.1, 0, 0.075), 0.007 * s, 0.007 * s, "timber" if car != "bronze" else "bronze")
    n = len(horses)
    for i, hm in enumerate(horses):
        v = (i - (n - 1) / 2) * 0.05
        p = w(0.09, v, 0)
        beast(m, p[0], p[1], rot, s=0.85 * s, mat=hm, z=p[2], ears=0.014, fine=False)
    p = w(-0.075, 0, 0.042)
    person(m, p[0], p[1], p[2], s=0.75 * s, mat=colour, head=driver_head)


def flame(m, x, y, z, s=1.0):
    m.ball(x, y, z + 0.006 * s, 0.03 * s, "red", sz=0.4, seg=6, rings=4)
    m.lathe(x, y, [(z + 0.004 * s, 0.022 * s), (z + 0.035 * s, 0.016 * s), (z + 0.085 * s, 0.002)], "tunic_yellow", n=6)


def brazier(m, x, y, z=Z, s=1.0):
    m.lathe(x, y, [(z, 0.03 * s), (z + 0.015 * s, 0.01 * s), (z + 0.1 * s, 0.009 * s), (z + 0.125 * s, 0.04 * s), (z + 0.135 * s, 0.04 * s)], "bronze", n=8)
    flame(m, x, y, z + 0.135 * s, s)


def spear(m, x, y, z, h=0.22, lean=(0.0, 0.0)):
    top = (x + lean[0], y + lean[1], z + h)
    m.beam((x, y, z), top, 0.007, 0.007, "timber_light")
    m.lathe(top[0], top[1], [(top[2], 0.007), (top[2] + 0.012, 0.009), (top[2] + 0.04, 0.001)], "hair_grey", n=4)


# ---------------------------------------------------------------- workshops

def carpenter():
    """A carpenter's shop: a timber-framed, tiled shed with a closed store and a wide open bay
    holding the bench, and the yard in front full of planks, logs on the trestles and finished
    furniture waiting for buyers."""
    m = Model("carpenter")
    slab(m, 1.92, 1.92, Z, "soil_light")
    P = m.plain_box
    m.box(0, 0.46, Z, 1.74, 0.82, 0.03, "stone", bevel=0.006)
    zf, wh = Z + 0.03, 0.44
    # back wall, store room on the left, end wall on the right
    walls(m, 0, 0.8, zf, 1.66, 0.08, wh, dado="ochre", cornice=False)
    walls(m, -0.55, 0.43, zf, 0.54, 0.66, wh, dado="ochre", cornice=False)
    walls(m, 0.8, 0.45, zf, 0.06, 0.7, wh, dado="ochre", cornice=False)
    # timber frame
    for x in (-0.82, -0.28, 0.26, 0.8):
        m.box(x, 0.1, zf, 0.065, 0.065, wh, "timber", bevel=0.006)
        P(x, 0.845, zf, 0.05, 0.012, wh, "timber")
    for x in (0.26, 0.8):
        s = -1 if x > 0.5 else 1
        m.beam((x + s * 0.02, 0.1, zf + wh - 0.14), (x + s * 0.16, 0.1, zf + wh), 0.03, 0.03, "timber")
    m.beam((-0.26, 0.1, zf + wh - 0.14), (-0.12, 0.1, zf + wh), 0.03, 0.03, "timber")
    P(-0.55, 0.096, zf + 0.26, 0.5, 0.012, 0.03, "timber")
    m.beam((-0.8, 0.094, zf + 0.29), (-0.68, 0.094, zf + wh - 0.02), 0.012, 0.03, "timber")
    for y in (0.1, 0.8):
        m.box(0, y, zf + wh, 1.72, 0.075, 0.05, "timber", bevel=0.006)
    for x in (-0.82, 0.8):
        P(x, 0.45, zf + wh, 0.07, 0.7, 0.05, "timber")
    for x in (-0.28, 0.26):
        P(x, 0.45, zf + wh + 0.01, 0.045, 0.7, 0.04, "timber")
    m.gable(0, 0.46, zf + wh + 0.05, 1.86, 0.94, 0.26, "terracotta", axis="x", fill="timber_light")
    door(m, -0.6, 0.096, zf, w=0.12, h=0.22)
    window(m, -0.4, 0.096, zf + 0.3, w=0.05, h=0.07, shutters=False)
    # inside the bay: bench with a plank in the vice, tool board, a wheel in the making, shavings
    table(m, 0.0, 0.32, zf, 0.4, 0.14, 0.1, mat="timber_light")
    P(0.02, 0.31, zf + 0.1, 0.46, 0.05, 0.012, "thatch", rot=0.12)
    P(-0.14, 0.35, zf + 0.1, 0.05, 0.025, 0.02, "timber")
    P(0.3, 0.754, zf + 0.2, 0.36, 0.012, 0.16, "timber")
    for i, x in enumerate((0.16, 0.24, 0.32, 0.4)):
        P(x, 0.745, zf + 0.23 + 0.02 * (i % 2), 0.014, 0.008, 0.09, "hair_grey" if i % 2 else "timber_light")
    vdisc(m, 0.64, 0.7, zf + 0.085, 0.085, 0.25, 0.018, "timber_light", n=12)
    vdisc(m, 0.64, 0.7, zf + 0.085, 0.022, 0.25, 0.03, "timber", n=8)
    plank_stack(m, 0.52, 0.42, zf, rot=PI / 2, n=4, length=0.4)
    for (x, y) in ((-0.08, 0.2), (0.1, 0.22), (0.2, 0.3), (-0.2, 0.3)):
        m.ball(x, y, zf + 0.004, 0.035, "wheat", sz=0.3, seg=6, rings=4)
    # yard: trestles with a log being sawn, plank stacks, logs
    for x in (-0.66, -0.4):
        for s in (-1, 1):
            m.beam((x, -0.3 + s * 0.07, Z), (x, -0.3 - s * 0.03, Z + 0.11), 0.014, 0.014, "timber")
    m.capsule((-0.78, -0.3, Z + 0.115), (-0.28, -0.3, Z + 0.115), 0.032, 0.028, "timber_light", n=8)
    P(-0.5, -0.3, Z + 0.1, 0.006, 0.02, 0.1, "hair_grey")
    P(-0.5, -0.3, Z + 0.2, 0.05, 0.02, 0.012, "timber")
    for (x, y, r) in ((-0.5, -0.38, 0.06), (-0.6, -0.22, 0.045), (-0.42, -0.22, 0.04)):
        m.ball(x, y, Z + 0.004, r, "wheat", sz=0.3, seg=6, rings=4)
    plank_stack(m, -0.62, -0.72, Z, rot=0.0, n=6, length=0.44, w=0.15)
    plank_stack(m, -0.58, -0.02, Z, rot=0.05, n=3, length=0.36)
    for i in range(4):
        P(-0.88, -0.72 + i * 0.05, Z, 0.02, 0.014, 0.3 - 0.01 * i, "timber_light")
    woodpile(m, 0.78, -0.12, Z, rot=0.0, n=5)
    woodpile(m, 0.78, -0.3, Z, rot=0.1, n=4)
    # finished pieces set out: table and stools, a bed frame, a chest, a bench
    table(m, 0.12, -0.34, Z, 0.24, 0.14, 0.085)
    for (x, y) in ((-0.06, -0.34), (0.3, -0.34), (0.12, -0.5)):
        stool(m, x, y, Z)
    bx, by = 0.5, -0.7
    for a in (-1, 1):
        P(bx + a * 0.17, by, Z, 0.02, 0.2, 0.1 + (0.07 if a < 0 else 0), "timber")
        P(bx, by + a * 0.09, Z + 0.055, 0.34, 0.016, 0.03, "timber_light")
    P(bx - 0.17, by, Z + 0.1, 0.014, 0.18, 0.06, "timber_light")
    for i in range(5):
        P(bx - 0.12 + i * 0.06, by, Z + 0.062, 0.016, 0.17, 0.006, "linen")
    P(0.02, -0.76, Z, 0.16, 0.1, 0.08, "timber")
    P(0.02, -0.76, Z + 0.08, 0.17, 0.11, 0.016, "timber_light")
    B.bench(m, -0.12, -0.02, Z, 0.2)
    stool(m, 0.34, -0.02, Z, s=0.07, h=0.06)
    return m


def smithy():
    """A smithy: a low stone shop with one wide bay open to the street, the forge glowing inside
    under its hood with the chimney coming up through the roof, the anvil out in the light, and
    the yard set with a quenching trough, grindstone, racks of blades and a charcoal store."""
    m = Model("smithy")
    slab(m, 1.92, 1.92, Z, "soil_light")
    P = m.plain_box
    P(-0.2, 0.3, Z, 1.5, 1.2, 0.012, "stone_dark")
    zf, wh = Z + 0.012, 0.48
    # walls: back, sides, and a front broken by the wide bay
    m.box(-0.2, 0.83, zf, 1.32, 0.08, wh, "stone", bevel=0.008)
    for x in (-0.83, 0.43):
        m.box(x, 0.54, zf, 0.08, 0.62, wh, "stone", bevel=0.008)
    m.box(-0.66, 0.25, zf, 0.42, 0.08, wh, "stone", bevel=0.008)
    m.box(0.4, 0.25, zf, 0.14, 0.08, wh, "stone", bevel=0.008)
    P(-0.06, 0.25, zf + 0.37, 0.8, 0.075, wh - 0.37, "stone")
    P(-0.06, 0.212, zf + 0.34, 0.86, 0.03, 0.05, "timber")
    for x in (-0.46, 0.335):
        P(x, 0.21, zf, 0.05, 0.03, 0.34, "stone_light")
    P(-0.2, 0.54, zf, 1.36, 0.7, 0.07, "stone_dark")
    P(-0.2, 0.79, zf + 0.07, 1.2, 0.012, 0.36, "char")      # sooty back wall inside
    slit(m, -0.66, 0.208, zf + 0.26, 0, -1, w=0.05, h=0.08)
    slit(m, -0.872, 0.54, zf + 0.26, -1, 0, w=0.05, h=0.08)
    slit(m, 0.472, 0.6, zf + 0.26, 1, 0, w=0.05, h=0.08)
    m.gable(-0.2, 0.53, zf + wh, 1.48, 0.78, 0.24, "terracotta_dark", axis="x", fill="stone")
    # forge: hearth block with glowing coals, hood, chimney through the roof
    fx, fy = 0.16, 0.42
    m.box(fx, fy, zf, 0.3, 0.26, 0.15, "stone_light", bevel=0.008)
    P(fx, fy, zf + 0.15, 0.22, 0.18, 0.012, "char")
    P(fx, fy, zf + 0.158, 0.16, 0.12, 0.012, "red")
    for (dx, dy) in ((-0.04, 0.0), (0.03, 0.03), (0.02, -0.04)):
        flame(m, fx + dx, fy + dy - 0.03, zf + 0.165, s=1.3)
    for s in (-1, 1):
        P(fx + s * 0.13, fy + 0.11, zf + 0.15, 0.04, 0.04, 0.2, "stone")
    m.frustum(fx, fy, zf + 0.33, 0.215, 0.09, 0.16, "stone", n=4, rot=PI / 4)
    m.box(fx, fy, zf + 0.46, 0.13, 0.13, 0.5, "stone", bevel=0.008)
    P(fx, fy, zf + 0.95, 0.17, 0.17, 0.025, "stone_dark")
    P(fx, fy, zf + 0.975, 0.09, 0.09, 0.004, "char")
    # bellows beside the hearth
    m.beam((fx - 0.34, fy, zf + 0.12), (fx - 0.15, fy, zf + 0.15), 0.1, 0.05, "leather")
    P(fx - 0.26, fy, zf + 0.172, 0.17, 0.1, 0.012, "timber_light", rot=0.0)
    P(fx - 0.3, fy, zf, 0.03, 0.08, 0.13, "timber")
    m.beam((fx - 0.35, fy, zf + 0.19), (fx - 0.46, fy, zf + 0.26), 0.012, 0.012, "timber")
    # bench with work in hand along the back
    table(m, -0.52, 0.68, zf + 0.07, 0.4, 0.12, 0.1, mat="timber")
    for i, mat in enumerate(("hair_grey", "bronze", "hair_grey")):
        P(-0.64 + i * 0.12, 0.68, zf + 0.17, 0.08, 0.02, 0.008, mat, rot=0.3 * i)
    # anvil on its stump, hammer, tongs
    ax, ay = -0.08, 0.04
    m.frustum(ax, ay, Z, 0.06, 0.055, 0.08, "timber", n=8)
    P(ax, ay, Z + 0.08, 0.05, 0.035, 0.022, "char")
    P(ax, ay, Z + 0.102, 0.1, 0.045, 0.028, "char")
    m.beam((ax + 0.05, ay, Z + 0.106), (ax + 0.1, ay, Z + 0.118), 0.03, 0.012, "char")
    m.beam((ax - 0.03, ay - 0.005, Z + 0.132), (ax + 0.04, ay + 0.02, Z + 0.132), 0.008, 0.008, "timber_light")
    P(ax - 0.03, ay - 0.005, Z + 0.13, 0.02, 0.03, 0.018, "hair_grey", rot=0.35)
    # quenching trough, grindstone
    basin(m, 0.34, -0.06, Z, 0.3, 0.13, 0.09, 0.025, drop=0.03)
    gx, gy = -0.42, -0.42
    for s in (-1, 1):
        for e in (-1, 1):
            m.beam((gx + e * 0.07, gy + s * 0.035, Z), (gx + e * 0.02, gy + s * 0.035, Z + 0.09), 0.012, 0.012, "timber")
    vdisc(m, gx, gy, Z + 0.09, 0.062, 0.0, 0.03, "stone_light", n=12)
    m.beam((gx, gy - 0.05, Z + 0.09), (gx, gy + 0.07, Z + 0.09), 0.008, 0.008, "hair_grey")
    # rack of spearheads and blades against the front wall, tool rack in the yard
    P(-0.66, 0.19, Z + 0.2, 0.36, 0.012, 0.02, "timber")
    P(-0.66, 0.19, Z + 0.06, 0.36, 0.012, 0.02, "timber")
    for i in range(6):
        x = -0.81 + i * 0.06
        if i < 3:
            spear(m, x, 0.18, Z, h=0.26)
        else:
            P(x, 0.18, Z + 0.07, 0.016, 0.008, 0.13, "hair_grey")
            P(x, 0.18, Z + 0.2, 0.04, 0.012, 0.01, "bronze")
            P(x, 0.18, Z + 0.21, 0.012, 0.01, 0.04, "timber")
    rx, ry = -0.74, -0.2
    for s in (-1, 1):
        P(rx, ry + s * 0.16, Z, 0.022, 0.022, 0.24, "timber")
    P(rx, ry, Z + 0.21, 0.016, 0.34, 0.02, "timber")
    for i in range(5):
        y = ry - 0.12 + i * 0.06
        P(rx - 0.012, y, Z + 0.1, 0.006, 0.012, 0.11, "timber_light")
        P(rx - 0.012, y, Z + 0.07, 0.008, 0.035 if i % 2 else 0.02, 0.035, "hair_grey")
    # finished shields and a helmet on a low bench
    B.bench(m, -0.3, -0.72, Z, 0.3)
    for x in (-0.38, -0.22):
        m.ball(x, -0.72, Z + 0.06, 0.026, "bronze", sz=0.9, seg=8, rings=5)
    vdisc(m, 0.0, -0.74, Z + 0.07, 0.07, 0.2, 0.012, "red", n=12)
    vdisc(m, 0.0, -0.75, Z + 0.07, 0.018, 0.2, 0.02, "bronze", n=8)
    # charcoal store, iron bars, sacks, firewood, water butt
    for (x, y, sx, sy) in ((0.72, 0.52, 0.34, 0.02), (0.72, 0.16, 0.34, 0.02), (0.88, 0.34, 0.02, 0.36)):
        P(x, y, Z, sx, sy, 0.12, "timber")
    m.lathe(0.7, 0.34, [(Z, 0.17), (Z + 0.06, 0.14), (Z + 0.13, 0.06), (Z + 0.15, 0.01)], "char", n=10)
    m.ball(0.62, 0.1, Z + 0.02, 0.05, "char", sz=0.6, seg=6, rings=4)
    for i in range(4):
        P(0.66 + (i % 2) * 0.01, -0.3, Z + i * 0.016, 0.3, 0.05, 0.014, "hair_grey", rot=0.1 * (i % 2))
    P(0.66, -0.38, Z, 0.26, 0.05, 0.014, "hair_grey", rot=-0.05)
    sack(m, 0.8, -0.05, Z)
    sack(m, 0.72, 0.0, Z)
    woodpile(m, 0.74, 0.72, Z, rot=PI / 2, n=4)
    m.frustum(0.62, -0.62, Z, 0.045, 0.055, 0.1, "timber_light", n=8)
    m.lathe(0.62, -0.62, [(Z + 0.09, 0.048), (Z + 0.094, 0.048)], "water", n=8)
    return m


# ---------------------------------------------------------------- stores and trade

def warehouse():
    """A warehouse (horreum): thick-walled, buttressed stone ranges on three sides of a loading
    yard, lit only by ventilation slits, with raised floors, big double doors onto a stone dock,
    and the yard busy with crates, jars, sacks and a hand cart."""
    m = Model("warehouse")
    slab(m, 2.9, 2.9, Z, "paving")
    P = m.plain_box
    # back range
    bh = 0.62
    P(0, 0.95, Z, 2.7, 0.8, bh, "stone")
    P(0, 0.95, Z, 2.74, 0.84, 0.08, "stone_dark")
    P(0, 0.95, Z + bh - 0.03, 2.74, 0.84, 0.03, "stone_light")
    m.gable(0, 0.94, Z + bh, 2.86, 0.92, 0.3, "terracotta", axis="x", fill="stone")
    # wings
    wh = 0.5
    for s in (-1, 1):
        P(s * 1.0, -0.34, Z, 0.7, 1.82, wh, "stone")
        P(s * 1.0, -0.34, Z, 0.74, 1.86, 0.08, "stone_dark")
        P(s * 1.0, -0.34, Z + wh - 0.03, 0.74, 1.86, 0.03, "stone_light")
        m.gable(s * 1.0, -0.32, Z + wh, 0.84, 1.94, 0.25, "terracotta", axis="y", fill="stone")
        # outer side: buttresses, slits, floor vents
        for i in range(7):
            y = -1.2 + i * 0.42
            h = wh - 0.04 if y < 0.5 else bh - 0.04
            buttress(m, s * 1.35, y, Z, h, s, 0)
            if i < 6:
                ym = y + 0.21
                zs = (wh if ym < 0.55 else bh) - 0.2
                slit(m, s * 1.354, ym, Z + zs, s, 0)
                P(s * 1.372, ym, Z + 0.1, 0.012, 0.07, 0.03, "dark")
        # yard side of the wings: door, slits
        door(m, s * 0.646, -0.3, Z, w=0.2, h=0.28, facing="side")
        for y in (-0.9, -0.6, 0.0, 0.3):
            slit(m, s * 0.646, y, Z + wh - 0.2, -s, 0)
        # street end
        for x in (0.7, 1.3):
            buttress(m, s * x, -1.25, Z, wh - 0.04, 0, -1)
        slit(m, s * 1.0, -1.254, Z + wh - 0.2, 0, -1)
        slit(m, s * 1.0, -1.254, Z + wh + 0.02, 0, -1, w=0.05, h=0.06)
        P(s * 1.0, -1.272, Z + 0.1, 0.07, 0.012, 0.03, "dark")
    for i in range(7):
        x = -1.26 + i * 0.42
        buttress(m, x, 1.35, Z, bh - 0.04, 0, 1)
        if i < 6:
            slit(m, x + 0.21, 1.354, Z + bh - 0.2, 0, 1)
            P(x + 0.21, 1.372, Z + 0.1, 0.07, 0.012, 0.03, "dark")
    # back range front: dock, big doors, slits, lifting beam
    m.box(0, 0.42, Z, 1.26, 0.26, 0.09, "stone_light", bevel=0.008)
    for i in range(2):
        P(0, 0.27 - i * 0.05, Z, 0.5, 0.05, 0.06 - i * 0.03, "stone_light")
    for s in (-1, 1):
        P(s * 0.46, 0.25, Z, 0.26, 0.2, 0.045, "stone", rot=0)
    door(m, 0, 0.546, Z + 0.09, w=0.38, h=0.38)
    for k in (0.1, 0.24):
        P(0, 0.538, Z + 0.09 + k, 0.38, 0.006, 0.014, "hair_grey")
    for x in (-0.48, -0.32, 0.32, 0.48):
        slit(m, x, 0.546, Z + bh - 0.2, 0, -1)
    m.beam((0.0, 0.55, Z + bh - 0.06), (0.0, 0.3, Z + bh - 0.03), 0.035, 0.035, "timber")
    m.beam((0.0, 0.32, Z + bh - 0.03), (0.0, 0.32, Z + 0.3), 0.006, 0.006, "linen")
    m.ball(0.0, 0.32, Z + 0.27, 0.05, "linen", sz=0.8, seg=6, rings=4)
    # yard wall and gate
    for s in (-1, 1):
        P(s * 0.5, -1.25, Z, 0.3, 0.06, 0.26, "stone")
        P(s * 0.5, -1.25, Z + 0.26, 0.32, 0.08, 0.02, "stone_light")
        m.box(s * 0.32, -1.25, Z, 0.1, 0.1, 0.36, "stone_light", bevel=0.008)
        P(s * 0.32, -1.25, Z + 0.36, 0.13, 0.13, 0.02, "stone")
        a = s * 1.15
        P(s * 0.32 - s * math.cos(1.15) * 0.14, -1.25 + math.sin(1.15) * 0.14, Z + 0.01, 0.28, 0.018, 0.27, "timber", rot=-a)
    # yard goods
    for (x, y, sz, r) in ((-0.5, -0.1, 0.15, 0.1), (-0.5, -0.27, 0.13, -0.2), (-0.36, -0.14, 0.12, 0.4), (-0.47, 0.06, 0.11, 0.0)):
        crate(m, x, y, Z, s=sz, rot=r)
    crate(m, -0.5, -0.12, Z + 0.12, s=0.11, rot=0.5)
    for i in range(5):
        amphora(m, 0.56, -0.9 + i * 0.1, Z, s=1.15)
    for i in range(4):
        amphora(m, 0.46, -0.85 + i * 0.1, Z, s=1.15)
    for (x, y) in ((-0.52, -0.75), (-0.42, -0.8), (-0.5, -0.88), (-0.4, -0.68), (-0.55, -0.64)):
        sack(m, x, y, Z)
    sack(m, -0.47, -0.78, Z + 0.06)
    for (x, y) in ((0.36, 0.42), (0.47, 0.44), (0.42, 0.36)):
        sack(m, x, y, Z + 0.09)
    crate(m, -0.42, 0.42, Z + 0.09, s=0.14, rot=0.1)
    amphora(m, -0.24, 0.4, Z + 0.09, s=1.1)
    handcart(m, 0.02, -0.5, Z, rot=-1.9, load="sacks")
    handcart(m, 0.36, 0.0, Z, rot=0.3, load="crate")
    return m


def tradepost():
    """A trading post: a walled caravan yard entered by a wide roofed gate, arcaded porticoes
    along two sides for goods, a counting office in the corner, a weighing table under an
    awning, and pack animals tethered at the rail."""
    m = Model("tradepost")
    slab(m, 2.9, 2.9, Z, "soil_light")
    P = m.plain_box
    W = 1.33
    hh, lh = 0.58, 0.34
    # perimeter: high behind the porticoes, low along the street and the right side
    P(0, W, Z, 2 * W + 0.06, 0.06, hh, "plaster_warm")
    P(-W, 0, Z, 0.06, 2 * W - 0.06, hh, "plaster_warm")
    P(W, -0.275, Z, 0.06, 2.05, lh, "plaster_warm")
    P(W, -0.2675, Z + lh, 0.09, 2.035, 0.018, "terracotta")
    for s in (-1, 1):
        P(s * 0.86, -W, Z, 1.0, 0.06, lh, "plaster_warm")
        P(s * 0.86, -W, Z + lh, 1.0, 0.09, 0.018, "terracotta")
    P(0, W + 0.004, Z, 2 * W + 0.07, 0.06, 0.09, "ochre")
    P(-W - 0.004, 0, Z, 0.06, 2 * W - 0.06, 0.09, "ochre")
    P(W + 0.004, -0.275, Z, 0.06, 2.05, 0.09, "ochre")
    for s in (-1, 1):
        P(s * 0.86, -W - 0.004, Z, 1.0, 0.06, 0.09, "ochre")
    P(-W, 0, Z + hh, 0.09, 2 * W - 0.06, 0.016, "stone_light")
    P(0, W, Z + hh, 2 * W + 0.06, 0.09, 0.016, "stone_light")
    # gate: stone piers, timber lintel, a little tiled roof, leaves swung in
    for s in (-1, 1):
        m.box(s * 0.38, -W, Z, 0.14, 0.14, 0.5, "stone_light", bevel=0.008)
        a = 1.2
        P(s * (0.38 - math.cos(a) * 0.17), -W + 0.05 + math.sin(a) * 0.17, Z + 0.01, 0.34, 0.02, 0.38, "timber", rot=s * a)
        P(s * (0.38 - math.cos(a) * 0.17), -W + 0.05 + math.sin(a) * 0.17, Z + 0.3, 0.34, 0.026, 0.02, "hair_grey", rot=s * a)
    P(0, -W, Z + 0.5, 0.94, 0.11, 0.05, "timber")
    m.gable(0, -W, Z + 0.55, 1.04, 0.2, 0.08, "terracotta", axis="x", fill="timber")
    # porticoes: back and left
    ay = 0.9
    at, ac = 0.44, 0.37
    for i in range(4):
        arch_wall(m, -0.9 + 0.185 + i * 0.37, ay, Z, 0.27, ac, at, 0.07, "plaster", side=0.05)
    for i in range(5):
        arch_wall(m, -0.9, -0.92 + 0.182 + i * 0.364, Z, 0.264, ac, at, 0.07, "plaster", rot=PI / 2, side=0.05)
    P(-0.9, ay, Z, 0.1, 0.1, at, "plaster")
    P(-1.11, -0.92, Z, 0.4, 0.05, at + 0.03, "plaster_warm")
    P(0.585, 1.1, Z, 0.05, 0.4, at + 0.03, "plaster_warm")
    for i in range(5):
        P(-0.9 + i * 0.37, ay - 0.036, Z, 0.11, 0.012, 0.07, "stone_light")
    for i in range(6):
        P(-0.864, -0.92 + i * 0.364, Z, 0.012, 0.11, 0.07, "stone_light")
    zh, zl = Z + 0.6, Z + 0.45
    tiled_slope(m, (-W - 0.03, W + 0.03, zh), (0.6, W + 0.03, zh), (-0.84, 0.84, zl), (0.6, 0.84, zl))
    tiled_slope(m, (-W - 0.03, -0.95, zh), (-W - 0.03, W + 0.03, zh), (-0.84, -0.95, zl), (-0.84, 0.84, zl))
    m.beam((-0.84, 0.84, zl), (-W - 0.03, W + 0.03, zh), 0.045, 0.022, "terracotta")
    # store doors and goods under the porticoes
    for x in (-0.55, -0.18, 0.2):
        P(x, W - 0.034, Z, 0.16, 0.012, 0.26, "dark")
        P(x, W - 0.036, Z + 0.26, 0.2, 0.016, 0.02, "timber")
    for y in (-0.55, 0.0, 0.5):
        P(-W + 0.034, y, Z, 0.012, 0.16, 0.26, "dark")
        P(-W + 0.036, y, Z + 0.26, 0.016, 0.2, 0.02, "timber")
    for (x, y) in ((-0.72, 1.14), (-0.62, 1.18), (-0.66, 1.08), (0.0, 1.15), (0.08, 1.2), (-1.12, -0.3), (-1.16, -0.2), (-1.1, 0.3)):
        sack(m, x, y, Z)
    for (x, y) in ((0.36, 1.14), (0.44, 1.18), (-1.14, 0.72), (-1.1, 0.8), (-1.18, 0.82), (-1.14, -0.72)):
        amphora(m, x, y, Z, s=1.1)
    crate(m, -1.12, 0.12, Z, s=0.13)
    crate(m, -0.36, 1.14, Z, s=0.14, rot=0.2)
    # counting office in the back right corner
    ox, oy = 0.96, 1.03
    walls(m, ox, oy, Z, 0.72, 0.56, 0.52, dado="red", dado_h=0.1)
    m.hip(ox, oy, Z + 0.52, 0.84, 0.68, 0.2, "terracotta", ridge=0.2)
    door(m, ox - 0.14, oy - 0.284, Z, w=0.12, h=0.22)
    window(m, ox + 0.14, oy - 0.284, Z + 0.24, w=0.06, h=0.08)
    B.bench(m, ox + 0.14, oy - 0.33, Z, 0.2)
    # weighing table under an awning, with a balance, weights and a strongbox
    wx, wy = 0.78, -0.02
    for dx in (-0.28, 0.28):
        m.lathe(wx + dx, wy + 0.2, [(Z, 0.012), (Z + 0.38, 0.01)], "timber", n=6)
        m.lathe(wx + dx, wy - 0.2, [(Z, 0.012), (Z + 0.3, 0.01)], "timber", n=6)
    for i in range(5):
        xa, xb = wx - 0.32 + i * 0.128, wx - 0.32 + (i + 1) * 0.128
        sheet(m, (xa, wy + 0.23, Z + 0.39), (xb, wy + 0.23, Z + 0.39), (xb, wy - 0.25, Z + 0.3), (xa, wy - 0.25, Z + 0.3), "linen" if i % 2 else "blue")
    P(wx, wy - 0.25, Z + 0.26, 0.64, 0.006, 0.04, "blue")
    table(m, wx, wy, Z, 0.36, 0.16, 0.1)
    P(wx - 0.06, wy, Z + 0.1, 0.03, 0.03, 0.008, "bronze")
    P(wx - 0.06, wy, Z + 0.108, 0.01, 0.01, 0.11, "bronze")
    P(wx - 0.06, wy, Z + 0.21, 0.17, 0.008, 0.008, "bronze")
    for s in (-1, 1):
        P(wx - 0.06 + s * 0.08, wy, Z + 0.15, 0.004, 0.004, 0.06, "dark")
        m.lathe(wx - 0.06 + s * 0.08, wy, [(Z + 0.14, 0.012), (Z + 0.15, 0.03), (Z + 0.153, 0.03)], "bronze", n=8)
    m.ball(wx + 0.02, wy, Z + 0.168, 0.016, "ochre", seg=6, rings=4)
    for i in range(3):
        P(wx + 0.09 + i * 0.03, wy + 0.03, Z + 0.1, 0.02, 0.02, 0.014 + i * 0.008, "hair_grey")
    P(wx + 0.26, wy + 0.1, Z, 0.14, 0.09, 0.08, "timber")
    P(wx + 0.26, wy + 0.1, Z + 0.08, 0.15, 0.1, 0.014, "bronze")
    stool(m, wx, wy + 0.14, Z)
    # tethering rail, trough, mules
    for x in (0.5, 0.82, 1.14):
        P(x, -1.0, Z, 0.025, 0.025, 0.12, "timber")
    P(0.82, -1.0, Z + 0.095, 0.7, 0.02, 0.02, "timber_light")
    basin(m, 0.82, -1.13, Z, 0.5, 0.11, 0.07, 0.022, drop=0.03)
    beast(m, 0.66, -0.84, rot=-PI / 2 + 0.1, s=1.25, mat="hide_dark")
    beast(m, 0.98, -0.85, rot=-PI / 2 - 0.12, s=1.2, mat="hair_grey")
    beast(m, -0.02, -0.62, rot=PI / 2 + 0.25, s=1.25, mat="hide", pack=True)
    m.ball(0.42, -0.72, Z + 0.03, 0.06, "thatch", sz=0.6, seg=6, rings=4)
    # bales, jars and crates in the yard
    for (x, y, r) in ((-0.5, -0.2, 0.0), (-0.5, -0.3, 0.05), (-0.36, -0.24, 1.5), (-0.5, -0.42, -0.1)):
        bale(m, x, y, Z, rot=r, s=1.2)
    bale(m, -0.5, -0.25, Z + 0.084, rot=0.1, s=1.2)
    bale(m, -0.48, -0.36, Z + 0.084, rot=-0.2, s=1.2)
    for (x, y) in ((-0.38, 0.4), (-0.28, 0.42), (-0.33, 0.5), (-0.24, 0.5), (-0.42, 0.5)):
        amphora(m, x, y, Z, s=1.2)
    crate(m, 0.1, 0.5, Z, s=0.15, rot=0.2)
    crate(m, 0.26, 0.46, Z, s=0.12, rot=-0.3)
    handcart(m, -0.5, -0.8, Z, rot=2.6, load="crate")
    for (x, y) in ((1.12, -0.5), (1.18, -0.42), (1.1, -0.4)):
        sack(m, x, y, Z)
    return m


# ---------------------------------------------------------------- water

def reservoir():
    """A reservoir (castellum): a great open tank of stone banded with brick, its sides ribbed
    with buttresses framing arched niches, a channel stub on an arch meeting each side, a valve
    house on the rim, stairs up, and a low settling basin fed through a sluice."""
    m = Model("reservoir")
    slab(m, 2.9, 2.9, Z, "paving")
    P = m.plain_box
    T, H = 0.9, 0.66
    P(0, 0, Z, 2 * T + 0.1, 2 * T + 0.1, 0.07, "stone_dark")
    P(0, 0, Z, 2 * T, 2 * T, H - 0.08, "stone")
    for zb in (0.2, 0.25, 0.45):
        P(0, 0, Z + zb, 2 * T + 0.01, 2 * T + 0.01, 0.025, "terracotta_dark")
    t = 0.13
    for s in (-1, 1):
        P(0, s * (T - t / 2), Z + H - 0.08, 2 * T, t, 0.08, "stone")
        P(s * (T - t / 2), 0, Z + H - 0.08, t, 2 * T - 2 * t, 0.08, "stone")
        P(0, s * (T - t / 2), Z + H, 2 * T + 0.05, t + 0.05, 0.022, "stone_light")
        P(s * (T - t / 2), 0, Z + H, t + 0.05, 2 * T - 2 * t - 0.05, 0.022, "stone_light")
    P(0, 0, Z + H - 0.08, 2 * T - 2 * t, 2 * T - 2 * t, 0.03, "water")
    P(0, 0, Z + H - 0.08, 0.07, 2 * T - 2 * t, 0.07, "stone_light")
    for y in (-0.4, 0.4):
        P(0, y, Z + H - 0.08, 0.075, 0.12, 0.04, "dark")
    for (ox, oy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        tx, ty = -oy, ox
        rot = 0.0 if oy else PI / 2            # direction the wall face runs along
        for u in (-0.87, -0.56, -0.25, 0.25, 0.56, 0.87):
            buttress(m, ox * T + tx * u, oy * T + ty * u, Z, H - 0.02, ox, oy, w=0.09, d=0.075)
        for u in (-0.715, -0.405, 0.405, 0.715):
            if (ox, oy) == (0, -1) and abs(u * tx - 0.715) < 0.01:
                continue
            x, y = ox * T + tx * u, oy * T + ty * u
            arc(m, x, y, Z + 0.07, 0.2, 0.36, "terracotta_dark", rot=rot, depth=0.014)
            arc(m, x, y, Z + 0.07, 0.15, 0.33, "stone_dark", rot=rot, depth=0.022)
        # channel stub carried on an arch out to the edge of the plot
        L = 0.55
        cx, cy = ox * (T + L / 2), oy * (T + L / 2)
        srot = 0.0 if ox else PI / 2
        arch_wall(m, cx, cy, Z, 0.3, 0.32, 0.456, 0.3, "stone", rot=srot, side=(L - 0.3) / 2)
        sx, sy = (L, 0.34) if ox else (0.34, L)
        P(cx, cy, Z, sx, sy, 0.05, "stone_dark")
        P(cx, cy, Z + 0.4, sx, sy, 0.02, "terracotta_dark")
        for s in (-1, 1):
            px, py = cx + tx * s * 0.135, cy + ty * s * 0.135
            sx, sy = (L, 0.05) if ox else (0.05, L)
            P(px, py, Z + 0.456, sx, sy, 0.032, "stone_light")
        sx, sy = (L, 0.22) if ox else (0.22, L)
        P(cx, cy, Z + 0.456, sx, sy, 0.014, "water")
        arc(m, ox * T, oy * T, Z + 0.44, 0.3, 0.2, "stone_light", rot=rot, depth=0.03)
        arc(m, ox * T, oy * T, Z + 0.456, 0.22, 0.15, "dark", rot=rot, depth=0.04)
    # valve house on the rim
    vx, vy = 0.7, 0.7
    P(vx, vy, Z + H, 0.36, 0.36, 0.22, "plaster_warm")
    P(vx, vy, Z + H, 0.37, 0.37, 0.05, "red")
    m.hip(vx, vy, Z + H + 0.22, 0.46, 0.46, 0.13, "terracotta")
    P(vx - 0.03, vy - 0.181, Z + H, 0.08, 0.012, 0.15, "dark")
    P(vx - 0.181, vy + 0.04, Z + H + 0.1, 0.012, 0.05, 0.06, "dark")
    # stair up the front
    for i in range(10):
        P(-1.26 + i * 0.085, -1.05, Z, 0.087, 0.15, (i + 1) * (H + 0.02) / 10, "stone_light")
    # sluice and settling basin
    sx0 = 0.72
    for s in (-1, 1):
        P(sx0 + s * 0.08, -T - 0.02, Z + 0.24, 0.03, 0.04, 0.5, "timber")
    P(sx0, -T - 0.02, Z + 0.72, 0.22, 0.045, 0.03, "timber")
    P(sx0, -T - 0.012, Z + 0.3, 0.13, 0.02, 0.2, "timber_light")
    P(sx0, -T - 0.02, Z + 0.5, 0.014, 0.014, 0.3, "bronze")
    P(sx0, -T - 0.02, Z + 0.8, 0.08, 0.02, 0.014, "bronze")
    P(sx0, -T - 0.07, Z + 0.26, 0.1, 0.14, 0.04, "stone_light")
    P(sx0, -T - 0.14, Z + 0.15, 0.06, 0.014, 0.13, "water")
    basin(m, 0.8, -1.2, Z, 1.0, 0.4, 0.2, 0.05, drop=0.05)
    P(1.32, -1.2, Z + 0.1, 0.03, 0.08, 0.06, "stone_dark")
    P(0.55, -1.2, Z + 0.15, 0.03, 0.3, 0.05, "stone_light")
    # round the back: cypresses, a bench, jars at the stair foot
    for s in (-1, 1):
        cypress(m, s * 1.25, 1.25, Z, h=0.5)
        cypress(m, s * 1.08, 1.32, Z, h=0.4)
    cypress(m, -1.3, -0.5, Z, h=0.42)
    B.bench(m, 1.2, 0.5, Z, 0.24, along="y", mat="stone_light")
    amphora(m, -1.3, -1.3, Z)
    amphora(m, -1.22, -1.33, Z, s=0.85)
    return m


# ---------------------------------------------------------------- games

def circus():
    """A circus for chariot racing: a long sand track round a marble spine with its obelisk,
    lap counters and turning posts; stone seats down both sides and round the curved end; the
    starting gates between two towers at the flat end; a gate through the seats on the street
    side facing the magistrates' box; stables behind."""
    m = Model("circus")
    slab(m, 4.9, 4.9, Z, "paving", step=0.35)
    P = m.plain_box
    hw, x0, x1 = 1.2, -1.76, 0.55
    D = 0.52
    # sand
    pts = [(-2.0, -hw), (x1, -hw)] + [(x1 + hw * math.cos(a), hw * math.sin(a)) for a in [-PI / 2 + PI * i / 24 for i in range(1, 24)]] + [(x1, hw), (-2.0, hw)]
    k = len(pts)
    m._add([(x, y, Z) for x, y in pts] + [(x, y, Z + 0.016) for x, y in pts],
           [tuple(reversed(range(k))), tuple(range(k, 2 * k))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], "plaster_warm")
    zt = Z + 0.016
    # seating and outer wall in one sweep
    path = stadium_path(x0, x1, hw, n=20, sub=5)
    tiers, run, rise = 7, 0.055, 0.05
    sec = [(0.0, Z)]
    for i in range(tiers):
        sec += [(i * run, 0.13 + i * rise), ((i + 1) * run, 0.13 + i * rise)]
    ztop = 0.13 + (tiers - 1) * rise
    wall_h = 0.6
    sec += [(D - 0.1, ztop), (D - 0.1, wall_h), (D, wall_h), (D, Z)]
    sweep(m, path, sec, "stone_light")
    sweep(m, path, [(D - 0.004, Z), (D - 0.004, wall_h - 0.004), (D + 0.012, wall_h - 0.004), (D + 0.012, Z)], "stone")
    sweep(m, path, [(-0.012, Z), (-0.012, 0.16), (0.02, 0.16), (0.02, Z)], "marble")
    sweep(m, path, [(D - 0.115, wall_h), (D - 0.115, wall_h + 0.03), (D + 0.03, wall_h + 0.03), (D + 0.03, wall_h)], "stone_light")
    sweep(m, path, [(D + 0.008, 0.33), (D + 0.008, 0.355), (D + 0.028, 0.355), (D + 0.028, 0.33)], "stone_light")
    # arcades on the outer wall, stairs in the seats
    for i, (x, y, nx, ny) in enumerate(along(path, 0.21)):
        rot = math.atan2(nx, -ny)
        fx, fy = x + nx * (D + 0.012), y + ny * (D + 0.012)
        if abs(x + 0.6) < 0.3 and y < 0:
            continue
        if i % 2 == 0:
            arc(m, fx, fy, Z, 0.13, 0.27, "dark", rot=rot, depth=0.02, n=4)
            arc(m, fx, fy, 0.39, 0.09, 0.16, "dark", rot=rot, depth=0.02, n=4)
        else:
            P(fx, fy, Z, 0.04, 0.03, wall_h, "stone_light", rot=rot)
    for i, (x, y, nx, ny) in enumerate(along(path, 0.62)):
        if abs(x + 0.6) < 0.35:
            continue
        m.beam((x + nx * 0.012, y + ny * 0.012, 0.105), (x + nx * (tiers * run), y + ny * (tiers * run), 0.105 + tiers * rise), 0.06, 0.04, "stone")
    # starting gates between two towers
    gx = -2.07
    for i in range(8):
        y = -1.05 + i * 0.3
        arch_wall(m, gx, y, Z, 0.2, 0.26, 0.36, 0.26, "stone_light", rot=PI / 2, side=0.05)
        P(gx, y, Z, 0.014, 0.2, 0.2, "timber_light")
        P(gx + 0.008, y, Z + 0.1, 0.006, 0.2, 0.014, "timber")
        P(gx + 0.134, y + 0.15, Z, 0.02, 0.05, 0.3, "marble")
    P(gx, 0, Z + 0.36, 0.3, 2.42, 0.025, "marble")
    m.gable(gx, 0, Z + 0.385, 0.36, 2.44, 0.1, "terracotta", axis="y", fill="marble")
    P(gx, 0, Z + 0.36, 0.34, 0.4, 0.2, "marble")
    for a in (-1, 1):
        for b in (-1, 1):
            col(m, gx + a * 0.15, b * 0.18, Z + 0.56, 0.16, r=0.014)
    P(gx, 0, Z + 0.72, 0.38, 0.44, 0.016, "red")
    P(gx + 0.172, 0, Z + 0.47, 0.008, 0.26, 0.09, "red")
    for s in (-1, 1):
        ty = s * 1.47
        P(-2.02, ty, Z, 0.56, 0.6, 0.76, "stone")
        P(-2.02, ty, Z, 0.6, 0.64, 0.07, "stone_dark")
        P(-2.02, ty, Z + 0.76, 0.62, 0.66, 0.03, "stone_light")
        m.hip(-2.02, ty, Z + 0.79, 0.68, 0.72, 0.18, "terracotta")
        for z in (0.2, 0.5):
            arc(m, -2.02, ty + s * 0.3, Z + z, 0.1, 0.18, "dark", depth=0.02, n=4)
            arc(m, -2.3, ty, Z + z, 0.1, 0.18, "dark", rot=PI / 2, depth=0.02, n=4)
            arc(m, -1.74, ty + s * 0.1, Z + 0.46 + z * 0.01, 0.09, 0.16, "dark", rot=PI / 2, depth=0.02, n=4)
    # street gate through the seats, and the box of honour opposite
    ex = -0.6
    P(ex, -1.48, Z, 0.5, 0.62, 0.72, "stone_light")
    arc(m, ex, -1.79, Z, 0.27, 0.5, "marble", depth=0.014)
    arc(m, ex, -1.79, Z, 0.22, 0.47, "dark", depth=0.024)
    arc(m, ex, -1.17, Z, 0.16, 0.3, "dark", depth=0.02)
    for s in (-1, 1):
        col(m, ex + s * 0.2, -1.8, Z, 0.72, r=0.024)
    P(ex, -1.48, Z + 0.72, 0.56, 0.68, 0.03, "marble")
    m.gable(ex, -1.48, Z + 0.75, 0.6, 0.72, 0.13, "terracotta", axis="y", fill="marble")
    m.ball(ex, -1.82, Z + 0.89, 0.022, "bronze", seg=6, rings=4)
    P(ex, 1.43, Z, 0.52, 0.46, 0.44, "marble")
    P(ex, 1.34, Z + 0.44, 0.12, 0.1, 0.06, "ochre")
    for a in (-1, 1):
        for b in (-1, 1):
            col(m, ex + a * 0.23, 1.43 + b * 0.2, Z + 0.44, 0.26, r=0.018)
    P(ex, 1.43, Z + 0.7, 0.54, 0.48, 0.025, "marble")
    m.gable(ex, 1.43, Z + 0.725, 0.58, 0.52, 0.11, "terracotta", axis="y", fill="marble")
    P(ex, 1.196, Z + 0.26, 0.32, 0.008, 0.14, "purple")
    # arch at the curved end
    ax = x1 + hw + D / 2
    P(ax, 0, Z, D + 0.08, 0.44, 0.74, "stone_light")
    for s in (-1, 1):
        arc(m, ax + s * (D / 2 + 0.04), 0, Z, 0.21, 0.46, "dark", rot=PI / 2, depth=0.024)
    for s in (-1, 1):
        col(m, ax + D / 2 + 0.05, s * 0.17, Z, 0.74, r=0.024)
    P(ax, 0, Z + 0.74, D + 0.14, 0.5, 0.03, "marble")
    P(ax, 0, Z + 0.77, D, 0.4, 0.1, "marble")
    chariot(m, ax, 0, 0.0, "bronze", z=Z + 0.87, s=1.1, horses=("bronze", "bronze"), car="bronze", driver_head="bronze")
    # spine: barrier with basins, obelisk, lap counters, statues, turning posts
    s0, s1 = -0.85, 0.75
    scx = (s0 + s1) / 2
    P(scx, 0, zt, s1 - s0, 0.14, 0.07, "marble")
    P(scx, 0, zt, s1 - s0 + 0.03, 0.17, 0.02, "stone_light")
    zs = zt + 0.07
    for x in (-0.62, 0.22):
        P(x, 0, zs, 0.3, 0.08, 0.004, "water")
    P(scx, 0, zs, 0.1, 0.1, 0.07, "marble")
    m.lathe(scx, 0, [(zs + 0.07, 0.04), (zs + 0.42, 0.02), (zs + 0.46, 0.002)], "terracotta_dark", n=4)
    m.ball(scx, 0, zs + 0.46, 0.012, "bronze", seg=6, rings=4)
    for (x, mat) in ((-0.36, "marble"), (0.5, "bronze")):
        for s in (-1, 1):
            col(m, x + s * 0.1, 0, zs, 0.15, r=0.012)
        P(x, 0, zs + 0.15, 0.25, 0.03, 0.012, "marble")
        for i in range(7):
            m.ball(x - 0.09 + i * 0.03, 0, zs + 0.176, 0.013, mat, sz=1.2 if mat == "marble" else 0.7, seg=5, rings=3)
    fig(m, -0.2, 0, zs, s=0.8)
    fig(m, 0.08, 0, zs, s=0.8)
    P(0.36, 0, zs, 0.08, 0.08, 0.05, "marble")
    for a in (-1, 1):
        for b in (-1, 1):
            col(m, 0.36 + a * 0.03, b * 0.03, zs + 0.05, 0.08, r=0.007)
    m.hip(0.36, 0, zs + 0.13, 0.1, 0.1, 0.035, "bronze")
    for (x, s) in ((s0 - 0.14, -1), (s1 + 0.14, 1)):
        m.lathe(x, 0, [(zt, 0.1), (zt + 0.07, 0.1), (zt + 0.08, 0.09)], "marble", n=12)
        for (dx, dy) in ((0.04 * s, 0.0), (-0.03 * s, 0.045), (-0.03 * s, -0.045)):
            m.lathe(x + dx, dy, [(zt + 0.08, 0.028), (zt + 0.22, 0.014), (zt + 0.25, 0.02), (zt + 0.275, 0.003)], "bronze", n=8)
    P(-1.05, -0.62, zt, 0.014, 1.0, 0.003, "white")
    # chariots at the gallop
    chariot(m, 0.1, -0.62, 0.03, "tunic_red", z=zt, s=1.5, horses=("hide_dark", "tunic_white"))
    chariot(m, -0.32, -0.86, 0.0, "blue", z=zt, s=1.5, horses=("hair", "hide"))
    chariot(m, x1 + 0.78, 0.5, PI / 2 + 0.6, "tunic_green", z=zt, s=1.5, horses=("tunic_white", "hide_dark"))
    chariot(m, -0.7, 0.66, PI - 0.05, "tunic_white", z=zt, s=1.5, horses=("hide", "hair"))
    # stables along the back, stalls and trees outside
    P(-1.0, 2.17, Z, 1.5, 0.36, 0.26, "plaster_warm")
    P(-1.0, 2.17, Z, 1.51, 0.37, 0.07, "ochre")
    m.gable(-1.0, 2.17, Z + 0.26, 1.6, 0.48, 0.14, "terracotta", axis="x", fill="plaster_warm")
    for i in range(6):
        P(-1.6 + i * 0.24, 1.986, Z, 0.12, 0.012, 0.17, "dark")
        P(-1.6 + i * 0.24, 1.984, Z, 0.12, 0.012, 0.08, "timber")
    beast(m, -0.02, 2.1, rot=0.3, s=1.2, mat="hide", fine=False)
    P(0.2, 2.25, Z, 0.24, 0.1, 0.06, "thatch")
    for (x, aw, goods) in ((0.3, "red", ("green", "ochre", "wheat")), (-1.5, "blue", ("linen", "red", "ochre"))):
        y = -2.12
        for dx in (-0.2, 0.2):
            P(x + dx, y + 0.13, Z, 0.018, 0.018, 0.31, "timber")
            P(x + dx, y - 0.13, Z, 0.018, 0.018, 0.24, "timber")
        sheet(m, (x - 0.25, y + 0.15, Z + 0.315), (x + 0.25, y + 0.15, Z + 0.315), (x + 0.25, y - 0.19, Z + 0.23), (x - 0.25, y - 0.19, Z + 0.23), aw)
        P(x, y - 0.19, Z + 0.19, 0.5, 0.006, 0.04, aw)
        table(m, x, y, Z, 0.4, 0.2, 0.1)
        for i, g in enumerate(goods):
            m.ball(x - 0.12 + i * 0.12, y, Z + 0.105, 0.045, g, sz=0.6, seg=6, rings=3)
    for i in range(3):
        amphora(m, 0.7 + i * 0.09, -2.05, Z)
    for s in (-1, 1):
        for (x, y, h) in ((2.2, 1.95, 0.5), (2.0, 2.2, 0.44), (2.25, 2.25, 0.4), (1.7, 2.3, 0.46), (2.3, 1.6, 0.42)):
            cypress(m, x, s * y, Z, h=h)
        fig(m, -0.6 + s * 0.45, -2.05, Z, s=1.5)
    for x in (0.9, 1.3):
        cypress(m, x, 2.25, Z, h=0.42)
    return m


# ---------------------------------------------------------------- civic

def curia():
    """A senate house: a tall, plain hall of brick-faced walls above a marble dado, lit by high
    arched windows under a steep tiled gable, with a low columned porch on a stepped podium,
    bronze doors, statues either side of the stair and a paved forecourt."""
    m = Model("curia")
    slab(m, 2.9, 2.9, Z, "paving")
    P = m.plain_box
    # forecourt
    P(0, -1.0, Z, 2.3, 0.74, 0.004, "stone_dark")
    P(0, -1.0, Z, 2.22, 0.66, 0.007, "stone_light")
    P(0, -1.0, Z, 0.5, 0.5, 0.01, "marble", rot=PI / 4)
    pod = 0.22
    zp = Z + pod
    py0, py1, pw = -0.42, 1.32, 1.66
    pcy, pl = (py0 + py1) / 2, py1 - py0
    P(0, pcy, Z, pw, pl, pod - 0.01, "stone_light")
    P(0, pcy, Z, pw + 0.04, pl + 0.04, 0.05, "stone")
    P(0, pcy, zp - 0.03, pw + 0.04, pl + 0.04, 0.03, "marble")
    steps = 5
    for k in range(steps):
        P(0, py0 - 0.05 - (steps - 1 - k) * 0.055, Z, 1.2, 0.055, (k + 1) * pod / steps, "stone_light")
    for s in (-1, 1):
        P(s * 0.7, py0 - 0.17, Z, 0.2, 0.3, pod - 0.01, "stone_light")
        P(s * 0.7, py0 - 0.18, Z, 0.22, 0.32, 0.05, "stone")
        P(s * 0.7, py0 - 0.18, zp - 0.03, 0.22, 0.32, 0.03, "marble")
        fig(m, s * 0.7, py0 - 0.2, zp, s=1.7)
    # hall
    hy0, hy1, hw = 0.0, 1.24, 0.66
    hcy, hl = (hy0 + hy1) / 2, hy1 - hy0
    H = 1.12
    P(0, hcy, zp, 2 * hw, hl, H, "plaster_warm")
    P(0, hcy, zp, 2 * hw + 0.02, hl + 0.02, 0.42, "marble")
    P(0, hcy, zp, 2 * hw + 0.035, hl + 0.035, 0.05, "stone_light")
    P(0, hcy, zp + 0.42, 2 * hw + 0.035, hl + 0.035, 0.022, "stone_light")
    P(0, hcy, zp + 0.66, 2 * hw + 0.012, hl + 0.012, 0.02, "terracotta_dark")
    for a in (-1, 1):
        for b in (-1, 1):
            P(a * (hw - 0.04), hcy + b * (hl / 2 - 0.04), zp + 0.44, 0.13, 0.13, H - 0.44, "terracotta_dark")
            P(a * (hw - 0.04), hcy + b * (hl / 2 - 0.04), zp, 0.15, 0.15, 0.44, "marble")
    for k in range(3):
        P(0, hy0 - 0.012, zp + 0.1 + k * 0.11, 2 * hw - 0.3, 0.004, 0.006, "stone_light")
    # high windows with brick heads
    wz = zp + 0.76
    for x in (-0.34, 0.0, 0.34):
        arc(m, x, hy0, wz - 0.02, 0.17, 0.28, "terracotta_dark", depth=0.014)
        arched_window(m, x, hy0 - 0.004, wz, w=0.1, h=0.22)
        arc(m, x, hy1, wz - 0.02, 0.17, 0.28, "terracotta_dark", depth=0.014)
        arched_window(m, x, hy1 + 0.004, wz, w=0.1, h=0.22)
    for s in (-1, 1):
        for y in (hcy - 0.36, hcy, hcy + 0.36):
            arc(m, s * hw, y, wz - 0.02, 0.17, 0.28, "terracotta_dark", rot=PI / 2, depth=0.014)
            arched_window(m, s * (hw + 0.004), y, wz, w=0.1, h=0.22, rot=PI / 2)
    # porch: low colonnade with its own tiled roof against the hall front
    ch = 0.48
    yc = py0 + 0.1
    xs = [-0.7 + i * 0.28 for i in range(6)]
    for x in xs:
        gcol(m, x, yc, zp, ch, r=0.042)
    for s in (-1, 1):
        gcol(m, s * 0.7, yc + 0.17, zp, ch, r=0.042)
    P(0, (yc + hy0) / 2, zp + ch, 1.52, hy0 - yc + 0.1, 0.045, "marble")
    P(0, (yc + hy0) / 2 - 0.01, zp + ch + 0.045, 1.58, hy0 - yc + 0.12, 0.025, "stone_light")
    for i in range(10):
        P(-0.675 + i * 0.15, yc - 0.052, zp + ch + 0.008, 0.05, 0.008, 0.028, "ochre")
    zr = zp + ch + 0.07
    tiled_slope(m, (-0.82, hy0, zr + 0.16), (0.82, hy0, zr + 0.16), (-0.82, yc - 0.1, zr), (0.82, yc - 0.1, zr))
    for s in (-1, 1):
        m._add([(s * 0.8, hy0, zr - 0.02), (s * 0.8, yc - 0.06, zr - 0.02), (s * 0.8, hy0, zr + 0.14),
                (s * 0.76, hy0, zr - 0.02), (s * 0.76, yc - 0.06, zr - 0.02), (s * 0.76, hy0, zr + 0.14)],
               [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], "marble")
    bronze_door(m, 0, hy0 - 0.012, zp, 0.3, 0.44)
    # cornice, roof, pediment ornament
    P(0, hcy, zp + H, 2 * hw + 0.06, hl + 0.06, 0.035, "marble")
    P(0, hcy, zp + H + 0.035, 2 * hw + 0.12, hl + 0.12, 0.03, "stone_light")
    zg = zp + H + 0.065
    rw, rl, rh = 2 * hw + 0.24, hl + 0.26, 0.4
    m.gable(0, hcy, zg, rw, rl, rh, "terracotta", axis="y", fill="plaster_warm", overhang=0.05)
    yf = hcy - rl / 2 + 0.05
    disc(m, 0, yf - 0.008, zg + 0.14, 0.075, "bronze", depth=0.014, n=12)
    disc(m, 0, yf - 0.014, zg + 0.14, 0.035, "ochre", depth=0.014, n=8)
    P(0, yf - 0.004, zg - 0.005, rw - 0.14, 0.02, 0.022, "marble")
    for y in (hcy - rl / 2 + 0.03, hcy + rl / 2 - 0.03):
        acroterion(m, 0, y, zg + rh - 0.01, s=1.6)
        for s in (-1, 1):
            acroterion(m, s * (rw / 2 - 0.04), y, zg, s=1.1)
    # forecourt furniture: tripods, laurels in pots, benches, low boundary posts
    for s in (-1, 1):
        brazier(m, s * 0.36, -1.0, Z, s=1.3)
        potted(m, s * 1.0, -0.72, Z, s=2.0)
        potted(m, s * 1.0, -1.28, Z, s=2.0)
        B.bench(m, s * 0.8, -1.0, Z, 0.26, along="y", mat="stone_light")
        potted(m, s * 1.1, 0.2, Z, s=2.2, tall=True)
        potted(m, s * 1.1, 0.9, Z, s=2.2, tall=True)
        for i in range(4):
            m.lathe(s * 1.3, -1.32 + i * 0.22, [(Z, 0.028), (Z + 0.08, 0.024), (Z + 0.1, 0.03), (Z + 0.115, 0.004)], "stone", n=8)
    return m


def engineer():
    """An engineer's post: a small tiled office with a lean-to over the drawing table, shear legs
    with a block being lifted, a groma set up for sighting, dressed stone and timber stacked."""
    m = Model("engineer")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "soil_light")
    P = m.plain_box
    z = 0.012
    ox, oy = -0.18, 0.2
    m.box(ox, oy, z, 0.44, 0.4, 0.02, "stone", bevel=0.005)
    walls(m, ox, oy, z + 0.02, 0.4, 0.36, 0.28, dado="blue", dado_h=0.07)
    m.gable(ox, oy, z + 0.3, 0.5, 0.46, 0.13, "terracotta", axis="x")
    door(m, ox - 0.07, oy - 0.184, z + 0.02, w=0.09, h=0.17)
    window(m, ox + 0.1, oy - 0.184, z + 0.14, w=0.05, h=0.07, shutters=False)
    # lean-to with the drawing table
    for y in (0.06, 0.34):
        m.lathe(0.265, y, [(z, 0.012), (z + 0.2, 0.01)], "timber", n=6)
    tiled_slope(m, (0.02, 0.38, z + 0.29), (0.02, 0.02, z + 0.29), (0.29, 0.38, z + 0.21), (0.29, 0.02, z + 0.21))
    table(m, 0.15, 0.2, z, 0.14, 0.2, 0.08)
    P(0.15, 0.2, z + 0.08, 0.09, 0.13, 0.004, "linen", rot=0.15)
    m.capsule((0.12, 0.12, z + 0.088), (0.19, 0.13, z + 0.088), 0.008, 0.008, "linen", n=6)
    # shear legs and hoist
    ax, ay, ah = 0.2, -0.2, 0.6
    top = (ax, ay - 0.04, z + ah)
    for s in (-1, 1):
        m.beam((ax + s * 0.15, ay + 0.04, z), top, 0.022, 0.022, "timber")
    m.beam((ax - 0.11, ay + 0.02, z + 0.16), (ax + 0.11, ay + 0.02, z + 0.16), 0.02, 0.02, "timber_light")
    m.capsule((ax - 0.06, ay + 0.02, z + 0.2), (ax + 0.06, ay + 0.02, z + 0.2), 0.016, 0.016, "timber_light", n=6)
    m.beam((ax + 0.1, ay + 0.02, z + 0.2), (ax + 0.14, ay - 0.03, z + 0.25), 0.008, 0.008, "timber")
    m.beam(top, (0.42, 0.42, z + 0.03), 0.005, 0.005, "linen")
    m.lathe(0.42, 0.42, [(z, 0.01), (z + 0.05, 0.007)], "timber", n=5)
    hx, hy = ax, ay - 0.06
    P(ax, ay - 0.045, z + ah - 0.04, 0.03, 0.03, 0.03, "bronze")
    m.beam((hx, hy, z + ah - 0.03), (hx, hy, z + 0.2), 0.005, 0.005, "linen")
    m.beam((ax, ay - 0.03, z + ah - 0.03), (ax, ay + 0.02, z + 0.2), 0.005, 0.005, "linen")
    m.box(hx, hy, z + 0.12, 0.1, 0.075, 0.07, "stone_light", bevel=0.008)
    P(hx, hy, z + 0.19, 0.012, 0.012, 0.014, "hair_grey")
    # groma on its staff, measuring rods
    gx, gy = -0.24, -0.28
    m.lathe(gx, gy, [(z, 0.011), (z + 0.26, 0.008)], "timber", n=6)
    m.beam((gx, gy, z + 0.26), (gx + 0.04, gy - 0.025, z + 0.275), 0.009, 0.009, "bronze")
    cx, cy = gx + 0.04, gy - 0.025
    for r in (0.3, 0.3 + PI / 2):
        P(cx, cy, z + 0.275, 0.16, 0.011, 0.008, "bronze", rot=r)
        for s in (-1, 1):
            px, py = cx + s * 0.076 * math.cos(r), cy + s * 0.076 * math.sin(r)
            P(px, py, z + 0.17, 0.004, 0.004, 0.105, "linen")
            m.lathe(px, py, [(z + 0.14, 0.001), (z + 0.165, 0.009), (z + 0.174, 0.005)], "bronze", n=5)
    for i in range(4):
        P(-0.38 + i * 0.05, -0.38, z, 0.05, 0.012, 0.012, "red" if i % 2 else "white")
    # dressed blocks and timber
    for i, (x, y, r, zz) in enumerate(((-0.04, -0.34, 0.0, 0), (0.07, -0.36, 0.1, 0), (-0.03, -0.25, -0.1, 0),
                                       (0.02, -0.34, 0.2, 0.05), (0.0, -0.27, 0.0, 0.05))):
        m.box(x, y, z + zz, 0.1, 0.075, 0.05, "stone_light" if i % 2 else "stone", rot=r, bevel=0.007)
    woodpile(m, -0.33, -0.08, z, rot=PI / 2, n=4)
    for i in range(3):
        P(0.36, 0.0 + i * 0.034, z, 0.03, 0.03, 0.028, "timber_light")
    P(0.38, -0.26, z, 0.03, 0.3, 0.03, "timber_light", rot=0.1)
    P(0.41, -0.25, z, 0.03, 0.28, 0.03, "timber", rot=0.05)
    return m


def arch():
    """A triumphal arch: one tall marble bay over the road between piers faced with pairs of
    columns on pedestals, a deep entablature, an attic with the dedication, and on top a bronze
    chariot group between trophies."""
    m = Model("arch")
    slab(m, 1.92, 1.92, Z, "paving")
    P = m.plain_box
    P(0, 0, Z, 0.56, 1.9, 0.004, "stone")
    P(0, 0, Z, 1.64, 0.86, 0.03, "stone_light")
    P(0, 0, Z, 0.5, 0.88, 0.032, "stone")
    z = Z + 0.03
    ow, oh, top, dp = 0.5, 0.78, 1.0, 0.5
    side = 0.4
    arch_wall(m, 0, 0, z, ow, oh, top, dp, "marble", side=side, n=8)
    hw = ow / 2 + side
    for s in (-1, 1):
        px = s * (ow / 2 + side / 2)
        P(px, 0, z, side + 0.04, dp + 0.04, 0.09, "stone_light")
        P(px, 0, z + oh - ow / 2 - 0.03, side + 0.03, dp + 0.03, 0.03, "stone_light")
        # relief panels on the pier flanks and inside the passage
        P(s * (hw + 0.002), 0, z + 0.3, 0.008, 0.3, 0.36, "stone_light")
        P(s * (ow / 2 - 0.002), 0, z + 0.14, 0.008, 0.34, 0.26, "stone_light")
        for f in (-1, 1):
            yf = f * (dp / 2 + 0.035)
            for cx in (0.335, 0.59):
                P(s * cx, yf, z, 0.1, 0.1, 0.2, "marble")
                P(s * cx, yf, z + 0.2, 0.115, 0.115, 0.016, "stone_light")
                gcol(m, s * cx, yf, z + 0.216, top - 0.216, r=0.036)
            P(s * 0.4625, f * (dp / 2 + 0.003), z + 0.3, 0.13, 0.008, 0.2, "stone_light")
            P(s * 0.4625, f * (dp / 2 + 0.003), z + 0.58, 0.13, 0.008, 0.2, "stone_light")
    for f in (-1, 1):
        P(0, f * (dp / 2 + 0.006), z + oh - 0.03, 0.07, 0.03, 0.13, "stone_light")
    # entablature
    ze = z + top
    P(0, 0, ze, 2 * hw + 0.1, dp + 0.2, 0.05, "marble")
    P(0, 0, ze + 0.05, 2 * hw + 0.06, dp + 0.16, 0.045, "stone_light")
    P(0, 0, ze + 0.095, 2 * hw + 0.2, dp + 0.3, 0.035, "marble")
    for i in range(9):
        for f in (-1, 1):
            P(-0.6 + i * 0.15, f * (dp / 2 + 0.082), ze + 0.058, 0.05, 0.006, 0.03, "ochre")
    # attic and dedication
    za = ze + 0.13
    P(0, 0, za, 2 * hw, dp + 0.04, 0.27, "marble")
    for f in (-1, 1):
        P(0, f * (dp / 2 + 0.022), za + 0.04, 0.8, 0.008, 0.19, "stone_light")
        for i in range(4):
            P(0, f * (dp / 2 + 0.027), za + 0.19 - i * 0.04, 0.68 if i < 3 else 0.4, 0.004, 0.014, "bronze")
        for s in (-1, 1):
            P(s * 0.56, f * (dp / 2 + 0.022), za + 0.02, 0.12, 0.012, 0.23, "stone_light")
            fig(m, s * 0.56, f * (dp / 2 + 0.07), za - 0.04, s=1.15, plinth="marble")
    P(0, 0, za + 0.27, 2 * hw + 0.1, dp + 0.14, 0.03, "marble")
    zt = za + 0.3
    # bronze group
    P(0, 0, zt, 0.7, 0.4, 0.04, "marble")
    chariot(m, 0, 0.1, -PI / 2, "bronze", z=zt + 0.04, s=1.9, horses=("bronze",) * 4, car="bronze", driver_head="bronze")
    for s in (-1, 1):
        m.lathe(s * 0.52, 0, [(zt, 0.04), (zt + 0.03, 0.02), (zt + 0.1, 0.018), (zt + 0.13, 0.05), (zt + 0.17, 0.03), (zt + 0.2, 0.004)], "bronze", n=8)
        vdisc(m, s * 0.52, -0.03, zt + 0.1, 0.04, 0.0, 0.012, "bronze", n=8)
    # low bollards round the base, laurels
    for s in (-1, 1):
        for f in (-1, 1):
            for x in (0.4, 0.86):
                m.lathe(s * x, f * 0.6, [(Z, 0.03), (Z + 0.08, 0.026), (Z + 0.1, 0.032), (Z + 0.115, 0.004)], "stone", n=8)
            potted(m, s * 0.72, f * 0.74, Z, s=2.0)
    return m


# ---------------------------------------------------------------- military

def tower():
    """A watchtower: a square stone tower with slit windows and a battlemented top under a tiled
    cap on posts, standing in a small walled yard with a signal brazier, firewood and a lean-to."""
    m = Model("tower")
    slab(m, 1.92, 1.92, Z, "soil_light")
    P = m.plain_box
    tx, ty, tw = 0.0, 0.16, 0.62
    th = 0.86
    m.box(tx, ty, Z, tw + 0.1, tw + 0.1, 0.16, "stone_dark", bevel=0.02)
    m.box(tx, ty, Z, tw, tw, th, "stone", bevel=0.008)
    for a in (-1, 1):
        for b in (-1, 1):
            for k in range(6):
                l = 0.1 if k % 2 else 0.07
                P(tx + a * (tw / 2 - l / 2 + 0.008), ty + b * (tw / 2 - 0.03 + 0.008), Z + 0.17 + k * 0.115, l, 0.06, 0.08, "stone_light")
    P(tx, ty, Z + 0.5, tw + 0.02, tw + 0.02, 0.025, "stone_light")
    for (ox, oy) in ((0, -1), (0, 1), (1, 0), (-1, 0)):
        fx, fy = tx + ox * (tw / 2 + 0.002), ty + oy * (tw / 2 + 0.002)
        slit(m, fx, fy, Z + 0.62, ox, oy, h=0.12)
        if oy != -1:
            slit(m, fx, fy, Z + 0.3, ox, oy, h=0.1)
    door(m, tx, ty - tw / 2 - 0.004, Z, w=0.12, h=0.22)
    slit(m, tx, ty - tw / 2 - 0.002, Z + 0.34, 0, -1, w=0.035, h=0.09)
    # corbelled parapet and merlons
    zc = Z + th
    P(tx, ty, zc, tw + 0.06, tw + 0.06, 0.03, "stone_light")
    for i in range(5):
        for s in (-1, 1):
            u = -0.26 + i * 0.13
            P(tx + u, ty + s * (tw / 2 + 0.015), zc - 0.04, 0.04, 0.03, 0.04, "stone_light")
            P(tx + s * (tw / 2 + 0.015), ty + u, zc - 0.04, 0.03, 0.04, 0.04, "stone_light")
    zw = zc + 0.03
    pw = tw + 0.1
    for s in (-1, 1):
        P(tx, ty + s * (pw / 2 - 0.03), zw, pw, 0.06, 0.075, "stone")
        P(tx + s * (pw / 2 - 0.03), ty, zw, 0.06, pw - 0.12, 0.075, "stone")
        crenels(m, tx - pw / 2, ty + s * (pw / 2 - 0.03), tx + pw / 2, ty + s * (pw / 2 - 0.03), zw + 0.075, w=0.09, t=0.06, h=0.06, n=4)
        crenels(m, tx + s * (pw / 2 - 0.03), ty - pw / 2, tx + s * (pw / 2 - 0.03), ty + pw / 2, zw + 0.075, w=0.09, t=0.06, h=0.06, n=4)
    P(tx, ty, zw, pw - 0.12, pw - 0.12, 0.01, "timber_light")
    # tiled cap on posts, with a look-out's horn rail
    for a in (-1, 1):
        for b in (-1, 1):
            P(tx + a * 0.2, ty + b * 0.2, zw, 0.035, 0.035, 0.25, "timber")
    zr = zw + 0.25
    P(tx, ty, zr, 0.5, 0.5, 0.03, "timber")
    m.hip(tx, ty, zr + 0.03, 0.66, 0.66, 0.18, "terracotta")
    m.ball(tx, ty, zr + 0.22, 0.02, "bronze", seg=6, rings=4)
    # yard wall with a gate
    yw, yh = 0.82, 0.24
    for s in (-1, 1):
        P(s * yw, 0, Z, 0.07, 2 * yw + 0.07, yh, "stone")
        P(s * yw, 0, Z + yh, 0.09, 2 * yw + 0.09, 0.02, "stone_dark")
        P(s * 0.5, -yw, Z, 0.64, 0.07, yh, "stone")
        P(s * 0.5, -yw, Z + yh, 0.64, 0.09, 0.02, "stone_dark")
        m.box(s * 0.17, -yw, Z, 0.1, 0.1, yh + 0.08, "stone_light", bevel=0.008)
        P(s * 0.17, -yw, Z + yh + 0.08, 0.12, 0.12, 0.02, "stone_dark")
    P(0, yw, Z, 2 * yw + 0.07, 0.07, yh, "stone")
    P(0, yw, Z + yh, 2 * yw + 0.09, 0.09, 0.02, "stone_dark")
    P(-0.17 + math.cos(1.2) * 0.13, -yw + 0.03 + math.sin(1.2) * 0.13, Z + 0.01, 0.26, 0.018, 0.22, "timber", rot=1.2)
    # signal brazier on a stone base, firewood, lean-to store, barrel, spears
    P(-0.52, -0.42, Z, 0.2, 0.2, 0.06, "stone_light")
    m.lathe(-0.52, -0.42, [(Z + 0.06, 0.04), (Z + 0.08, 0.014), (Z + 0.2, 0.012), (Z + 0.24, 0.07), (Z + 0.255, 0.07)], "bronze", n=10)
    m.ball(-0.52, -0.42, Z + 0.258, 0.055, "char", sz=0.35, seg=8, rings=4)
    flame(m, -0.52, -0.42, Z + 0.26, s=1.5)
    flame(m, -0.495, -0.4, Z + 0.26, s=1.0)
    woodpile(m, -0.62, -0.1, Z, rot=0.0, n=5)
    woodpile(m, -0.62, 0.1, Z, rot=0.05, n=4)
    for y in (-0.5, -0.1):
        m.lathe(0.48, y, [(Z, 0.014), (Z + 0.2, 0.012)], "timber", n=6)
    tiled_slope(m, (0.79, -0.56, Z + 0.3), (0.79, -0.04, Z + 0.3), (0.44, -0.56, Z + 0.2), (0.44, -0.04, Z + 0.2))
    sack(m, 0.66, -0.4, Z)
    sack(m, 0.68, -0.28, Z)
    amphora(m, 0.66, -0.16, Z)
    m.frustum(0.5, -0.66, Z, 0.045, 0.055, 0.1, "timber_light", n=8)
    P(0.52, 0.5, Z + 0.14, 0.02, 0.26, 0.02, "timber")
    for i in range(4):
        spear(m, 0.5, 0.4 + i * 0.07, Z, h=0.24, lean=(0.03, 0.0))
    P(-0.2, 0.62, Z, 0.26, 0.12, 0.04, "timber_light")
    P(-0.2, 0.62, Z + 0.04, 0.2, 0.08, 0.02, "thatch")
    return m


def fort():
    """A fort: a stone rampart with rounded corners and a battlemented walk, the gate between
    twin towers, barrack blocks either side of the parade ground, the headquarters across the
    back, the standard planted in the middle and arms racked ready."""
    m = Model("fort")
    slab(m, 2.9, 2.9, Z, "soil_light")
    P = m.plain_box
    hw = 1.255
    path = rrect_path(hw, hw, 0.36, n=5)
    wz, pz = 0.32, 0.385
    sweep(m, path, [(-0.1, Z), (-0.1, wz), (0.03, wz), (0.03, pz), (0.08, pz), (0.08, Z)], "stone", closed=True)
    sweep(m, path, [(0.075, Z), (0.075, 0.07), (0.1, 0.07), (0.1, Z)], "stone_dark", closed=True)
    sweep(m, path, [(-0.115, Z), (-0.115, 0.12), (-0.095, 0.12), (-0.095, Z)], "soil", closed=True)
    for (x, y, nx, ny) in along(path, 0.125, closed=True):
        if y < -1.0 and abs(x) < 0.56:
            continue
        P(x + nx * 0.055, y + ny * 0.055, pz, 0.065, 0.05, 0.055, "stone", rot=math.atan2(nx, -ny))
    # gate and twin towers
    gy = -hw
    P(0, gy, Z, 0.46, 0.26, 0.5, "stone_light")
    for s in (-1, 1):
        arc(m, 0, gy + s * 0.13, Z, 0.26, 0.36, "stone", depth=0.012)
        arc(m, 0, gy + s * 0.13, Z, 0.2, 0.33, "dark", depth=0.022)
    for s in (-1, 1):
        P(s * 0.065, gy - 0.146, Z, 0.07, 0.012, 0.22, "timber")
    P(0, gy, Z + 0.5, 0.46, 0.3, 0.02, "stone_dark")
    crenels(m, -0.2, gy - 0.12, 0.2, gy - 0.12, Z + 0.52, w=0.06, t=0.05, h=0.05, n=3)
    P(0, gy - 0.134, Z + 0.4, 0.16, 0.008, 0.06, "red")
    for s in (-1, 1):
        tx = s * 0.38
        P(tx, gy, Z, 0.32, 0.34, 0.66, "stone")
        P(tx, gy, Z, 0.35, 0.37, 0.08, "stone_dark")
        P(tx, gy, Z + 0.66, 0.36, 0.38, 0.025, "stone_light")
        for (ox, oy) in ((0, -1), (s, 0)):
            slit(m, tx + ox * 0.162, gy + oy * 0.172, Z + 0.42, ox, oy, h=0.1)
        slit(m, tx, gy - 0.172, Z + 0.18, 0, -1, h=0.09)
        zt = Z + 0.685
        for f in (-1, 1):
            crenels(m, tx - 0.18, gy + f * 0.165, tx + 0.18, gy + f * 0.165, zt, w=0.07, t=0.05, h=0.055, n=3)
            crenels(m, tx + f * 0.155, gy - 0.12, tx + f * 0.155, gy + 0.12, zt, w=0.07, t=0.05, h=0.055, n=1)
    # barrack blocks
    for s in (-1, 1):
        bx, by, bl = s * 0.8, -0.26, 1.26
        P(bx, by, Z, 0.42, bl, 0.24, "plaster_warm")
        P(bx, by, Z, 0.43, bl + 0.01, 0.07, "red")
        m.gable(bx, by, Z + 0.24, 0.54, bl + 0.1, 0.15, "terracotta", axis="y", fill="plaster_warm")
        vx = bx - s * 0.3
        tiled_slope(m, (bx - s * 0.2, by - bl / 2, Z + 0.235), (bx - s * 0.2, by + bl / 2, Z + 0.235),
                    (vx - s * 0.04, by - bl / 2, Z + 0.185), (vx - s * 0.04, by + bl / 2, Z + 0.185))
        for i in range(6):
            y = by - bl / 2 + 0.03 + i * (bl - 0.06) / 5
            P(vx, y, Z, 0.022, 0.022, 0.18, "timber")
        for i in range(5):
            y = by - bl / 2 + 0.15 + i * (bl - 0.3) / 4
            P(bx - s * 0.212, y, Z, 0.012, 0.07, 0.14, "dark")
    # headquarters
    qy = 0.82
    P(0, qy, Z, 1.5, 0.44, 0.32, "plaster")
    P(0, qy, Z, 1.51, 0.45, 0.08, "red")
    P(0, qy, Z + 0.3, 1.52, 0.46, 0.02, "stone_light")
    m.gable(0, qy, Z + 0.32, 1.62, 0.56, 0.17, "terracotta", axis="x", fill="plaster")
    door(m, 0, qy - 0.224, Z, w=0.14, h=0.2)
    for x in (-0.5, -0.28, 0.28, 0.5):
        window(m, x, qy - 0.224, Z + 0.14, w=0.05, h=0.07, shutters=False)
    for x in (-0.16, 0.16):
        col(m, x, qy - 0.36, Z, 0.26, r=0.02, mat="stone_light")
    P(0, qy - 0.3, Z + 0.26, 0.42, 0.18, 0.02, "timber")
    m.gable(0, qy - 0.3, Z + 0.28, 0.46, 0.22, 0.07, "terracotta", axis="y", fill="plaster")
    # the standard
    sx, sy = 0.0, -0.2
    P(sx, sy, Z, 0.16, 0.16, 0.04, "stone_light")
    P(sx, sy, Z + 0.04, 0.1, 0.1, 0.03, "stone")
    m.lathe(sx, sy, [(Z + 0.07, 0.012), (Z + 0.7, 0.009)], "timber", n=6)
    P(sx, sy, Z + 0.62, 0.2, 0.012, 0.012, "bronze")
    P(sx, sy - 0.004, Z + 0.45, 0.17, 0.008, 0.17, "red")
    P(sx, sy - 0.006, Z + 0.435, 0.17, 0.012, 0.016, "tunic_yellow")
    disc(m, sx, sy - 0.01, Z + 0.54, 0.03, "tunic_yellow", depth=0.008, n=8)
    m.ball(sx, sy, Z + 0.71, 0.018, "bronze", seg=6, rings=4)
    P(sx, sy, Z + 0.73, 0.07, 0.014, 0.022, "bronze")
    # weapon racks: spears stood in frames, shields leaning
    for s in (-1, 1):
        rx, ry = s * 0.3, 0.3
        for e in (-1, 1):
            P(rx + e * 0.13, ry, Z, 0.02, 0.02, 0.16, "timber")
        P(rx, ry, Z + 0.13, 0.28, 0.016, 0.016, "timber")
        for i in range(5):
            spear(m, rx - 0.1 + i * 0.05, ry - 0.03, Z, h=0.26, lean=(0.0, 0.028))
        for i in range(3):
            x = rx - 0.08 + i * 0.08
            m._add([(x - 0.03, ry - 0.05, Z), (x + 0.03, ry - 0.05, Z), (x + 0.03, ry - 0.02, Z + 0.1), (x - 0.03, ry - 0.02, Z + 0.1),
                    (x - 0.03, ry - 0.04, Z), (x + 0.03, ry - 0.04, Z), (x + 0.03, ry - 0.01, Z + 0.1), (x - 0.03, ry - 0.01, Z + 0.1)], HEX, "red")
            m.ball(x, ry - 0.04, Z + 0.05, 0.012, "bronze", seg=6, rings=4)
    # drill post, brazier, stores by the gate
    for x in (-0.3, 0.3):
        m.lathe(x, -0.62, [(Z, 0.02), (Z + 0.17, 0.017), (Z + 0.18, 0.006)], "timber", n=6)
    brazier(m, 0.26, -0.98, Z, s=1.1)
    for (x, y) in ((-0.3, -1.0), (-0.22, -1.04), (-0.34, -1.08)):
        sack(m, x, y, Z)
    crate(m, -0.2, -0.92, Z, s=0.1, rot=0.3)
    # stair to the wall walk in the back corners
    for s in (-1, 1):
        for i in range(5):
            P(s * 1.11, 0.48 + i * 0.06, Z, 0.1, 0.06, (i + 1) * wz / 5 - 0.014, "stone_light")
    return m


BUILDERS = [carpenter, smithy, warehouse, tradepost, reservoir, circus, curia, engineer, arch, tower, fort]

if __name__ == "__main__":
    for b in BUILDERS:
        model = b()
        path = model.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
