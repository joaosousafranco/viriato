"""What marks a god's place in the town: a banner for each shrine and temple, a garland for a festival, a blighted field.

The banner is two pieces so the game can tint the cloth in the god's colour: `banner` (the pole, a plinth and a
brazier bowl) and `banner_cloth` (white cloth, tinted per god in `src/render/godsView.ts`). The flame in the bowl
is drawn by the game, so that it can go out when the god is angry.

Run: blender -b -P art/gods.py                 (all)
     blender -b -P art/gods.py -- garland      (only the named ones)
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common  # noqa: E402
from common import Model  # noqa: E402
from build_all import OUT, sheet  # noqa: E402

for _name, _hex in (("bloom", "#f2d34c"), ("dead", "#6e5a3a"), ("scorch", "#2e2a25")):
    common.PALETTE.setdefault(_name, _hex)

Z = 0.014
POLE = 0.8
BOWL = (0.11, 0.0, 0.12)  # where the flame stands, in the banner's own frame (the game reads the same numbers)


def banner():
    """A plinth, a tall pole with a crossbar and a bronze finial, and a small bronze bowl for the flame."""
    m = Model("banner")
    m.box(0, 0, Z, 0.12, 0.12, 0.05, "stone_light", bevel=0.01)
    m.lathe(0, 0, [(Z + 0.05, 0.022), (Z + 0.07, 0.014), (Z + POLE, 0.011)], "timber", n=8)
    m.box(0, 0, Z + POLE - 0.07, 0.3, 0.016, 0.016, "timber_light")
    m.ball(0, 0, Z + POLE + 0.02, 0.022, "bronze", seg=8, rings=5)
    for sx in (-0.15, 0.15):
        m.ball(sx, 0, Z + POLE - 0.062, 0.013, "bronze", seg=6, rings=4)
    # the bowl on a short bronze stem, at the plinth's side
    x, y, z = BOWL
    m.lathe(x, y, [(Z, 0.026), (Z + 0.02, 0.01), (z - 0.03 + Z, 0.01), (z + Z, 0.045), (z + Z + 0.012, 0.04)], "bronze", n=8)
    m.box((x) / 2, 0, Z + 0.03, x - 0.02, 0.014, 0.014, "bronze")
    return m


def banner_cloth():
    """White cloth hung from the crossbar, swallow-tailed. The game tints it."""
    m = Model("banner_cloth")
    top = Z + POLE - 0.075
    w, h, tail = 0.13, 0.34, 0.07
    # two panels so the cloth can bow a little in the middle
    sheet(m, (-w, -0.012, top), (0.0, -0.016, top), (0.0, -0.016, top - h), (-w, -0.012, top - h + tail), "white", t=0.008)
    sheet(m, (0.0, -0.016, top), (w, -0.012, top), (w, -0.012, top - h + tail), (0.0, -0.016, top - h), "white", t=0.008)
    # a bronze band across the foot
    m.box(0, -0.016, top - h + 0.04, 0.26, 0.012, 0.014, "bronze")
    return m


def garland():
    """A swag of leaves and flowers, hung along +x from a rope that sags in the middle."""
    m = Model("garland")
    rnd = random.Random(11)
    n = 13
    length = 0.9
    for i in range(n):
        t = i / (n - 1)
        x = (t - 0.5) * length
        z = 0.34 - 0.13 * math.sin(math.pi * t)
        m.ball(x, 0, z, 0.028 + rnd.uniform(-0.004, 0.006), "green", seg=6, rings=4)
        if i % 3 == 1:
            m.ball(x, -0.02, z + 0.012, 0.015, "bloom", seg=5, rings=3)
        if i % 4 == 2:
            m.ball(x, -0.02, z - 0.012, 0.013, "red", seg=5, rings=3)
    # tassels at the two ends, and a post to hang it from at each
    for sx in (-1, 1):
        m.lathe(sx * length / 2, 0, [(0.0, 0.012), (0.01, 0.01), (0.36, 0.006)], "timber", n=6)
        m.box(sx * length / 2, -0.012, 0.25, 0.03, 0.012, 0.08, "red")
    return m


def blight():
    """A 3 by 3 field gone to dead stalks and scorched earth, drawn over a farm whose crop an angry god has taken."""
    m = Model("blight")
    rnd = random.Random(23)
    for i in range(7):
        m.box(rnd.uniform(-1.1, 1.1), rnd.uniform(-1.1, 1.1), Z, rnd.uniform(0.5, 1.1), rnd.uniform(0.4, 0.9), 0.012, "scorch", rot=rnd.uniform(0, 3.1), bevel=0.004)
    for _ in range(90):
        x, y = rnd.uniform(-1.3, 1.3), rnd.uniform(-1.3, 1.3)
        h = rnd.uniform(0.05, 0.13)
        lean = rnd.uniform(-0.04, 0.04)
        m.beam((x, y, Z), (x + lean, y + rnd.uniform(-0.03, 0.03), Z + h), 0.012, 0.012, "dead")
    return m


def curse():
    """What Bandua's wrath leaves on a gate or wall tile: a black fissure across the ground, chips of broken stone and a torn black pennant on a leaning pole at the corner."""
    m = Model("curse")
    pts = [(-0.46, -0.30), (-0.22, -0.08), (-0.04, -0.2), (0.12, 0.06), (0.3, -0.02), (0.46, 0.26)]
    for a, b in zip(pts, pts[1:]):
        m.beam((a[0], a[1], Z), (b[0], b[1], Z), 0.035, 0.012, "char")
    rnd = random.Random(31)
    for _ in range(9):
        m.box(rnd.uniform(-0.45, 0.45), rnd.uniform(-0.4, 0.4), Z, rnd.uniform(0.03, 0.07), rnd.uniform(0.03, 0.06), rnd.uniform(0.015, 0.04), "stone_dark", rot=rnd.uniform(0, 3.1), bevel=0.005)
    m.beam((0.4, -0.4, Z), (0.36, -0.4, Z + 0.62), 0.016, 0.016, "timber")
    sheet(m, (0.36, -0.4, Z + 0.6), (0.14, -0.4, Z + 0.56), (0.2, -0.4, Z + 0.43), (0.12, -0.4, Z + 0.35), "char", t=0.008)
    return m


def sickmark():
    """A quarantine pennant for a house: a pole with a yellow flag marked with a red cross, set at the house's corner."""
    m = Model("sickmark")
    m.box(0, 0, Z, 0.06, 0.06, 0.03, "stone_light", bevel=0.008)
    m.lathe(0, 0, [(Z + 0.03, 0.016), (Z + 0.8, 0.01)], "timber", n=8)
    top = Z + 0.78
    sheet(m, (0.0, 0, top), (0.26, 0, top), (0.26, 0, top - 0.2), (0.0, 0, top - 0.2), "bloom", t=0.008)
    m.box(0.13, -0.006, top - 0.17, 0.14, 0.01, 0.03, "red")
    m.box(0.13, -0.006, top - 0.14, 0.03, 0.01, 0.12, "red")
    m.ball(0, 0, top + 0.03, 0.02, "bronze", seg=6, rings=4)
    return m


BUILDERS = {"banner": banner, "banner_cloth": banner_cloth, "garland": garland, "blight": blight, "curse": curse, "sickmark": sickmark}

if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(BUILDERS)
    for name in wanted:
        path = BUILDERS[name]().export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
