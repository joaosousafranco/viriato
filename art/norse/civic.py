"""Norse civic, learning, healing, faith and play: watchman, steward's hall, Thing stead, healer, bathhouse,
rune master, saga teller, skald's hall, games field, horse-fight ground, herb garden, rune stone, picture stone,
paved yard, holy grove, hof.

Run: blender -b -P art/norse/civic.py [-- curia ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, TAU, barrel, basket, fence, finial, firepit, post, rod, run, runestone, sack, sheet, stone_ring, woodpile  # noqa: E402


def base(size, mat="soil_light"):
    m = Model("x")
    m.box(0, 0, 0, size, size, G, mat, bevel=0.004)
    return m


def banner(m, x, y, z, h=0.3, mat="sail_red"):
    post(m, x, y, z, h, r=0.011)
    sheet(m, (x, y, z + h), (x + 0.14, y, z + h - 0.02), (x + 0.12, y, z + h - 0.12), (x, y, z + h - 0.12), mat, t=0.004)
    m.ball(x, y, z + h + 0.01, 0.014, "gold", seg=5, rings=3)


def hall(m, cx, cy, sx, sy, wall_h, roof_h, door_x=None, finials=True, door_w=0.1):
    stave_box(m, cx, cy, G, sx, sy, wall_h)
    sod_roof(m, cx, cy, G + wall_h, sx + 0.1, sy + 0.14, roof_h, axis="x")
    plank_door(m, cx + (door_x if door_x is not None else -sx * 0.25), cy - sy / 2 - 0.004, G, w=door_w, h=wall_h * 0.7)
    if finials:
        for sgn in (-1, 1):
            finial(m, cx + sgn * (sx / 2 + 0.05), cy, G + wall_h + roof_h * 0.55, axis="x", sign=sgn)


def watchman():
    """The watch house: a small stave house with a lookout platform, a shield rack and a beacon basket."""
    m = base(0.9)
    stave_box(m, -0.05, 0.1, G, 0.46, 0.4, 0.17)
    sod_roof(m, -0.05, 0.1, G + 0.17, 0.56, 0.5, 0.15, axis="x", tufts=False)
    plank_door(m, -0.15, 0.1 - 0.204, G, w=0.08, h=0.12)
    for dx, dy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        post(m, 0.32 + dx * 0.05, -0.2 + dy * 0.05, G, 0.34, r=0.011)
    m.box(0.32, -0.2, 0.3, 0.17, 0.17, 0.014, "plank")
    m.lathe(0.32, -0.2, [(0.32, 0.03), (0.37, 0.045), (0.4, 0.04)], "char", n=7)
    m.ball(0.32, -0.2, 0.41, 0.025, "glow", sz=0.8, seg=5, rings=3)
    for i in range(3):
        m.ball(-0.3 + i * 0.1, -0.22, G + 0.07, 0.04, "shield_red" if i % 2 else "sail", sz=0.25, seg=7, rings=4)
    return m


def stewards_hall():
    m = base(1.9)
    hall(m, 0.0, 0.25, 1.35, 0.75, 0.27, 0.26, door_x=-0.3, door_w=0.14)
    banner(m, 0.7, -0.5, G, h=0.5)
    banner(m, -0.7, -0.5, G, h=0.5, mat="blue")
    m.box(0.0, -0.6, G, 0.5, 0.2, 0.1, "tarred_light")
    for i in range(3):
        m.ball(-0.12 + i * 0.12, -0.6, G + 0.13, 0.03, "gold", sz=0.5, seg=5, rings=3)
    return m


def thing_stead():
    """The Thing stead: a ring of standing stones round a turf law mound with the lawspeaker's rock, benches and booths."""
    m = base(2.9, "sod_dark")
    for i in range(14):
        a = i * TAU / 14
        r = 1.2
        m.box(math.cos(a) * r, math.sin(a) * r, G, 0.14, 0.1, 0.22 + 0.04 * (i % 3), "stone" if i % 2 else "stone_light", rot=a + 1.57, bevel=0.025)
    m.frustum(0.0, 0.0, G, 0.55, 0.4, 0.14, "sod", n=14)
    m.box(0.0, 0.0, G + 0.14, 0.26, 0.2, 0.1, "stone_light", bevel=0.03)
    for i, (x, y) in enumerate(((-0.6, -0.5), (0.6, -0.5), (-0.6, 0.6), (0.6, 0.6))):
        m.box(x, y, G, 0.4, 0.07, 0.07, "tarred_light", rot=0.2 * (i - 1.5))
    # booths: cloth-covered frames where the clans camp during the Thing
    for i, (x, y) in enumerate(((-1.0, -1.1), (1.0, -1.1), (-1.1, 0.6))):
        m.gable(x, y, G, 0.5, 0.36, 0.22, ("sail", "sail_red", "hide")[i], axis="x", fill="dark", overhang=0.005)
    banner(m, 1.05, 0.9, G, h=0.5)
    return m


def healer():
    """The healer's hut: wattle and thatch, bundles of herbs hung from the eaves, a cauldron on a tripod."""
    m = base(0.9)
    wattle_box(m, 0.0, 0.14, G, 0.5, 0.36, 0.14)
    thatch_roof(m, 0.0, 0.14, G + 0.14, 0.62, 0.48, 0.17, axis="x", fill="daub")
    plank_door(m, -0.1, 0.14 - 0.184, G, w=0.08, h=0.11)
    for i in range(5):
        x = 0.0 + i * 0.07
        m.lathe(x, 0.14 - 0.24, [(G + 0.1, 0.012), (G + 0.14, 0.016), (G + 0.17, 0.004)], "green" if i % 2 else "purple", n=5)
    for k in range(3):
        a = k * TAU / 3
        m.beam((0.3 + math.cos(a) * 0.06, -0.26 + math.sin(a) * 0.06, G), (0.3, -0.26, G + 0.14), 0.008, 0.008, "tarred_light")
    m.lathe(0.3, -0.26, [(G + 0.09, 0.025), (G + 0.11, 0.035), (G + 0.15, 0.03)], "iron", n=8)
    return m


def bathhouse():
    """The bathhouse: a low stone-and-turf sauna with a heating stone stack, steam from the vent, a tub and a bench."""
    m = base(1.9, "paving")
    m.box(-0.2, 0.3, G, 1.1, 0.8, 0.14, "stone_dark", bevel=0.01)
    stave_box(m, -0.2, 0.3, G + 0.14, 1.0, 0.7, 0.1)
    sod_roof(m, -0.2, 0.3, G + 0.24, 1.12, 0.84, 0.2, axis="x")
    plank_door(m, -0.5, 0.3 - 0.354, G + 0.14, w=0.1, h=0.12)
    m.frustum(0.25, 0.3, G, 0.14, 0.12, 0.42, "stone_dark", n=8)
    for i in range(4):
        m.ball(0.25 + 0.08 * math.cos(i * 1.7), 0.3 + 0.08 * math.sin(i * 1.7), 0.46, 0.04, "stone", sz=0.8, seg=6, rings=3)
    m.frustum(0.5, -0.5, G, 0.2, 0.18, 0.12, "tarred_light", n=12)
    m.frustum(0.5, -0.5, G + 0.12, 0.17, 0.17, 0.006, "water", n=12)
    m.box(-0.3, -0.5, G, 0.6, 0.12, 0.07, "tarred_light")
    woodpile(m, -0.85, -0.2, n=4)
    return m


def rune_master():
    """The rune master: a hall with a yard of rune-cut stones and boards, a carving bench."""
    m = base(1.9)
    hall(m, 0.0, 0.35, 1.2, 0.7, 0.26, 0.22, door_x=-0.3, finials=False)
    for i, (x, y, h) in enumerate(((-0.6, -0.4, 0.2), (-0.3, -0.5, 0.15), (0.0, -0.4, 0.24), (0.3, -0.5, 0.17), (0.6, -0.4, 0.2))):
        runestone(m, x, y, G, h=h, w=0.07, rot=0.1 * i)
    m.box(0.8, 0.0, G, 0.3, 0.14, 0.08, "tarred_light")
    return m


def saga_teller():
    """The saga teller's hall: a long hall with a carved high seat inside the door, benches and a hearth."""
    m = base(1.9)
    hall(m, 0.0, 0.3, 1.35, 0.8, 0.28, 0.26, door_x=-0.3, door_w=0.14)
    m.box(0.55, -0.35, G, 0.2, 0.2, 0.14, "tarred_light", bevel=0.01)
    m.box(0.55, -0.43, G + 0.14, 0.2, 0.03, 0.2, "tarred_light", bevel=0.01)
    for sx in (-1, 1):
        finial(m, 0.55 + sx * 0.09, -0.43, G + 0.31, s=0.6, axis="y", sign=1)
    for i in range(3):
        m.box(-0.5 + i * 0.35, -0.5, G, 0.3, 0.08, 0.06, "tarred_light")
    firepit(m, 0.0, -0.45)
    return m


def skalds_hall():
    m = base(2.9)
    hall(m, 0.0, 0.6, 2.0, 1.0, 0.34, 0.34, door_x=-0.4, door_w=0.16)
    # a raised stage and benches in the yard, banners either side
    m.box(0.0, -0.6, G, 0.9, 0.4, 0.07, "plank", bevel=0.01)
    m.box(0.0, -0.6, G + 0.07, 0.3, 0.14, 0.05, "tarred_light", bevel=0.01)
    for i in range(3):
        for j in range(2):
            m.box(-0.5 + j * 1.0, -1.0 + i * 0.0 - 0.0, G, 0.08, 0.5, 0.06, "tarred_light")
    banner(m, -0.75, -0.7, G, h=0.45)
    banner(m, 0.75, -0.7, G, h=0.45, mat="blue")
    return m


def games_field():
    """The games field: a rectangular field with turf banks for onlookers, goal posts and wattle fence."""
    m = base(2.9, "sod")
    m.box(0, 0, G, 1.9, 2.3, 0.01, "sod_dark", bevel=0.004)
    for sgn in (-1, 1):
        m.box(sgn * 1.2, 0.0, G, 0.4, 2.5, 0.1, "soil", bevel=0.04)
        m.box(0.0, sgn * 1.3, G, 2.4, 0.3, 0.08, "soil", bevel=0.04)
        for k in (-0.2, 0.2):
            post(m, k, sgn * 1.0, G, 0.3, r=0.014)
        m.beam((-0.2, sgn * 1.0, 0.3), (0.2, sgn * 1.0, 0.3), 0.012, 0.012, "tarred_light")
    for i in range(8):
        a = i * TAU / 8
        m.ball(math.cos(a) * 0.35, math.sin(a) * 0.5, G + 0.02, 0.012, "stone", seg=4, rings=2)
    banner(m, 1.3, 0.0, G + 0.1, h=0.4)
    return m


def horse_fight():
    """The horse-fight ground: a long oval of posts and rails, timber stands, banners."""
    m = base(4.9, "sod")
    ring = []
    for i in range(32):
        a = i * TAU / 32
        ring.append((math.cos(a) * 2.1, math.sin(a) * 1.5))
    for i, (x, y) in enumerate(ring):
        nx, ny = ring[(i + 1) % 32]
        post(m, x, y, G, 0.2, r=0.02)
        m.beam((x, y, G + 0.12), (nx, ny, G + 0.12), 0.016, 0.016, "tarred_light")
        m.beam((x, y, G + 0.17), (nx, ny, G + 0.17), 0.016, 0.016, "tarred_light")
    m.box(0.0, 0.0, G, 3.4, 2.2, 0.006, "soil", bevel=0.003)
    for sgn in (-1, 1):
        m.box(0.0, sgn * 1.95, G, 2.6, 0.4, 0.14, "tarred_light", bevel=0.01)
        m.box(0.0, sgn * 2.1, G, 2.6, 0.2, 0.3, "tarred_light", bevel=0.01)
    banner(m, 2.2, 0.0, G, h=0.6)
    banner(m, -2.2, 0.0, G, h=0.6, mat="blue")
    for x in (-0.6, 0.6):
        m.box(x, 0.2, G, 0.14, 0.06, 0.08, "cow", rot=0.4)
        m.ball(x + 0.07, 0.2, G + 0.09, 0.025, "cow", seg=5, rings=3)
    return m


def herb_garden():
    m = base(0.9, "soil")
    for i in range(3):
        for j in range(2):
            x, y = -0.25 + i * 0.25, -0.18 + j * 0.34
            m.box(x, y, G, 0.18, 0.28, 0.06, "soil_light", bevel=0.01)
            m.box(x, y, G + 0.05, 0.14, 0.24, 0.05, ("green", "purple", "green_dark")[(i + j) % 3], bevel=0.02)
    fence(m, -0.42, -0.42, 0.42, -0.42, h=0.07)
    fence(m, -0.42, 0.42, 0.42, 0.42, h=0.07)
    return m


def rune_stone():
    m = base(0.9, "sod")
    runestone(m, 0.0, 0.0, G, h=0.5, w=0.2)
    for i in range(4):
        m.ball(math.cos(i * 1.6) * 0.22, math.sin(i * 1.6) * 0.22, G + 0.015, 0.03, "stone", sz=0.6, seg=5, rings=3)
    return m


def picture_stone():
    """A tall slab cut with a ship and a serpent, the ship picked out in red."""
    m = base(1.9, "sod")
    m.box(0.0, 0.0, G, 0.8, 0.2, 0.05, "stone_dark", bevel=0.01)
    m.box(0.0, 0.0, G + 0.05, 0.6, 0.12, 0.62, "rune", bevel=0.03)
    m.box(0.0, 0.0, G + 0.67, 0.4, 0.1, 0.07, "rune", bevel=0.03)
    m.box(0.0, -0.065, G + 0.2, 0.36, 0.01, 0.025, "sail_red")
    for i in range(3):
        m.box(-0.1 + i * 0.1, -0.067, G + 0.22 + 0.0, 0.01, 0.01, 0.14, "sail_red")
    m.box(0.0, -0.065, G + 0.4, 0.4, 0.01, 0.04, "rust", rot=0.0)
    for sx in (-1, 1):
        runestone(m, sx * 0.7, -0.3, G, h=0.22, w=0.08, rot=0.2 * sx)
    return m


def paved_yard():
    m = Model("x")
    m.box(0, 0, 0, 0.9, 0.9, 0.02, "paving", bevel=0.006)
    for i in range(4):
        for j in range(4):
            m.box(-0.33 + i * 0.22, -0.33 + j * 0.22, 0.02, 0.2, 0.2, 0.006, "stone_light" if (i + j) % 2 else "stone", bevel=0.003)
    return m


def holy_grove():
    """The holy grove: a ring of old oaks round an altar stone with a ring and offerings, ribbons and a carved pole."""
    m = base(1.9, "sod_dark")
    rnd = random.Random(14)
    for i in range(9):
        a = i * TAU / 9 + 0.2
        r = 0.7 + rnd.uniform(-0.05, 0.12)
        x, y = math.cos(a) * r, math.sin(a) * r
        rod(m, (x, y, G), (x, y, 0.4), 0.05, "timber", n=7, r1=0.032)
        for k in range(3):
            m.ball(x + rnd.uniform(-0.05, 0.05), y + rnd.uniform(-0.05, 0.05), 0.45 + k * 0.1, 0.17 - k * 0.03, "green_dark" if (i + k) % 2 else "green", sz=0.8, seg=7, rings=4)
    m.box(0.0, 0.0, G, 0.34, 0.24, 0.12, "stone", bevel=0.03)
    m.box(0.0, 0.0, G + 0.12, 0.28, 0.2, 0.04, "stone_light", bevel=0.02)
    m.lathe(0.0, 0.0, [(G + 0.16, 0.05), (G + 0.17, 0.05)], "gold", n=10)
    post(m, 0.0, 0.4, G, 0.35, r=0.02, mat="tarred_light")
    m.ball(0.0, 0.4, G + 0.37, 0.028, "gold", seg=6, rings=3)
    for i in range(4):
        m.beam((0.0, 0.4, G + 0.34), (-0.2 + i * 0.13, 0.5, G + 0.12), 0.004, 0.004, ("sail_red", "linen")[i % 2])
    return m


def hof():
    """The hof: a great hall with carved gable beasts, a ring of stones before the door, an altar with an arm-ring, banners."""
    m = base(2.9)
    stave_box(m, 0.0, 0.5, G, 1.9, 1.0, 0.4)
    sod_roof(m, 0.0, 0.5, G + 0.4, 2.04, 1.16, 0.38, axis="x")
    plank_door(m, -0.3, 0.5 - 0.504, G, w=0.2, h=0.3)
    for sgn in (-1, 1):
        finial(m, sgn * 1.07, 0.5, G + 0.4 + 0.21, s=1.8, axis="x", sign=sgn)
    # a second, smaller ridge turret, as on the great halls
    m.box(0.35, 0.5, G + 0.78, 0.2, 0.2, 0.12, "tarred_light", bevel=0.01)
    m.gable(0.35, 0.5, G + 0.9, 0.26, 0.26, 0.12, "sod", axis="x", fill="tarred", overhang=0.01)
    stone_ring(m, 0.0, -0.75, r=0.5, n=12)
    m.box(0.0, -0.75, G, 0.28, 0.2, 0.1, "stone", bevel=0.03)
    m.lathe(0.0, -0.75, [(G + 0.1, 0.05), (G + 0.11, 0.05)], "gold", n=10)
    banner(m, 0.9, -0.8, G, h=0.6)
    banner(m, -0.9, -0.8, G, h=0.6, mat="blue")
    return m


BUILDERS = {"prefecture": watchman, "forum": stewards_hall, "curia": thing_stead, "clinic": healer, "baths": bathhouse,
            "school": rune_master, "library": saga_teller, "theatre": skalds_hall, "amphitheatre": games_field, "circus": horse_fight,
            "garden": herb_garden, "statue": rune_stone, "arch": picture_stone, "plaza": paved_yard, "shrine": holy_grove, "temple": hof}

if __name__ == "__main__":
    run(BUILDERS)
