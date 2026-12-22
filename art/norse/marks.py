"""What marks the gods and the army in a Norse town: the holy pole and its cloth, garlands, a blighted field,
a curse, a sickness pennant and the raven standard.

The banner frame matches Rome's (art/gods.py): the pole, a plinth and a bowl where the game draws the flame at
BOWL = (0.11, 0.0, 0.12); `banner_cloth` is white and the game tints it in the god's colour.

Run: blender -b -P art/norse/marks.py [-- banner ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, rod, run, sheet  # noqa: E402

Z = 0.014
POLE = 0.8
BOWL = (0.11, 0.0, 0.12)


def banner():
    """A carved holy pole on a cairn plinth, a crossbar with beast-head ends, and a soapstone bowl for the flame."""
    m = Model("banner")
    m.box(0, 0, Z, 0.13, 0.13, 0.05, "stone", bevel=0.015)
    rod(m, (0, 0, Z + 0.05), (0, 0, Z + POLE), 0.024, "tarred_light", n=8, r1=0.012)
    for i in range(5):  # carved bands
        m.lathe(0, 0, [(Z + 0.12 + i * 0.1, 0.02), (Z + 0.14 + i * 0.1, 0.022), (Z + 0.16 + i * 0.1, 0.02)], "rust", n=8)
    m.box(0, 0, Z + POLE - 0.07, 0.3, 0.016, 0.016, "tarred_light")
    for sx in (-0.15, 0.15):
        m.ball(sx, 0, Z + POLE - 0.062, 0.015, "gold", sz=1.2, seg=6, rings=4)
    m.ball(0, 0, Z + POLE + 0.02, 0.024, "gold", sz=1.3, seg=8, rings=5)
    x, y, z = BOWL
    m.lathe(x, y, [(Z, 0.026), (Z + 0.02, 0.01), (z - 0.03 + Z, 0.01), (z + Z, 0.045), (z + Z + 0.012, 0.04)], "soapstone", n=8)
    m.box(x / 2, 0, Z + 0.03, x - 0.02, 0.014, 0.014, "tarred_light")
    return m


def banner_cloth():
    """White cloth hung from the crossbar, swallow-tailed. The game tints it."""
    m = Model("banner_cloth")
    top = Z + POLE - 0.075
    w, h, tail = 0.13, 0.34, 0.09
    sheet(m, (-w, -0.012, top), (0.0, -0.016, top), (0.0, -0.016, top - h), (-w, -0.012, top - h + tail), "white", t=0.008)
    sheet(m, (0.0, -0.016, top), (w, -0.012, top), (w, -0.012, top - h + tail), (0.0, -0.016, top - h), "white", t=0.008)
    m.box(0, -0.016, top - h + 0.05, 0.26, 0.012, 0.014, "gold")
    return m


def garland():
    """A swag of fir and heather with red ribbons, hung along +x from a rope between two posts."""
    m = Model("garland")
    rnd = random.Random(12)
    n, length = 13, 0.9
    for i in range(n):
        t = i / (n - 1)
        x, z = (t - 0.5) * length, 0.34 - 0.13 * math.sin(math.pi * t)
        m.ball(x, 0, z, 0.028 + rnd.uniform(-0.004, 0.006), "green_dark", seg=6, rings=4)
        if i % 3 == 1:
            m.ball(x, -0.02, z + 0.012, 0.015, "purple", seg=5, rings=3)
        if i % 4 == 2:
            m.ball(x, -0.02, z - 0.012, 0.013, "red", seg=5, rings=3)
    for sx in (-1, 1):
        m.lathe(sx * length / 2, 0, [(0.0, 0.012), (0.01, 0.01), (0.36, 0.006)], "tarred_light", n=6)
        m.box(sx * length / 2, -0.012, 0.25, 0.03, 0.012, 0.08, "sail_red")
    return m


def blight():
    """A 3 by 3 field gone to dead stalks and scorched earth."""
    m = Model("blight")
    rnd = random.Random(23)
    for i in range(7):
        m.box(rnd.uniform(-1.1, 1.1), rnd.uniform(-1.1, 1.1), Z, rnd.uniform(0.5, 1.1), rnd.uniform(0.4, 0.9), 0.012, "char", rot=rnd.uniform(0, 3.1), bevel=0.004)
    for _ in range(90):
        x, y = rnd.uniform(-1.3, 1.3), rnd.uniform(-1.3, 1.3)
        m.beam((x, y, Z), (x + rnd.uniform(-0.04, 0.04), y + rnd.uniform(-0.03, 0.03), Z + rnd.uniform(0.05, 0.13)), 0.012, 0.012, "hay")
    return m


def curse():
    """A black fissure across the ground, chips of broken stone and a torn black pennant on a leaning pole."""
    m = Model("curse")
    pts = [(-0.46, -0.30), (-0.22, -0.08), (-0.04, -0.2), (0.12, 0.06), (0.3, -0.02), (0.46, 0.26)]
    for a, b in zip(pts, pts[1:]):
        m.beam((a[0], a[1], Z), (b[0], b[1], Z), 0.035, 0.012, "char")
    rnd = random.Random(31)
    for _ in range(9):
        m.box(rnd.uniform(-0.45, 0.45), rnd.uniform(-0.4, 0.4), Z, rnd.uniform(0.03, 0.07), rnd.uniform(0.03, 0.06), rnd.uniform(0.015, 0.04), "stone_dark", rot=rnd.uniform(0, 3.1), bevel=0.005)
    m.beam((0.4, -0.4, Z), (0.36, -0.4, Z + 0.62), 0.016, 0.016, "tarred_light")
    sheet(m, (0.36, -0.4, Z + 0.6), (0.14, -0.4, Z + 0.56), (0.2, -0.4, Z + 0.43), (0.12, -0.4, Z + 0.35), "char", t=0.008)
    return m


def sickmark():
    """A quarantine pennant: a pole with a yellow flag marked with a red cross."""
    m = Model("sickmark")
    m.box(0, 0, Z, 0.06, 0.06, 0.03, "stone", bevel=0.008)
    m.lathe(0, 0, [(Z + 0.03, 0.016), (Z + 0.8, 0.01)], "tarred_light", n=8)
    top = Z + 0.78
    sheet(m, (0.0, 0, top), (0.26, 0, top), (0.26, 0, top - 0.2), (0.0, 0, top - 0.2), "tunic_yellow", t=0.008)
    m.box(0.13, -0.006, top - 0.17, 0.14, 0.01, 0.03, "red")
    m.box(0.13, -0.006, top - 0.14, 0.03, 0.01, 0.12, "red")
    m.ball(0, 0, top + 0.03, 0.02, "gold", seg=6, rings=4)
    return m


def standard():
    """The raven banner: a cairn footing, a tall pole, a red swallow-tail cloth with a black raven, a carved head on top."""
    m = Model("standard")
    P = 0.95
    m.box(0, 0, Z, 0.17, 0.17, 0.05, "stone", bevel=0.02)
    m.box(0, 0, Z + 0.05, 0.1, 0.1, 0.03, "stone_dark", bevel=0.015)
    rod(m, (0, 0, Z + 0.08), (0, 0, Z + P), 0.02, "tarred_light", n=8, r1=0.01)
    top = Z + P - 0.1
    m.box(0, 0, top, 0.36, 0.016, 0.016, "tarred_light")
    w, h = 0.15, 0.4
    sheet(m, (-w, -0.012, top - 0.01), (w, -0.012, top - 0.01), (w * 0.7, -0.016, top - h), (-w * 0.7, -0.016, top - h), "sail_red", t=0.008)
    # the raven: a body, spread wings, a hooked beak
    m.ball(0, -0.022, top - 0.17, 0.03, "char", sz=0.9, seg=6, rings=4)
    for sx in (-1, 1):
        m.box(sx * 0.06, -0.022, top - 0.15, 0.09, 0.008, 0.03, "char", rot=sx * 0.35)
    m.box(0.0, -0.022, top - 0.12, 0.012, 0.008, 0.03, "char")
    m.beam((0.0, -0.022, top - 0.105), (0.03, -0.022, top - 0.115), 0.01, 0.008, "gold")
    m.ball(0, 0, Z + P + 0.03, 0.03, "gold", sz=1.2, seg=8, rings=5)
    m.ball(0, 0, Z + P + 0.07, 0.014, "gold", seg=6, rings=4)
    return m


BUILDERS = {"banner": banner, "banner_cloth": banner_cloth, "garland": garland, "blight": blight, "curse": curse, "sickmark": sickmark, "standard": standard}

if __name__ == "__main__":
    run(BUILDERS)
