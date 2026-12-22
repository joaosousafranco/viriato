"""Norse buildings that come with the sea and the great works: the boat shed (empty, one berth, both berths, a hull on
the stocks), the fish-drying rack and the Jarl's Hall in its four stages of building and finished.

Water is +Y for the boat shed (its slipway reaches past the footprint into the water).

Run: blender -b -P art/norse/works.py [-- boatshed jarlshall_stage2 ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, TAU, barrel, finial, fence, post, rod, run, sack, sheet, stone_ring, woodpile  # noqa: E402
from ships import longship  # noqa: E402


def shed(berths=0):
    m = Model("boatshed")
    m.box(0, 0, 0, 2.9, 2.9, G, "soil_light", bevel=0.004)
    # the shed: a closed back and sides for its rear two thirds and a roof over them; the front third is open posts,
    # so a ship lying in its berth shows from above
    sx, sy, yc = 1.9, 1.7, -0.5
    m.box(0, yc - sy / 2 + 0.05, G, sx, 0.1, 0.5, "dark", bevel=0.004)
    for s in (-1, 1):
        m.box(s * sx / 2, yc, G, 0.1, sy, 0.5, "dark", bevel=0.004)
        for i in range(8):
            m.plain_box(s * (sx / 2 + 0.056), yc - sy / 2 + 0.12 + i * (sy - 0.24) / 7, G, 0.012, 0.2, 0.5, "tarred" if i % 3 else "tarred_light")
    for i in range(10):
        m.plain_box(-sx / 2 + 0.15 + i * (sx - 0.3) / 9, yc - sy / 2 - 0.006, G, 0.2, 0.012, 0.5, "tarred" if i % 3 else "tarred_light")
    for s in (-1, 1):
        for k in range(5):
            y = yc - sy / 2 + 0.2 + k * (sy - 0.2) / 3.4
            post(m, s * (sx / 2 - 0.04), y, G, 0.55, r=0.03)
    for k in range(4):
        y = yc - sy / 2 + 0.15 + k * (sy - 0.3) / 3
        m.beam((-sx / 2, y, G + 0.52), (sx / 2, y, G + 0.52), 0.04, 0.035, "tarred_light")
    sod_roof(m, 0, yc, G + 0.5, sx + 0.3, sy + 0.2, 0.55, axis="y")
    for sgn in (-1, 1):
        finial(m, 0.0, yc + sgn * (sy / 2 + 0.1), G + 0.5 + 0.3, s=1.5, axis="y", sign=sgn)
    # open frame of the front third: posts and a beam, the ridge pole carried on
    for s in (-1, 1):
        for y in (0.55, 1.0):
            post(m, s * (sx / 2 - 0.04), y, G, 0.55, r=0.03)
        m.beam((s * (sx / 2 - 0.04), 0.4, G + 0.52), (s * (sx / 2 - 0.04), 1.05, G + 0.52), 0.04, 0.035, "tarred_light")
    # the slipway: two greased rails run from the shed into the water, with cross-timbers
    for s in (-0.45, 0.45):
        m.beam((s - 0.2, -0.9, G), (s - 0.2, 1.85, G), 0.04, 0.03, "tarred_light")
        m.beam((s + 0.2, -0.9, G), (s + 0.2, 1.85, G), 0.04, 0.03, "tarred_light")
    for i in range(14):
        for s in (-0.45, 0.45):
            m.plain_box(s, -0.8 + i * 0.2, G, 0.5, 0.05, 0.016, "plank")
    for i in range(berths):
        longship(m, "bare", cx=(-0.45, 0.45)[i], cy=0.25, z0=G + 0.12, s=0.9, flip=-1, shields=False)
        for k in range(3):
            m.box((-0.45, 0.45)[i], -0.2 + k * 0.45, G, 0.3, 0.1, 0.13, "tarred_light")
    return m


def stocks():
    """A hull taking shape on the stocks beside the shed: keel, stems, ribs and the first strakes."""
    m = Model("boatshed_stocks")
    x = 1.2
    for k in range(5):
        m.box(x, -1.0 + k * 0.5, 0, 0.3, 0.08, 0.16, "tarred_light")
    m.beam((x, -0.95, 0.17), (x, 0.95, 0.17), 0.05, 0.05, "timber")
    rod(m, (x, -0.95, 0.17), (x, -1.15, 0.42), 0.04, "timber", n=6, r1=0.03)
    rod(m, (x, 0.95, 0.17), (x, 1.15, 0.42), 0.04, "timber", n=6, r1=0.03)
    for i in range(9):
        y = -0.8 + i * 0.2
        w = 0.15 * math.cos((y / 1.0) * 1.3) ** 0.7
        for s in (-1, 1):
            m.beam((x, y, 0.2), (x + s * w, y, 0.34), 0.02, 0.02, "tarred_light")
    for k in range(3):
        for s in (-1, 1):
            m.beam((x + s * (0.045 + k * 0.045), -0.78, 0.21 + k * 0.045), (x + s * (0.045 + k * 0.045), 0.78, 0.21 + k * 0.045), 0.008, 0.032, "plank")
    for i in range(4):
        m.box(x + 0.35, -0.3 + i * 0.2, 0, 0.5, 0.1, 0.018 + i * 0.0, "plank", rot=0.1 * i)
    return m


def fishrack(loaded=True):
    """Rows of A-frame racks with stockfish tied in pairs by the tail."""
    m = Model("fishrack")
    m.box(0, 0, 0, 1.9, 1.9, G, "stone_dark", bevel=0.004)
    for y in (-0.6, 0.0, 0.6):
        for x in (-0.85, -0.3, 0.3, 0.85):
            m.beam((x, y - 0.1, G), (x, y, 0.42), 0.03, 0.03, "tarred_light")
            m.beam((x, y + 0.1, G), (x, y, 0.42), 0.03, 0.03, "tarred_light")
        m.beam((-0.9, y, 0.42), (0.9, y, 0.42), 0.03, 0.025, "tarred")
        if loaded:
            for i in range(14):
                x = -0.82 + i * 0.126
                for dy in (-0.022, 0.022):
                    m.beam((x, y + dy, 0.43), (x, y + dy * 1.2, 0.26), 0.032, 0.014, "fish")
    return m


def jarl(stage):
    """The Jarl's Hall: stage 1 a pegged plot with sill beams, 2 the great posts, 3 the walls and rafters, 4 the roof half laid, 5 finished."""
    name = "jarlshall" if stage == 5 else "jarlshall_stage%d" % stage
    m = Model(name)
    m.box(0, 0, 0, 4.9, 4.9, G, "soil_light", bevel=0.004)
    cx, cy, L, W, H = 0.0, 0.5, 3.6, 1.5, 0.7
    # sill beams on a footing of stones
    m.box(cx, cy, G, L + 0.1, W + 0.1, 0.05, "stone_dark", bevel=0.02)
    if stage == 1:
        for sx in (-1, 1):
            m.beam((cx + sx * L / 2, cy - W / 2, G + 0.05), (cx + sx * L / 2, cy + W / 2, G + 0.05), 0.08, 0.08, "timber")
        for sy in (-1, 1):
            m.beam((cx - L / 2, cy + sy * W / 2, G + 0.05), (cx + L / 2, cy + sy * W / 2, G + 0.05), 0.08, 0.08, "timber")
        for i in range(8):
            post(m, cx - L / 2 + 0.1 + i * (L - 0.2) / 7, cy - W / 2 - 0.1, G, 0.3, r=0.02)
        for i in range(6):
            rod(m, (-1.5, -1.5 - i * 0.07, G + 0.04), (0.6, -1.5 - i * 0.07, G + 0.04), 0.06, "timber_light", n=7)
        woodpile(m, 1.6, -1.4, n=5)
        return m
    # great posts in two rows, taller than the wall, and the tie beams
    for i in range(7):
        x = cx - L / 2 + 0.1 + i * (L - 0.2) / 6
        for sy in (-1, 1):
            post(m, x, cy + sy * (W / 2 - 0.06), G + 0.05, H + 0.1, r=0.05)
    m.beam((cx - L / 2, cy - W / 2 + 0.06, G + H), (cx + L / 2, cy - W / 2 + 0.06, G + H), 0.07, 0.06, "tarred")
    m.beam((cx - L / 2, cy + W / 2 - 0.06, G + H), (cx + L / 2, cy + W / 2 - 0.06, G + H), 0.07, 0.06, "tarred")
    for i in range(4):
        m.beam((cx - L / 2 + 0.1 + i * (L - 0.2) / 3, cy - W / 2, G + H + 0.04), (cx - L / 2 + 0.1 + i * (L - 0.2) / 3, cy + W / 2, G + H + 0.04), 0.06, 0.05, "tarred_light")
    if stage == 2:
        for i in range(5):
            rod(m, (1.2, -1.3 - i * 0.1, G + 0.04), (2.1, -1.3 - i * 0.1, G + 0.04), 0.06, "timber_light", n=7)
        m.box(-1.6, -1.4, G, 0.5, 0.4, 0.2, "plank", bevel=0.01)
        return m
    # stave walls, the front with a doorway
    stave_box(m, cx, cy, G + 0.05, L - 0.12, W - 0.12, H - 0.05)
    plank_door(m, cx - 0.9, cy - W / 2 + 0.06 - 0.004, G + 0.05, w=0.3, h=0.46)
    # rafters
    for i in range(14):
        x = cx - L / 2 + 0.1 + i * (L - 0.2) / 13
        m.beam((x, cy - W / 2 - 0.05, G + H), (x, cy, G + H + 0.62), 0.04, 0.04, "timber_light")
        m.beam((x, cy + W / 2 + 0.05, G + H), (x, cy, G + H + 0.62), 0.04, 0.04, "timber_light")
    m.beam((cx - L / 2, cy, G + H + 0.62), (cx + L / 2, cy, G + H + 0.62), 0.06, 0.05, "timber")
    if stage == 3:
        woodpile(m, 1.9, -1.2, n=5)
        for i in range(6):
            m.box(-1.5 + i * 0.14, -1.6, G, 0.5, 0.1, 0.03, "sod", rot=0.05 * i)
        return m
    if stage == 4:
        # the east half roofed, the west half still open rafters
        sod_roof(m, cx + L / 4, cy, G + H, L / 2 + 0.1, W + 0.3, 0.62, axis="x")
        for i in range(5):
            m.box(-1.6 + i * 0.16, -1.5, G, 0.5, 0.1, 0.03, "sod", rot=0.05 * i)
        return m
    sod_roof(m, cx, cy, G + H, L + 0.2, W + 0.3, 0.62, axis="x")
    for sgn in (-1, 1):
        finial(m, cx + sgn * (L / 2 + 0.1), cy, G + H + 0.34, s=2.4, axis="x", sign=sgn)
    # smoke louvres, a carved porch, banners, a ring of outbuildings' posts and a rune stone
    for k in (-0.8, 0.0, 0.8):
        smoke_hole(m, cx + k, cy, G + H + 0.61, 1.6)
    m.box(cx - 0.9, cy - W / 2 - 0.22, G, 0.8, 0.3, 0.05, "stone", bevel=0.01)
    for s in (-1, 1):
        post(m, cx - 0.9 + s * 0.35, cy - W / 2 - 0.3, G + 0.05, 0.62, r=0.04, mat="tarred_light")
    m.gable(cx - 0.9, cy - W / 2 - 0.2, G + 0.67, 0.95, 0.45, 0.22, "sod", axis="x", fill="tarred", overhang=0.02)
    for x in (-1.9, 1.9):
        post(m, x, -1.5, G, 1.1, r=0.03, mat="tarred_light")
        sheet(m, (x, -1.5, G + 1.1), (x + 0.3, -1.5, G + 1.06), (x + 0.26, -1.5, G + 0.78), (x, -1.5, G + 0.78), "sail_red" if x < 0 else "blue", t=0.006)
    runestone(m, 1.2, -1.5, G, h=0.36, w=0.14)
    stone_ring(m, -1.0, -1.7, r=0.4, n=10)
    return m


BUILDERS = {"boatshed": lambda: shed(0), "boatshed_berth1": lambda: shed(1), "boatshed_berth2": lambda: shed(2),
            "boatshed_stocks": stocks, "fishrack": lambda: fishrack(True), "fishrack_bare": lambda: fishrack(False),
            **{("jarlshall" if n == 5 else "jarlshall_stage%d" % n): (lambda n=n: jarl(n)) for n in range(1, 6)}}

if __name__ == "__main__":
    run(BUILDERS)
