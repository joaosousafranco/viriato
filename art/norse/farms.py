"""Norse farms and rural works: well, barley field and its crop stages, storehouse, store barn, byre,
sheepfold and its fleece stages, bee yard and its flower stages, fishing hut, timber camp, bog-iron
pit and soapstone quarry.

Run: blender -b -P art/norse/farms.py [-- farm farm_crop2 ...]
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, sheet, TAU, basket, cattle, fence, firepit, hull, planks, post, rod, run, sack, sheep, woodpile  # noqa: E402
import common  # noqa: E402

for _n, _h in (("shoot", "#7fb23f"), ("stubble", "#b89a55"), ("blossom", "#f7e3ea"), ("unripe", "#b9d455")):
    common.PALETTE.setdefault(_n, _h)
common.WOBBLE.setdefault("shoot", 0.008)


def well():
    """A dry-stone well with a sweep: a counterweighted pole and bucket."""
    m = Model("well")
    m.frustum(0, 0, 0, 0.34, 0.32, 0.016, "stone_dark", n=10)
    m.frustum(0, 0, 0.016, 0.17, 0.16, 0.14, "stone", n=9)
    m.frustum(0, 0, 0.15, 0.12, 0.12, 0.012, "water", n=9)
    m.frustum(0, 0, 0.156, 0.18, 0.17, 0.02, "stone_light", n=9)
    post(m, 0.24, 0.0, 0.016, 0.34, r=0.018)
    m.beam((0.24, -0.22, 0.34), (0.24, 0.3, 0.38), 0.022, 0.02, "tarred_light")
    m.beam((0.24, 0.0, 0.36), (-0.02, 0.0, 0.12), 0.006, 0.006, "linen")
    m.lathe(-0.02, 0.0, [(0.1, 0.02), (0.13, 0.026), (0.16, 0.022)], "tarred", n=7)
    m.ball(0.24, 0.3, 0.37, 0.034, "stone", sz=0.8, seg=6, rings=3)
    return m


def storehouse(m, cx, cy, sx, sy, posts_h=0.13, wall_h=0.2, roof_h=0.16, grain=True):
    """A raised stave store on stone-footed posts, a ladder, and a sod roof."""
    nx, ny = int(sx / 0.22) + 1, int(sy / 0.22) + 1
    for i in range(nx + 1):
        for j in range(ny + 1):
            x = cx - sx / 2 + 0.03 + i * (sx - 0.06) / nx
            y = cy - sy / 2 + 0.03 + j * (sy - 0.06) / ny
            m.ball(x, y, G + 0.02, 0.028, "stone", sz=0.7, seg=6, rings=3)
            post(m, x, y, G + 0.02, posts_h, r=0.013)
    for i in range(nx + 1):
        x = cx - sx / 2 + 0.03 + i * (sx - 0.06) / nx
        m.beam((x, cy - sy / 2 + 0.03, G + posts_h), (x, cy + sy / 2 - 0.03, G + posts_h), 0.02, 0.016, "tarred_light")
    stave_box(m, cx, cy, G + posts_h + 0.016, sx, sy, wall_h)
    sod_roof(m, cx, cy, G + posts_h + 0.016 + wall_h, sx + 0.1, sy + 0.14, roof_h, axis="x")
    # ladder and door above the posts
    plank_door(m, cx - sx * 0.2, cy - sy / 2 - 0.004, G + posts_h + 0.016, w=0.1, h=0.14)
    for k in (-1, 1):
        m.beam((cx - sx * 0.2 + k * 0.035, cy - sy / 2 - 0.16, G), (cx - sx * 0.2 + k * 0.035, cy - sy / 2 - 0.02, G + posts_h + 0.02), 0.008, 0.008, "tarred")
    for r in range(4):
        m.beam((cx - sx * 0.2 - 0.04, cy - sy / 2 - 0.15 + r * 0.03, G + 0.025 + r * 0.035), (cx - sx * 0.2 + 0.04, cy - sy / 2 - 0.15 + r * 0.03, G + 0.025 + r * 0.035), 0.008, 0.008, "tarred_light")


def granary():
    """The storehouse: a big raised store, sacks and barrels at its foot."""
    m = Model("granary")
    m.box(0, 0, 0, 2.9, 2.9, G, "soil_light", bevel=0.004)
    storehouse(m, 0.0, 0.1, 1.9, 1.2, posts_h=0.2, wall_h=0.34, roof_h=0.3)
    for i in range(4):
        sack(m, -1.1 + i * 0.12, -0.9)
    for i in range(3):
        barrel(m, 0.9 + i * 0.12, -0.95, G)
    m.box(1.0, 1.0, G, 0.4, 0.4, 0.2, "hay", bevel=0.02)
    woodpile(m, -1.0, 1.0, n=5)
    return m


def warehouse():
    """The store barn: a long stave barn with wide double doors, hay and casks under the eaves."""
    m = Model("warehouse")
    m.box(0, 0, 0, 2.9, 2.9, G, "soil_light", bevel=0.004)
    stave_box(m, 0.0, 0.2, G, 2.0, 1.1, 0.38)
    sod_roof(m, 0.0, 0.2, G + 0.38, 2.14, 1.28, 0.34, axis="x")
    for sgn in (-1, 1):
        finial(m, sgn * 1.06, 0.2, G + 0.38 + 0.2, s=1.4, axis="x", sign=sgn)
    plank_door(m, 0.0, 0.2 - 0.554, G, w=0.4, h=0.3)
    for x in (-0.6, 0.6):
        plank_door(m, x, 0.2 - 0.554, G, w=0.14, h=0.24)
    for i in range(5):
        barrel(m, -1.0 + i * 0.14, -0.7, G, 1.2)
    for i in range(4):
        sack(m, 0.7 + i * 0.12, -0.75)
    m.box(1.1, -0.9, G, 0.5, 0.35, 0.18, "hay", bevel=0.02)
    return m


def pigfarm():
    """The byre: a long cattle house with a turf roof, a fenced yard with cows and a haystack."""
    m = Model("pigfarm")
    m.box(0, 0, 0, 2.9, 2.9, G, "soil", bevel=0.004)
    stave_box(m, 0.0, 0.8, G, 2.1, 0.7, 0.26)
    sod_roof(m, 0.0, 0.8, G + 0.26, 2.22, 0.86, 0.24, axis="x")
    plank_door(m, -0.5, 0.8 - 0.354, G, w=0.2, h=0.2)
    plank_door(m, 0.5, 0.8 - 0.354, G, w=0.2, h=0.2)
    fence(m, -1.3, -1.3, 1.3, -1.3, h=0.12)
    fence(m, -1.3, -1.3, -1.3, 0.35, h=0.12)
    fence(m, 1.3, -1.3, 1.3, 0.35, h=0.12)
    fence(m, -1.3, 0.35, -0.2, 0.35, h=0.12)
    fence(m, 0.2, 0.35, 1.3, 0.35, h=0.12)
    for i, (x, y, r) in enumerate(((-0.7, -0.5, 0.4), (-0.1, -0.8, 2.5), (0.6, -0.4, 1.0), (0.9, -0.9, 3.5), (-0.9, -1.0, 0.1))):
        cattle(m, x, y, r)
    m.box(-0.2, -0.2, G, 0.36, 0.1, 0.07, "tarred_light")
    m.lathe(1.0, 0.1, [(G, 0.2), (0.12, 0.22), (0.25, 0.14), (0.34, 0.02)], "hay", n=12)
    return m


def sheepfold():
    """The sheepfold: a wattle pen, a turf shelter and a hay rack; the fleece itself is drawn by its crop stage."""
    m = Model("olivegrove")
    m.box(0, 0, 0, 2.9, 2.9, G, "sod_dark", bevel=0.004)
    fence(m, -1.4, -1.4, 1.4, -1.4, h=0.1)
    fence(m, -1.4, -1.4, -1.4, 1.4, h=0.1)
    fence(m, 1.4, -1.4, 1.4, 1.4, h=0.1)
    fence(m, -1.4, 1.4, 1.4, 1.4, h=0.1)
    stave_box(m, -0.8, 1.0, G, 0.9, 0.55, 0.2)
    sod_roof(m, -0.8, 1.0, G + 0.2, 1.0, 0.66, 0.2, axis="x")
    plank_door(m, -0.8, 1.0 - 0.279, G, w=0.14, h=0.15)
    # hay rack and trough
    m.box(0.9, 1.0, G, 0.5, 0.1, 0.13, "tarred_light")
    m.box(0.9, 1.0, G + 0.13, 0.5, 0.18, 0.02, "hay")
    m.box(0.8, 0.5, G, 0.5, 0.08, 0.04, "tarred")
    # a shearing bench
    m.box(0.3, -1.1, G, 0.3, 0.14, 0.07, "tarred_light")
    return m


def fleece_crop(stage):
    """Sheep shorn, in short fleece, in full fleece, and full fleece with the shearers at work."""
    m = Model("olivegrove_crop%d" % stage)
    rnd = random.Random(31)
    wool = (0.0, 0.45, 0.85, 1.0)[stage]
    spots = [(-0.9, -0.5), (-0.2, -0.9), (0.5, -0.4), (1.0, -0.9), (-0.5, 0.1), (0.2, 0.1), (0.9, 0.1), (-1.1, -1.1), (0.0, -0.4), (0.6, 0.55)]
    for i, (x, y) in enumerate(spots):
        sheep(m, x, y, rot=rnd.uniform(0, TAU), wool=wool if stage < 3 or i % 3 else 0.2, s=3.0)
    if stage == 3:
        for i in range(3):
            m.ball(0.3 + i * 0.07, -1.1, 0.1 + i * 0.01, 0.06, "sheep", sz=0.5, seg=6, rings=3)
    if stage == 0:
        for i in range(3):
            sack(m, 0.2 + i * 0.12, -1.2)
    return m


def bee_rows():
    return [(-1.2 + i * 0.5, -1.35, 1.35) for i in range(5)]


def beeyard():
    """The bee yard: skeps of coiled straw on timber stands in a fenced yard, a smoker shed; flowers come in the crop stages."""
    m = Model("vineyard")
    m.box(0, 0, 0, 2.9, 2.9, G, "sod_dark", bevel=0.004)
    fence(m, -1.4, -1.4, 1.4, -1.4, h=0.1)
    fence(m, -1.4, -1.4, -1.4, 1.4, h=0.1)
    fence(m, 1.4, -1.4, 1.4, 1.4, h=0.1)
    fence(m, -1.4, 1.4, 1.4, 1.4, h=0.1)
    for i in range(6):
        x = -1.1 + i * 0.44
        m.box(x, 1.1, G, 0.3, 0.14, 0.1, "tarred_light")
        m.lathe(x, 1.1, [(G + 0.1, 0.07), (G + 0.15, 0.085), (G + 0.22, 0.06), (G + 0.28, 0.02)], "thatch", n=10)
        m.ball(x, 1.1 - 0.06, G + 0.15, 0.012, "dark", seg=4, rings=2)
    stave_box(m, 0.7, 0.2, G, 0.5, 0.4, 0.15)
    sod_roof(m, 0.7, 0.2, G + 0.15, 0.6, 0.5, 0.14, axis="x", tufts=False)
    barrel(m, 1.1, -0.2, G, 1.4)
    return m


def flower_crop(stage):
    """Heather and clover beds beside the skeps: cut stalks, shoots, pale flower, then full bloom busy with bees."""
    m = Model("vineyard_crop%d" % stage)
    rnd = random.Random(33)
    mats = (("stubble", 0.014, 0.0), ("shoot", 0.04, 0.0), ("green", 0.07, 0.35), ("green", 0.09, 1.0))[stage]
    for i in range(5):
        y = -1.1 + i * 0.4
        m.box(0, y, G, 2.5, 0.2, mats[1], mats[0], bevel=min(0.02, mats[1] * 0.4))
        n = int(mats[2] * 18)
        for k in range(n):
            x = -1.2 + (k + rnd.random()) * 2.4 / max(1, n)
            m.ball(x, y + rnd.uniform(-0.07, 0.07), G + mats[1] + 0.01, 0.026, ("purple", "tunic_yellow", "blossom")[(i + k) % 3], seg=5, rings=3)
    if stage == 3:
        for k in range(14):
            m.ball(rnd.uniform(-1.2, 1.2), rnd.uniform(-1.2, 0.8), 0.14 + rnd.random() * 0.1, 0.009, "tunic_yellow", seg=4, rings=2)
        for i in range(3):
            m.lathe(-0.6 + i * 0.1, 0.25, [(G, 0.04), (G + 0.04, 0.04)], "mead", n=8)
    return m


def fishery():
    """A fishing hut at the shore: drying racks of cod, nets on poles, a small boat hauled up."""
    m = Model("fishery")
    m.box(0, 0, 0, 1.9, 1.9, G, "soil_light", bevel=0.004)
    stave_box(m, -0.3, -0.3, G, 0.7, 0.5, 0.2)
    sod_roof(m, -0.3, -0.3, G + 0.2, 0.8, 0.62, 0.2, axis="x")
    plank_door(m, -0.5, -0.3 - 0.254, G, w=0.1, h=0.15)
    # drying rack
    for x in (0.1, 0.9):
        post(m, x, 0.35, G, 0.3, r=0.014)
    m.beam((0.1, 0.35, 0.28), (0.9, 0.35, 0.28), 0.014, 0.012, "tarred_light")
    for i in range(8):
        x = 0.16 + i * 0.1
        m.beam((x, 0.35, 0.27), (x, 0.35, 0.16), 0.016, 0.012, "fish")
    # nets drying
    for x in (-0.6, -0.1):
        post(m, x, 0.4, G, 0.3, r=0.012)
    m.beam((-0.6, 0.4, 0.3), (-0.1, 0.4, 0.3), 0.01, 0.01, "tarred_light")
    sheet(m, (-0.6, 0.4, 0.3), (-0.1, 0.4, 0.3), (-0.12, 0.4, 0.12), (-0.58, 0.4, 0.12), "linen")
    # a small boat on trestles
    hull(m, 0.6, 0.2, 0.12, cx=0.55, cy=-0.5, z0=G + 0.04)
    for dy in (-0.15, 0.15):
        m.box(0.55, -0.5 + dy, G, 0.14, 0.03, 0.04, "tarred_light")
    barrel(m, 0.9, -0.8, G)
    return m


def lumberyard():
    """A timber camp: stacked logs, a sawing trestle, a hut of poles and bark, a felling axe in a stump."""
    m = Model("lumberyard")
    m.box(0, 0, 0, 1.9, 1.9, G, "soil", bevel=0.004)
    for row in range(3):
        for i in range(5 - row):
            x = -0.5 + (i + row * 0.5) * 0.15
            rod(m, (x, 0.5, G + 0.04 + row * 0.07), (x + 0.0, 0.5 + 0.6, G + 0.04 + row * 0.07), 0.04, "timber_light", n=7)
    # trestle with a log
    for s in (-1, 1):
        m.beam((0.5 + s * 0.15, -0.1, G), (0.5, -0.1, 0.15), 0.02, 0.02, "tarred_light")
    rod(m, (0.2, -0.1, 0.19), (0.85, -0.1, 0.19), 0.045, "timber", n=7)
    # a pole-and-bark hut
    m.gable(-0.5, -0.5, G, 0.6, 0.45, 0.28, "hide_dark", axis="x", fill="dark", overhang=0.01)
    for sx in (-1, 1):
        post(m, -0.5 + sx * 0.3, -0.72, G, 0.04, r=0.01)
    m.lathe(0.55, -0.55, [(G, 0.06), (0.06, 0.055), (0.1, 0.04)], "timber", n=8)
    m.beam((0.55, -0.55, 0.1), (0.6, -0.55, 0.2), 0.008, 0.008, "tarred")
    m.beam((0.6, -0.55, 0.2), (0.66, -0.55, 0.19), 0.03, 0.014, "iron")
    for i in range(4):
        rod(m, (-0.9, -0.15 - i * 0.07, G + 0.03), (-0.3, -0.18 - i * 0.07, G + 0.03), 0.028, "timber", n=7)
    return m


def mine():
    """A bog-iron pit: a flooded dig with heaps of rust-red ore, a clay bloomery furnace with a glow, charcoal stack."""
    m = Model("mine")
    m.box(0, 0, 0, 1.9, 1.9, G, "soil", bevel=0.004)
    m.frustum(-0.2, 0.3, G, 0.5, 0.42, 0.01, "mud", n=14)
    m.frustum(-0.2, 0.3, G + 0.01, 0.4, 0.36, 0.006, "water", n=14)
    for i, (x, y, s) in enumerate(((0.45, 0.45, 1), (0.6, 0.2, 0.7), (0.2, 0.75, 0.8))):
        m.lathe(x, y, [(G, 0.12 * s), (G + 0.05 * s, 0.1 * s), (G + 0.1 * s, 0.03 * s)], "rust", n=8)
    # the bloomery: a clay shaft furnace with bellows and a glow at the tuyere
    m.lathe(-0.5, -0.5, [(G, 0.15), (G + 0.12, 0.12), (G + 0.26, 0.07), (G + 0.3, 0.05)], "clay", n=10)
    m.ball(-0.5, -0.5 - 0.1, G + 0.06, 0.03, "glow", sz=0.7, seg=6, rings=3)
    m.box(-0.5, -0.78, G, 0.14, 0.18, 0.05, "hide_dark", bevel=0.01)
    m.lathe(0.3, -0.55, [(G, 0.2), (G + 0.12, 0.2), (G + 0.2, 0.1), (G + 0.24, 0.02)], "char", n=10)
    for i in range(3):
        m.box(-0.1 + i * 0.1, -0.2, G, 0.07, 0.04, 0.04, "iron", rot=i * 0.4)
    return m


def claypit():
    """A soapstone quarry: a cut face of grey rock, blocks and bowls half-roughed, a lean-to for the cutters."""
    m = Model("claypit")
    m.box(0, 0, 0, 1.9, 1.9, G, "stone_dark", bevel=0.004)
    for i, (x, y, w, h) in enumerate(((0.0, 0.62, 1.4, 0.38), (-0.5, 0.45, 0.7, 0.28), (0.55, 0.5, 0.7, 0.3), (0.2, 0.3, 0.5, 0.18))):
        m.box(x, y, G, w, 0.4, h, "soapstone" if i % 2 else "soapstone_dark", bevel=0.04)
    for i, (x, y, r) in enumerate(((-0.5, -0.1, 0.2), (-0.3, -0.3, 0.8), (0.1, -0.2, 0.5), (0.5, -0.4, 1.2))):
        m.box(x, y, G, 0.18, 0.14, 0.1, "soapstone", rot=r, bevel=0.015)
    for i in range(3):
        m.frustum(0.6 + i * 0.12, -0.6, G, 0.05, 0.045, 0.05, "soapstone_dark", n=8)
        m.frustum(0.6 + i * 0.12, -0.6, G + 0.04, 0.034, 0.032, 0.012, "dark", n=8)
    for sx in (-1, 1):
        post(m, -0.7 + sx * 0.25, -0.5, G, 0.26, r=0.013)
    sheet(m, (-0.97, -0.3, 0.26), (-0.43, -0.3, 0.26), (-0.43, -0.78, 0.15), (-0.97, -0.78, 0.15), "hide_dark")
    m.beam((0.35, 0.05, 0.02), (0.55, 0.1, 0.17), 0.012, 0.012, "iron")
    return m


def farm_crop(stage):
    """Barley: stubble and drying racks of sheaves, green shoots, tall green, then gold bearded ears."""
    m = Model("farm_crop%d" % stage)
    rnd = random.Random(8)
    width, height, mat = ((0.1, 0.012, "stubble"), (0.06, 0.035, "shoot"), (0.1, 0.09, "green"), (0.12, 0.12, "wheat"))[stage]
    for i in range(13):
        y = -1.3 + i * 0.2
        length = 2.6 if i < 8 else 1.5
        cx = 0.0 if i < 8 else -0.55
        m.box(cx, y, G, length, width, height, mat, bevel=min(0.03, height * 0.3))
        if stage == 3:
            m.box(cx, y, G + height, length, width * 0.5, 0.02, "stubble", bevel=0.006)
        if stage == 0 and i % 3 == 0:
            n = 5 if i < 8 else 3
            for k in range(n):
                x = cx - length / 2 + (k + 0.5) * length / n + rnd.uniform(-0.08, 0.08)
                m.lathe(x, y + 0.1, [(G, 0.04), (0.08, 0.025), (0.15, 0.04), (0.18, 0.02)], "hay", n=8)
    if stage == 0:
        # hesje: poles with sheaves hung to dry
        for x in (-1.1, -0.2, 0.7):
            m.beam((x, -1.45, 0.17), (x + 0.6, -1.45, 0.17), 0.012, 0.012, "tarred_light")
            post(m, x, -1.45, G, 0.17, r=0.01)
            post(m, x + 0.6, -1.45, G, 0.17, r=0.01)
            for k in range(5):
                m.lathe(x + 0.08 + k * 0.11, -1.45, [(0.07, 0.03), (0.12, 0.035), (0.17, 0.02)], "hay", n=7)
    return m


def rubble():
    """What a fallen Norse building leaves: charred posts, sod and a scatter of stones."""
    m = Model("rubble")
    m.box(0, 0, 0, 0.84, 0.84, 0.012, "soil", bevel=0.004)
    rnd = random.Random(5)
    for i in range(10):
        m.box(rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0.012, rnd.uniform(0.08, 0.18), rnd.uniform(0.06, 0.12), rnd.uniform(0.03, 0.08), "stone" if i % 2 else "sod_dark", rot=rnd.uniform(0, 3), bevel=0.01)
    for i in range(5):
        post(m, rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0.012, rnd.uniform(0.06, 0.2), r=0.014, mat="char")
    for i in range(3):
        m.beam((rnd.uniform(-0.3, 0.0), rnd.uniform(-0.3, 0.3), 0.04), (rnd.uniform(0.0, 0.3), rnd.uniform(-0.3, 0.3), 0.03), 0.03, 0.02, "char")
    return m


BUILDERS = {
    "well": well, "granary": granary, "warehouse": warehouse, "pigfarm": pigfarm, "olivegrove": sheepfold,
    "vineyard": beeyard, "fishery": fishery, "lumberyard": lumberyard, "mine": mine, "claypit": claypit, "rubble": rubble,
    **{"farm_crop%d" % n: (lambda n=n: farm_crop(n)) for n in range(4)},
    **{"olivegrove_crop%d" % n: (lambda n=n: fleece_crop(n)) for n in range(4)},
    **{"vineyard_crop%d" % n: (lambda n=n: flower_crop(n)) for n in range(4)},
}


def farm():
    """The barley farm: bare ground, a farmstead with a barn and a drying rack, a wattle fence round the field."""
    m = Model("farm")
    m.box(0, 0, 0, 2.9, 2.9, G, "soil", bevel=0.004)
    stave_box(m, 0.9, 0.95, G, 0.8, 0.6, 0.22)
    sod_roof(m, 0.9, 0.95, G + 0.22, 0.9, 0.74, 0.22, axis="x")
    plank_door(m, 0.7, 0.95 - 0.304, G, w=0.11, h=0.16)
    smoke_hole(m, 1.0, 0.95, G + 0.43)
    m.box(0.3, 1.05, G, 0.3, 0.4, 0.14, "hay", bevel=0.02)
    for i in range(4):
        sack(m, 1.15 + i * 0.1, 0.45)
    m.lathe(1.2, -0.2, [(G, 0.24), (G + 0.01, 0.235)], "paving", n=16)
    for i in range(12):
        t = -1.42 + i * 0.258
        for (x, y) in ((t, -1.42), (t, 1.42), (-1.42, t), (1.42, t)):
            post(m, x, y, G, 0.12, r=0.011)
    for z in (0.06, 0.1):
        for (x, y, sx, sy) in ((0, -1.42, 2.84, 0.012), (0, 1.42, 2.84, 0.012), (-1.42, 0, 0.012, 2.84), (1.42, 0, 0.012, 2.84)):
            m.box(x, y, z, sx, sy, 0.014, "wattle")
    return m


BUILDERS["farm"] = farm

if __name__ == "__main__":
    run(BUILDERS)
