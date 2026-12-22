"""Shared kit for the Norse models: palette, turf roofs, stave walls, carved gables, animals.

Every Norse model is built from these so the set reads as one people's work: tarred timber,
sod roofs, wattle and daub, soapstone, dragon-headed gables. Designs are from the archaeology
(Trelleborg, Jorvik, Hedeby, Birka, the Oseberg find), not from any game.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
import common  # noqa: E402
from common import Model  # noqa: E402
from build_all import OUT as ROME_OUT, firepit, sack, sheet, woodpile  # noqa: E402
from batch3_farms import G, TAU, basket, rod  # noqa: E402

OUT = os.path.join(HERE, "..", "..", "public", "models", "norse")

for _name, _hex in (("sod", "#7c9b45"), ("sod_dark", "#5a7a35"), ("tarred", "#3a2f27"), ("tarred_light", "#5a4636"),
                    ("wattle", "#a98d5d"), ("daub", "#cdbb97"), ("soapstone", "#8d9498"), ("soapstone_dark", "#6d7479"),
                    ("fjord_water", "#3f6f8a"), ("sheep", "#e8e2d2"), ("sheep_dark", "#5b4e44"), ("cow", "#8a5a3a"),
                    ("sail", "#e7ddc6"), ("sail_red", "#a13a2c"), ("gold", "#d9b34a"), ("rune", "#c9c5bb"),
                    ("plank", "#cdab72"), ("fur", "#7a5c40"), ("hay", "#cdb461"), ("fish", "#aeb4b6"),
                    ("ore", "#5b504b"), ("glow", "#f2b23a"), ("rust", "#8e5a3a"), ("mead", "#d49a2e")):
    common.PALETTE.setdefault(_name, _hex)
for _name, _amp in (("sod", 0.012), ("sod_dark", 0.012), ("wattle", 0.006), ("hay", 0.012), ("daub", 0.005),
                    ("soapstone", 0.005), ("sheep", 0.012), ("fur", 0.008)):
    common.WOBBLE.setdefault(_name, _amp)


def ground(m, size, mat="soil_light", z=0.0, h=0.012):
    m.box(0, 0, z, size, size, h, mat, bevel=0.004)


def post(m, x, y, z0, h, r=0.016, mat="tarred", n=6):
    rod(m, (x, y, z0), (x, y, z0 + h), r, mat, n=n)


def planks(m, x0, y0, x1, y1, z0, h, mat="tarred", step=0.055, thick=0.012):
    """Vertical boards side by side along a wall line from (x0, y0) to (x1, y1)."""
    length = math.hypot(x1 - x0, y1 - y0)
    n = max(2, int(length / step))
    ang = math.atan2(y1 - y0, x1 - x0)
    for i in range(n):
        t = (i + 0.5) / n
        m.plain_box(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0, length / n * 0.86, thick, h * (0.97 + 0.03 * ((i * 7) % 3) / 2), mat if i % 3 else "tarred_light", rot=ang)


def stave_box(m, cx, cy, z0, sx, sy, h, mat="tarred", step=0.055):
    """A hall wall of upright staves on a stone sill: solid core, boards proud of it on all four sides."""
    m.box(cx, cy, z0, sx, sy, 0.025, "stone_dark", bevel=0.004)
    m.box(cx, cy, z0 + 0.025, sx - 0.01, sy - 0.01, h - 0.025, "dark", bevel=0.004)
    hx, hy = sx / 2, sy / 2
    for (a, b, c, d) in ((-hx, -hy, hx, -hy), (hx, hy, -hx, hy), (-hx, hy, -hx, -hy), (hx, -hy, hx, hy)):
        planks(m, cx + a, cy + b, cx + c, cy + d, z0 + 0.025, h - 0.025, mat, step)
    m.box(cx, cy, z0 + h - 0.014, sx + 0.016, sy + 0.016, 0.014, "tarred_light", bevel=0.003)


def wattle_box(m, cx, cy, z0, sx, sy, h):
    """Wattle and daub: a daubed core with woven bands and corner posts."""
    m.box(cx, cy, z0, sx, sy, h, "daub", bevel=0.006)
    for z in [z0 + h * f for f in (0.25, 0.5, 0.75)]:
        m.box(cx, cy, z, sx + 0.008, sy + 0.008, 0.014, "wattle", bevel=0.003)
    for sxn in (-1, 1):
        for syn in (-1, 1):
            post(m, cx + sxn * sx / 2, cy + syn * sy / 2, z0, h + 0.02, r=0.014, mat="tarred")


def sod_roof(m, cx, cy, z0, sx, sy, h, axis="x", fill="tarred", tufts=True):
    """A turf roof: sod over birch bark on rafters, a ridge pole and board ends."""
    m.gable(cx, cy, z0, sx, sy, h, "sod", axis=axis, fill=fill, overhang=0.015)
    if axis == "x":
        m.beam((cx - sx / 2, cy, z0 + h), (cx + sx / 2, cy, z0 + h), 0.026, 0.014, "tarred_light")
        run = [(cx + (i / 6 - 0.5) * sx * 0.9, cy) for i in range(7)]
        for sgn in (-1, 1):
            m.beam((cx - sx / 2, cy + sgn * sy / 2, z0), (cx + sx / 2, cy + sgn * sy / 2, z0), 0.014, 0.012, "tarred")
    else:
        m.beam((cx, cy - sy / 2, z0 + h), (cx, cy + sy / 2, z0 + h), 0.026, 0.014, "tarred_light")
        run = [(cx, cy + (i / 6 - 0.5) * sy * 0.9) for i in range(7)]
        for sgn in (-1, 1):
            m.beam((cx + sgn * sx / 2, cy - sy / 2, z0), (cx + sgn * sx / 2, cy + sy / 2, z0), 0.014, 0.012, "tarred")
    # courses of sod laid like shingles, each a little darker at its lower edge
    half = (sy if axis == "x" else sx) / 2
    length = sx if axis == "x" else sy
    for k in range(1, max(2, int(h / 0.055))):
        f = k / max(2, int(h / 0.055))
        for sgn in (-1, 1):
            off = sgn * half * (1 - f)
            z = z0 + h * f
            if axis == "x":
                m.beam((cx - length / 2 + 0.02, cy + off, z), (cx + length / 2 - 0.02, cy + off, z), 0.022, 0.011, "sod_dark")
            else:
                m.beam((cx + off, cy - length / 2 + 0.02, z), (cx + off, cy + length / 2 - 0.02, z), 0.022, 0.011, "sod_dark")
    if tufts:
        for i, (x, y) in enumerate(run):
            m.ball(x, y, z0 + h * 0.97, 0.03 + 0.008 * (i % 2), "sod_dark", sz=0.5, seg=6, rings=3)


def thatch_roof(m, cx, cy, z0, sx, sy, h, axis="x", fill="tarred"):
    m.gable(cx, cy, z0, sx, sy, h, "thatch_dark", axis=axis, fill=fill, overhang=0.015)
    if axis == "x":
        m.beam((cx - sx / 2, cy, z0 + h), (cx + sx / 2, cy, z0 + h), 0.03, 0.016, "thatch")
    else:
        m.beam((cx, cy - sy / 2, z0 + h), (cx, cy + sy / 2, z0 + h), 0.03, 0.016, "thatch")


def plank_door(m, x, y, z, w=0.09, h=0.15, facing="front"):
    """A heavy plank door under a carved lintel, with a stone step."""
    def bx(dx, dz, sw, sd, sh, mat):
        if facing == "front":
            m.box(x + dx, y, z + dz, sw, sd, sh, mat)
        else:
            m.box(x, y + dx, z + dz, sd, sw, sh, mat)
    bx(0, 0, w, 0.016, h, "timber")
    bx(0, 0, 0.005, 0.02, h, "dark")
    for s in (-1, 1):
        bx(s * (w * 0.5 + 0.012), 0, 0.022, 0.024, h + 0.014, "tarred_light")
    bx(0, h, w + 0.06, 0.028, 0.02, "tarred_light")
    bx(0, -0.006, w + 0.07, 0.05, 0.01, "stone")


def smoke_hole(m, x, y, z, s=1.0):
    """A louvred smoke opening on the ridge."""
    m.box(x, y, z, 0.1 * s, 0.07 * s, 0.03 * s, "tarred")
    m.gable(x, y, z + 0.03 * s, 0.12 * s, 0.09 * s, 0.035 * s, "tarred_light", axis="x", fill="dark", overhang=0.01)


def finial(m, x, y, z, s=1.0, axis="x", sign=1):
    """A carved gable-end beam crossing with a beast's head: the mark of a great house."""
    d = sign
    if axis == "x":
        for k in (-1, 1):
            m.beam((x - d * 0.0, y + k * 0.05 * s, z), (x + d * 0.045 * s, y + k * 0.015 * s, z + 0.09 * s), 0.014 * s, 0.012 * s, "tarred_light")
        m.ball(x + d * 0.045 * s, y, z + 0.1 * s, 0.018 * s, "gold", sz=1.1, seg=6, rings=4)
    else:
        for k in (-1, 1):
            m.beam((x + k * 0.05 * s, y, z), (x + k * 0.015 * s, y + d * 0.045 * s, z + 0.09 * s), 0.014 * s, 0.012 * s, "tarred_light")
        m.ball(x, y + d * 0.045 * s, z + 0.1 * s, 0.018 * s, "gold", sz=1.1, seg=6, rings=4)


def fence(m, x0, y0, x1, y1, z=0.012, h=0.08, mat="tarred_light"):
    """A wattle fence: posts and woven rails."""
    length = math.hypot(x1 - x0, y1 - y0)
    n = max(1, int(length / 0.12))
    for i in range(n + 1):
        t = i / n
        post(m, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z, h, r=0.008, mat="tarred", n=5)
    for hz in (0.35, 0.7):
        m.beam((x0, y0, z + h * hz), (x1, y1, z + h * hz), 0.01, 0.01, "wattle")


def sheep(m, x, y, rot=0.0, wool=1.0, s=1.8):
    """A sheep: a woolly body (bare daub-grey when shorn), a dark head and four legs. s scales it."""
    c, sn = math.cos(rot), math.sin(rot)
    r = 0.028 * s * (0.74 + 0.26 * wool)
    m.ball(x, y, 0.036 * s, r, "sheep" if wool > 0.3 else "daub", sz=0.8, seg=7, rings=4)
    if wool > 0.7:
        m.ball(x - c * 0.01 * s, y - sn * 0.01 * s, 0.05 * s, r * 0.8, "sheep", sz=0.7, seg=6, rings=3)
    m.ball(x + c * 0.034 * s, y + sn * 0.034 * s, 0.044 * s, 0.012 * s, "sheep_dark", seg=5, rings=3)
    for dx, dy in ((0.012, 0.01), (0.012, -0.01), (-0.012, 0.01), (-0.012, -0.01)):
        px, py = x + (dx * c - dy * sn) * s, y + (dx * sn + dy * c) * s
        rod(m, (px, py, 0.0), (px, py, 0.02 * s), 0.004 * s, "sheep_dark", n=4)


def cattle(m, x, y, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    m.box(x, y, 0.03, 0.09, 0.04, 0.045, "cow", rot=rot, bevel=0.01)
    m.box(x + c * 0.058, y + s * 0.058, 0.045, 0.034, 0.028, 0.03, "cow", rot=rot, bevel=0.006)
    for dx, dy in ((0.03, 0.014), (0.03, -0.014), (-0.03, 0.014), (-0.03, -0.014)):
        px, py = x + dx * c - dy * s, y + dx * s + dy * c
        rod(m, (px, py, 0.0), (px, py, 0.034), 0.006, "tarred", n=4)


def barrel(m, x, y, z=0.0, s=1.0, mat="tarred_light"):
    m.lathe(x, y, [(z, 0.03 * s), (z + 0.025 * s, 0.038 * s), (z + 0.055 * s, 0.038 * s), (z + 0.08 * s, 0.03 * s)], mat, n=8)


def stone_ring(m, x, y, r=0.07, z=0.0, n=8, mat="soapstone"):
    for i in range(n):
        a = i * TAU / n
        m.ball(x + math.cos(a) * r, y + math.sin(a) * r, z + 0.012, 0.018, mat, sz=0.7, seg=5, rings=3)


def runestone(m, x, y, z=0.0, h=0.2, w=0.075, rot=0.0):
    """An upright stone cut with a serpent band of runes."""
    m.box(x, y, z, w, 0.04, h, "rune", rot=rot, bevel=0.012)
    m.box(x, y, z + h - 0.01, w * 0.75, 0.034, 0.03, "rune", rot=rot, bevel=0.012)
    c, s = math.cos(rot), math.sin(rot)
    for i in range(5):
        zz = z + 0.035 + i * h * 0.15
        m.box(x + s * 0.0, y - c * 0.021, zz, w * 0.55, 0.004, 0.012, "rust", rot=rot)
    m.box(x - 0.0, y, z - 0.006, w + 0.05, 0.08, 0.014, "stone_dark", rot=rot, bevel=0.005)


def hull(m, length, beam, depth, mat="tarred_light", strake="plank", cx=0.0, cy=0.0, z0=0.0, bow=-1):
    """A clinker-built boat-shaped hull, stem and stern rising. Long axis is Y, bow toward -Y when bow=-1.

    Built from cross-sections so the sheer line curves up at both ends; strakes are drawn as bands.
    """
    secs = 9
    rings = []
    for i in range(secs):
        t = i / (secs - 1)
        u = (t - 0.5) * 2  # -1 (bow) .. 1 (stern)
        w = beam / 2 * max(0.05, math.cos(u * 1.25) ** 0.7)
        rise = 0.35 * depth * abs(u) ** 2.4  # sheer lifts at the ends
        top = z0 + depth * 0.62 + rise
        keel = z0 + depth * 0.12 * (1 - abs(u) ** 1.6)
        y = cy + (-length / 2 + t * length) * (1 if bow < 0 else -1)
        rings.append([(0.0, y, keel), (cx + w * 0.7, y, keel + (top - keel) * 0.35), (cx + w, y, top), (cx - w, y, top), (cx - w * 0.7, y, keel + (top - keel) * 0.35)])
    n = 5
    verts = [v for r in rings for v in r]
    faces = []
    for k in range(secs - 1):
        for i in range(n):
            j = (i + 1) % n
            if i == 2:
                continue  # open deck
            faces.append((k * n + i, (k + 1) * n + i, (k + 1) * n + j, k * n + j))
    faces.append(tuple(range(n)))
    faces.append(tuple(reversed(range((secs - 1) * n, secs * n))))
    m._add(verts, faces, mat)
    # strake line along each side at the waterline and under the gunwale
    for sgn in (-1, 1):
        pts = []
        for k in range(secs):
            r = rings[k]
            pts.append((sgn * abs(r[2][0] - cx) * 1.0 + cx, r[0][1], r[2][2]))
        for a, b in zip(pts, pts[1:]):
            m.beam((a[0], a[1], a[2] - 0.002), (b[0], b[1], b[2] - 0.002), 0.008, 0.008, strake)
    return rings


def run(builders):
    """Export builders by name: those after `--` on the command line, or all."""
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    for name, fn in builders.items():
        if wanted and name not in wanted:
            continue
        m = fn()
        m.name = name
        path = m.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
