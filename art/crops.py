"""The crops on Viriato's farms, one small model for each stage of the year, drawn over the farm itself.

Stage 0 just harvested, 1 sprouting or in blossom, 2 growing, 3 ripe.

Run: blender -b -P art/crops.py                 (all)
     blender -b -P art/crops.py -- farm_crop2   (only the named ones)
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
from batch3_farms import G, TAU, basket, hedge, olive_spots, orchard_spots, vine_rows  # noqa: E402

for _name, _hex in (("blossom", "#f7e3ea"), ("unripe", "#b9d455"), ("shoot", "#7fb23f"), ("cane", "#6b4a2f"),
                    ("stubble", "#b89a55")):
    common.PALETTE.setdefault(_name, _hex)
common.WOBBLE.setdefault("shoot", 0.008)

STAGES = 4


def dots(m, rnd, x, y, cz, rx, rz, mat, n, size):
    """Blossom or fruit scattered over the upper part of a crown."""
    for _ in range(n):
        a = rnd.uniform(0, TAU)
        el = rnd.uniform(0.0, 1.2)
        m.ball(x + math.cos(a) * math.cos(el) * rx, y + math.sin(a) * math.cos(el) * rx, cz + math.sin(el) * rz, size, mat,
               seg=5, rings=3)


def farm_crop(stage):
    """Wheat: stubble and stooks, green shoots, tall green corn, then gold."""
    m = Model("farm_crop%d" % stage)
    rnd = random.Random(7)
    width, height, mat = ((0.1, 0.012, "stubble"), (0.06, 0.035, "shoot"), (0.12, 0.085, "green"), (0.14, 0.12, "wheat"))[stage]
    for i in range(13):
        y = -1.3 + i * 0.2
        length = 2.6 if i < 8 else 1.5
        cx = 0.0 if i < 8 else -0.55
        m.box(cx, y, 0.014, length, width, height, mat, bevel=min(0.03, height * 0.3))
        if stage == 0 and i % 2 == 0:
            # cut sheaves stood up to dry down the field
            n = 6 if i < 8 else 3
            for k in range(n):
                x = cx - length / 2 + (k + 0.5) * length / n + rnd.uniform(-0.08, 0.08)
                m.lathe(x, y + 0.1, [(0.014, 0.05), (0.08, 0.03), (0.13, 0.045), (0.15, 0.03)], "thatch", n=8)
    return m


def orchard_crop(stage):
    """Fruit trees: picked clean with full baskets below, in blossom, small green fruit, ripe."""
    m = Model("orchard_crop%d" % stage)
    rnd = random.Random(12)
    fruits = ("red", "tunic_yellow", "purple", "red")
    for n, (x, y, k) in enumerate(orchard_spots()):
        fruit = fruits[min(3, n // 4)]
        r, flat = k["r"], k["flat"]
        cz = G + max(0.06, k["h"] - r * flat * 2) + r * flat * 0.95
        if stage == 0:
            if n % 2 == 0:
                basket(m, x + 0.17, y - 0.13, G, fruit, r=0.055)
            for _ in range(2):
                a = rnd.uniform(0, TAU)
                m.ball(x + math.cos(a) * 0.14, y + math.sin(a) * 0.14, G + 0.012, 0.02, fruit, seg=4, rings=2)
        elif stage == 1:
            dots(m, rnd, x, y, cz, r * 1.02, r * flat * 1.02, "blossom", 16, 0.03)
        elif stage == 2:
            dots(m, rnd, x, y, cz, r * 1.02, r * flat * 1.02, "unripe", 9, 0.022)
        else:
            dots(m, rnd, x, y, cz, r * 1.04, r * flat * 1.04, fruit, 12, 0.032)
    if stage == 0:
        basket(m, 0.1, -0.61, G + 0.115, "tunic_yellow", r=0.048)
        basket(m, 0.1, -0.71, G + 0.115, "red", r=0.048)
    return m


def olivegrove_crop(stage):
    """Olives: beaten down onto cloths, in pale flower, green, then black."""
    m = Model("olivegrove_crop%d" % stage)
    rnd = random.Random(24)
    for n, (x, y, s, ring) in enumerate(olive_spots()):
        if stage == 0:
            if not ring or n % 3:
                continue
            c, sn = math.cos(0.3 + n), math.sin(0.3 + n)
            hw = 0.27
            cs = [(x + (a * c - b * sn) * hw, y + (a * sn + b * c) * hw, G + 0.009) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            sheet(m, cs[0], cs[1], cs[2], cs[3], "linen", t=0.008)
            for i in range(16):
                a = rnd.uniform(0, TAU)
                d = rnd.uniform(0.07, 0.24)
                m.ball(x + math.cos(a) * d, y + math.sin(a) * d, G + 0.02, 0.013, "char" if i % 4 else "green_dark", seg=4, rings=2)
            m.beam((x + 0.26, y - 0.2, G), (x + 0.1, y - 0.06, G + 0.42), 0.009, 0.009, "timber_light")
            basket(m, x - 0.34, y + 0.12, G, "char", r=0.055)
        else:
            mat, count, size = ((None, 0, 0), ("blossom", 14, 0.024), ("unripe", 12, 0.022), ("char", 14, 0.026))[stage]
            dots(m, rnd, x, y, G + 0.27 * s, 0.215 * s, 0.14 * s, mat, count, size)
    return m


def vineyard_crop(stage):
    """Vines: pruned canes after the vintage, first leaves, full leaf, then heavy with grapes."""
    m = Model("vineyard_crop%d" % stage)
    rnd = random.Random(32)
    for n, (x0, x1, y) in enumerate(vine_rows()):
        length = x1 - x0
        if stage == 0:
            hedge(m, x0, x1, y, G + 0.13, 0.022, 0.022, "cane")
            if n % 5 == 0:
                basket(m, x0 + length * 0.5, y + 0.1, G, "purple", r=0.052)
            continue
        w, h, z = ((0, 0, 0), (0.04, 0.05, 0.11), (0.075, 0.095, 0.075), (0.08, 0.1, 0.075))[stage]
        hedge(m, x0 - 0.03, x1 + 0.03, y, G + z, w, h, "shoot" if stage == 1 else "green")
        k = max(1, int(length / 0.16))
        for i in range(k):
            x = x0 + (i + 0.5) * length / k + rnd.uniform(-0.03, 0.03)
            sd = -1 if i % 2 == 0 else 1
            if stage == 3:
                m.ball(x, y + sd * 0.045, G + 0.08, 0.032, "purple", sz=1.3, seg=5, rings=3)
            if stage >= 2 and i % 3 == 1:
                m.ball(x + 0.06, y, G + 0.155, 0.045, "green_dark", sz=0.55, seg=5, rings=3)
    if stage == 0:
        basket(m, 0.0, -0.35, G + 0.115, "purple", r=0.05)
        basket(m, 0.0, -0.45, G + 0.115, "purple", r=0.05)
    return m


if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for builder in (farm_crop, orchard_crop, olivegrove_crop, vineyard_crop):
        for stage in range(STAGES):
            name = "%s%d" % (builder.__name__, stage)
            if wanted and name not in wanted:
                continue
            path = builder(stage).export(OUT)
            print("exported", os.path.basename(path), os.path.getsize(path))
