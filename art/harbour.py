"""The river harbour for Viriato: the dock and the merchant ship, exported as .glb into public/models.

Run: blender -b -P art/harbour.py            (both)
     blender -b -P art/harbour.py -- ship    (only the named one)
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common  # noqa: E402
from common import Model  # noqa: E402
from build_all import OUT, amphora, arched_window, door, sack, slab, walls, window  # noqa: E402
from batch3_civic import crate  # noqa: E402
from batch3_farms import rod  # noqa: E402

common.PALETTE.setdefault("plank", "#cdab72")

Z = 0.014
FACES = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]


def dock():
    """A river dock: a tiled storehouse and harbour office behind a paved yard, a stone quay along
    the back with a timber jetty reaching out over the water, and a derrick to swing cargo aboard.
    The water side is +Y."""
    m = Model("dock")
    rnd = random.Random(11)
    slab(m, 2.94, 2.94, Z, "paving")

    # the quay: a stone wall standing in the water, capped with dressed blocks
    m.plain_box(0, 1.43, -0.3, 2.96, 0.14, 0.33, "stone_dark")
    x = -1.48
    while x < 1.46:
        w = min(rnd.uniform(0.2, 0.3), 1.48 - x)
        m.box(x + w / 2, 1.41, 0.02, w - 0.012, 0.18, 0.045, rnd.choice(("stone_light", "stone")), bevel=0.008)
        x += w

    # the jetty, out to where a ship lies alongside
    y0, y1 = 1.44, 2.16
    for i in range(13):
        y = y0 + (i + 0.5) * (y1 - y0) / 13
        m.plain_box(0, y, 0.05, 0.84, (y1 - y0) / 13 - 0.006, 0.018, "plank" if i % 3 else "timber_light")
    for sx in (-1, 1):
        m.beam((sx * 0.38, y0, 0.03), (sx * 0.38, y1, 0.03), 0.035, 0.022, "timber")
        for y in (1.62, 1.88, 2.12):
            rod(m, (sx * 0.42, y, -0.32), (sx * 0.42, y, 0.13), 0.028, "timber", n=7)
    # bollards along the edge of the quay
    for x in (-1.2, -0.62, 0.62, 1.2):
        rod(m, (x, 1.4, 0.06), (x, 1.4, 0.15), 0.032, "timber", n=8, r1=0.026)
        m.ball(x, 1.4, 0.155, 0.032, "timber_light", sz=0.5, seg=8, rings=4)

    # the storehouse
    cx, cy, sx, sy = -0.68, -0.42, 1.34, 1.42
    m.box(cx, cy, Z, sx + 0.06, sy + 0.06, 0.035, "stone")
    walls(m, cx, cy, Z + 0.035, sx, sy, 0.46, mat="plaster_warm", dado="red", dado_h=0.11)
    m.gable(cx, cy, Z + 0.495, sx + 0.14, sy + 0.14, 0.3, "terracotta", axis="y", fill="plaster_warm")
    door(m, cx, cy - sy / 2 - 0.002, Z + 0.035, w=0.24, h=0.3)
    door(m, cx + sx / 2 + 0.002, cy + 0.3, Z + 0.035, w=0.26, h=0.3, facing="side")
    for dx in (-0.4, 0.4):
        window(m, cx + dx, cy - sy / 2 - 0.002, Z + 0.28, w=0.07, h=0.09, shutters=False)
    window(m, cx + sx / 2 + 0.002, cy - 0.35, Z + 0.27, w=0.07, h=0.09, facing="side", shutters=False)

    # the harbour office
    ox, oy, ow, od = 0.86, -0.82, 0.86, 0.7
    m.box(ox, oy, Z, ow + 0.05, od + 0.05, 0.03, "stone")
    walls(m, ox, oy, Z + 0.03, ow, od, 0.34, mat="plaster", dado="blue", dado_h=0.09)
    m.hip(ox, oy, Z + 0.37, ow + 0.12, od + 0.12, 0.2, "terracotta", ridge=0.26, axis="x")
    door(m, ox - 0.17, oy - od / 2 - 0.002, Z + 0.03, w=0.12, h=0.22)
    arched_window(m, ox + 0.2, oy - od / 2 - 0.002, Z + 0.15)

    # the derrick: two spars leaning out over the quay, stayed back to a post, with a load slung from it
    px, py, top = 0.86, 1.12, (0.86, 1.52, 0.9)
    for sx_ in (-1, 1):
        rod(m, (px + sx_ * 0.32, py, Z), top, 0.034, "timber", n=7, r1=0.024)
    rod(m, (px - 0.2, py + 0.15, 0.34), (px + 0.2, py + 0.15, 0.34), 0.018, "timber_light")
    rod(m, (px, py - 0.42, Z), (px, py - 0.42, 0.2), 0.03, "timber", n=7)
    m.beam((px, py - 0.42, 0.19), top, 0.012, 0.008, "linen")
    m.beam((px, top[1], 0.4), top, 0.01, 0.008, "linen")
    m.ball(top[0], top[1], top[2], 0.04, "bronze", seg=8, rings=4)
    crate(m, px, top[1], 0.27, s=0.15)
    rod(m, (px - 0.1, py - 0.42, 0.14), (px + 0.1, py - 0.42, 0.14), 0.04, "timber_light", n=8)

    # cargo waiting on the quay
    for i in range(5):
        for j in range(2):
            amphora(m, -1.3 + i * 0.11, 0.72 + j * 0.12, Z, s=1.15)
    for i in range(4):
        amphora(m, -1.24 + i * 0.11, 0.78, Z + 0.12, s=1.15)
    for (x, y, s, r) in ((-0.5, 0.9, 0.16, 0.2), (-0.31, 0.96, 0.14, -0.3), (-0.42, 0.72, 0.13, 0.7), (0.2, 0.62, 0.15, 0.1)):
        crate(m, x, y, Z, s=s, rot=r)
    crate(m, -0.43, 0.92, Z + 0.128, s=0.11, rot=0.5)
    for (x, y) in ((0.36, 0.9), (0.44, 0.84), (0.36, 0.8), (1.28, 0.5), (1.22, 0.58)):
        sack(m, x, y, Z)
    sack(m, 0.39, 0.85, Z + 0.055)
    for i in range(3):
        rod(m, (1.0, 0.02 + i * 0.1, Z + 0.045), (1.36, 0.02 + i * 0.1, Z + 0.045), 0.045, "timber_light", n=8)
    rod(m, (1.0, 0.07, Z + 0.12), (1.36, 0.07, Z + 0.12), 0.045, "timber_light", n=8)
    return m


def _loft(m, sections, mat_side, mat_deck):
    """A hull through cross-sections (y, half width, gunwale height, keel depth), bow first."""
    def ring(y, w, top, keel):
        return [(0.0, y, keel), (w * 0.72, y, keel * 0.45), (w, y, top * 0.45), (w * 0.96, y, top),
                (-w * 0.96, y, top), (-w, y, top * 0.45), (-w * 0.72, y, keel * 0.45)]

    rings = [ring(*s) for s in sections]
    n = len(rings[0])
    verts = [v for r in rings for v in r]
    sides, decks = [], []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            face = (k * n + i, (k + 1) * n + i, (k + 1) * n + j, k * n + j)
            (decks if i == 3 else sides).append(face)
    ends = [tuple(range(n)), tuple(reversed(range((len(rings) - 1) * n, len(rings) * n)))]
    m._add(verts, sides + ends, mat_side)
    m._add(list(verts), decks, mat_deck)


def ship():
    """A broad-bellied merchant ship: planked hull, one mast with a striped square sail, a curved
    stern post, steering oars, and jars and bales on deck. The waterline is z = 0; the bow is -Y."""
    m = Model("ship")
    hull = [(-0.68, 0.015, 0.17, 0.03), (-0.55, 0.1, 0.125, -0.03), (-0.34, 0.18, 0.095, -0.06),
            (0.0, 0.2, 0.085, -0.07), (0.32, 0.18, 0.095, -0.06), (0.54, 0.11, 0.135, -0.025), (0.66, 0.03, 0.19, 0.03)]
    _loft(m, hull, "timber", "plank")
    # a painted strake and the rubbing rail along each side
    for k in range(len(hull) - 1):
        (y0, w0, t0, _), (y1, w1, t1, _) = hull[k], hull[k + 1]
        for sx in (-1, 1):
            m.beam((sx * w0 * 1.0, y0, t0 * 0.62), (sx * w1 * 1.0, y1, t1 * 0.62), 0.012, 0.024, "red")
            m.beam((sx * w0 * 0.97, y0, t0), (sx * w1 * 0.97, y1, t1), 0.018, 0.016, "timber_light")

    # the stern post curling forward, and the stem at the bow
    curl = [(0.66, 0.18), (0.72, 0.27), (0.71, 0.36), (0.65, 0.4), (0.6, 0.37)]
    for (y0, z0), (y1, z1) in zip(curl, curl[1:]):
        rod(m, (0, y0, z0), (0, y1, z1), 0.022, "timber_light", n=7, r1=0.016)
    rod(m, (0, -0.66, 0.13), (0, -0.74, 0.27), 0.022, "timber_light", n=7, r1=0.014)
    for sx in (-1, 1):
        rod(m, (sx * 0.14, 0.38, 0.17), (sx * 0.21, 0.62, -0.08), 0.01, "timber_light")
        m.plain_box(sx * 0.215, 0.64, -0.12, 0.012, 0.08, 0.09, "plank")
    # a little cabin aft
    m.box(0, 0.4, 0.088, 0.18, 0.16, 0.09, "timber_light", bevel=0.006)
    m.gable(0, 0.4, 0.178, 0.22, 0.2, 0.055, "terracotta", axis="y", fill="timber")

    # mast, yard and stays
    rod(m, (0, -0.06, 0.06), (0, -0.06, 0.86), 0.02, "timber", n=8, r1=0.012)
    rod(m, (-0.34, -0.08, 0.72), (0.34, -0.08, 0.72), 0.012, "timber_light", n=6)
    for p in ((0, -0.7, 0.2), (0, 0.66, 0.2), (-0.19, 0.02, 0.09), (0.19, 0.02, 0.09)):
        m.beam((0, -0.06, 0.84), p, 0.005, 0.005, "dark")

    # the sail, bellied out ahead of the mast, in broad stripes
    cols, rows = 8, 5

    def cloth(u, v, back):
        x = (u - 0.5) * 0.62 * (0.9 + 0.1 * v)
        z = 0.3 + v * 0.41
        y = -0.1 - math.sin(u * math.pi) * (0.11 - 0.05 * v) + (0.006 if back else 0.0)
        return (x, y, z)

    for i in range(cols):
        u0, u1 = i / cols, (i + 1) / cols
        for j in range(rows):
            v0, v1 = j / rows, (j + 1) / rows
            verts = [cloth(u, v, b) for b in (False, True) for (u, v) in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
            m._add(verts, FACES, "red" if i in (1, 2, 5, 6) else "linen")
    for sx in (-1, 1):
        m.beam((sx * 0.28, -0.1, 0.3), (sx * 0.17, 0.2, 0.1), 0.005, 0.005, "dark")

    # cargo
    for i in range(3):
        for j in range(3):
            amphora(m, -0.09 + i * 0.09, -0.42 + j * 0.085, 0.07, s=0.95)
    for (x, y) in ((-0.1, 0.1), (-0.02, 0.16), (-0.09, 0.2)):
        sack(m, x, y, 0.075)
    crate(m, 0.09, 0.14, 0.085, s=0.1, rot=0.2)
    return m


BUILDERS = [dock, ship]

if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for builder in BUILDERS:
        if wanted and builder.__name__ not in wanted:
            continue
        model = builder()
        path = model.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
