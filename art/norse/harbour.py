"""The Norse harbour: the jetty (dock role). Water side is +Y; the jetty reaches past the footprint.

Run: blender -b -P art/norse/harbour.py
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, barrel, post, rod, run, sack  # noqa: E402


def jetty():
    """A timber jetty on driven piles, a boat-landing of stones and a trading shed with a drying rack of fish; ships lie at its end."""
    m = Model("dock")
    rnd = random.Random(21)
    m.box(0, -0.2, 0, 2.94, 2.5, G, "paving", bevel=0.004)
    # shore edge: a revetment of big stones along the back
    x = -1.48
    while x < 1.46:
        w = min(rnd.uniform(0.2, 0.3), 1.48 - x)
        m.box(x + w / 2, 1.38, -0.04, w - 0.01, 0.2, 0.09, rnd.choice(("stone_dark", "stone")), bevel=0.03)
        x += w
    y0, y1 = 1.44, 2.16
    for i in range(13):
        y = y0 + (i + 0.5) * (y1 - y0) / 13
        m.plain_box(0, y, 0.05, 0.84, (y1 - y0) / 13 - 0.006, 0.018, "plank" if i % 3 else "timber_light")
    for sx in (-1, 1):
        m.beam((sx * 0.38, y0, 0.03), (sx * 0.38, y1, 0.03), 0.035, 0.022, "tarred_light")
        for y in (1.62, 1.88, 2.12):
            rod(m, (sx * 0.42, y, -0.32), (sx * 0.42, y, 0.14), 0.028, "tarred", n=7)
    # trading shed
    stave_box(m, -0.7, -0.5, G, 1.3, 0.9, 0.26)
    sod_roof(m, -0.7, -0.5, G + 0.26, 1.42, 1.04, 0.24, axis="x")
    plank_door(m, -0.9, -0.5 - 0.454, G, w=0.18, h=0.2)
    # fish drying rack and a landing stack of cargo
    for x in (0.4, 1.3):
        post(m, x, 0.4, G, 0.3, r=0.014)
    m.beam((0.4, 0.4, 0.28), (1.3, 0.4, 0.28), 0.014, 0.012, "tarred_light")
    for i in range(9):
        m.beam((0.46 + i * 0.1, 0.4, 0.27), (0.46 + i * 0.1, 0.4, 0.16), 0.016, 0.012, "fish")
    for i in range(4):
        barrel(m, 0.9 + i * 0.13, 0.95, G, 1.2)
    for i in range(3):
        sack(m, -0.2 + i * 0.12, 0.9)
    # bollards
    for x in (-1.2, -0.6, 0.6, 1.2):
        rod(m, (x, 1.4, 0.05), (x, 1.4, 0.15), 0.03, "tarred_light", n=7)
    return m


BUILDERS = {"dock": jetty}

if __name__ == "__main__":
    run(BUILDERS)
