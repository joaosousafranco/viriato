"""Norse workshops and trade: smithy, loom house, mead brewery, stone carver, silversmith, comb-maker,
wright, market, trading post.

Run: blender -b -P art/norse/crafts.py [-- smithy ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, TAU, barrel, basket, firepit, hull, post, rod, run, sack, sheet, woodpile  # noqa: E402


def base(size, mat="soil_light"):
    m = Model("x")
    m.box(0, 0, 0, size, size, G, mat, bevel=0.004)
    return m


def smithy():
    """The smithy: an open-sided forge shed with a glowing hearth, anvil on a stump, bellows, quench trough, ore and iron stacked."""
    m = base(1.9, "soil")
    stave_box(m, 0.0, 0.35, G, 1.3, 0.8, 0.26)
    sod_roof(m, 0.0, 0.35, G + 0.26, 1.42, 0.94, 0.24, axis="x")
    plank_door(m, -0.4, 0.35 - 0.404, G, w=0.2, h=0.2)
    # the forge chimney: a stone stack with a glow at its foot, smoke hole above
    m.frustum(0.45, 0.35, G, 0.14, 0.11, 0.4, "stone_dark", n=8)
    m.box(0.45, 0.35 - 0.12, G + 0.06, 0.12, 0.02, 0.07, "dark")
    m.ball(0.45, 0.35 - 0.131, G + 0.09, 0.03, "glow", sz=0.5, seg=6, rings=3)
    # outside: anvil on a log, quench trough, charcoal and bars
    rod(m, (-0.2, -0.5, G), (-0.2, -0.5, 0.12), 0.07, "timber", n=8)
    m.box(-0.2, -0.5, 0.12, 0.14, 0.05, 0.05, "iron", bevel=0.01)
    m.box(-0.2, -0.5, 0.17, 0.05, 0.04, 0.025, "iron")
    m.box(0.35, -0.55, G, 0.34, 0.14, 0.09, "tarred_light")
    m.box(0.35, -0.55, 0.08, 0.3, 0.1, 0.012, "water")
    m.lathe(0.8, -0.35, [(G, 0.16), (G + 0.1, 0.16), (G + 0.18, 0.08), (G + 0.22, 0.02)], "char", n=10)
    for i in range(4):
        m.box(-0.65, -0.5 + i * 0.015, G + i * 0.014, 0.28, 0.025, 0.012, "iron", rot=0.05 * i)
    return m


def loom_house():
    """The loom house: a timber hall with an open front where a warp-weighted loom stands, wool bales and cloth lengths hung out."""
    m = base(1.9)
    stave_box(m, 0.0, 0.4, G, 1.4, 0.7, 0.26)
    sod_roof(m, 0.0, 0.4, G + 0.26, 1.52, 0.84, 0.22, axis="x")
    plank_door(m, -0.5, 0.4 - 0.354, G, w=0.14, h=0.18)
    # a warp-weighted loom: two uprights, a beam and hanging loom weights
    for sx in (-1, 1):
        rod(m, (0.15 + sx * 0.28, -0.35, G), (0.15 + sx * 0.28 - 0.02, -0.15, 0.46), 0.02, "tarred_light", n=6)
    rod(m, (-0.15, -0.15, 0.46), (0.43, -0.15, 0.46), 0.018, "tarred_light", n=6)
    sheet(m, (-0.13, -0.17, 0.44), (0.41, -0.17, 0.44), (0.41, -0.2, 0.2), (-0.13, -0.2, 0.2), "sail_red")
    for i in range(8):
        m.ball(-0.1 + i * 0.07, -0.2, 0.17, 0.016, "soapstone", sz=1.3, seg=5, rings=3)
    for i in range(3):
        m.ball(0.9 + i * 0.1, -0.55, G + 0.04, 0.06, "sheep", sz=0.7, seg=6, rings=4)
    for i in range(3):
        sheet(m, (-0.9 + i * 0.16, -0.75, 0.3), (-0.8 + i * 0.16, -0.75, 0.3), (-0.8 + i * 0.16, -0.75, 0.1), (-0.9 + i * 0.16, -0.75, 0.1), ("sail", "sail_red", "blue")[i])
    return m


def mead_brewery():
    """The mead brewery: a hall with a honey vat and a row of casks, drinking horns on a rack."""
    m = base(1.9)
    stave_box(m, 0.0, 0.4, G, 1.3, 0.7, 0.26)
    sod_roof(m, 0.0, 0.4, G + 0.26, 1.42, 0.84, 0.22, axis="x")
    plank_door(m, -0.4, 0.4 - 0.354, G, w=0.14, h=0.18)
    m.lathe(0.5, -0.4, [(G, 0.13), (G + 0.08, 0.17), (G + 0.2, 0.17), (G + 0.26, 0.13)], "tarred_light", n=10)
    m.frustum(0.5, -0.4, G + 0.26, 0.11, 0.11, 0.012, "mead", n=10)
    for i in range(5):
        barrel(m, -0.7 + i * 0.16, -0.5, G, 1.5)
    for i in range(3):
        barrel(m, -0.62 + i * 0.16, -0.5, G + 0.12, 1.5)
    firepit(m, 0.0, -0.55)
    return m


def stone_carver():
    """The stone carver: a yard of grey blocks, soapstone bowls and lamps in rows, a bench and a lean-to."""
    m = base(1.9, "stone_dark")
    for sx in (-1, 1):
        post(m, sx * 0.65, 0.45, G, 0.28, r=0.015)
    m.gable(0.0, 0.5, G + 0.28, 1.5, 0.7, 0.18, "thatch_dark", axis="x", fill="tarred", overhang=0.01)
    m.box(0.0, 0.5, G, 1.2, 0.3, 0.14, "tarred_light")
    for i in range(6):
        m.frustum(-0.5 + i * 0.2, 0.5, G + 0.14, 0.06, 0.055, 0.05, "soapstone", n=8)
        m.frustum(-0.5 + i * 0.2, 0.5, G + 0.185, 0.04, 0.038, 0.012, "dark", n=8)
    for i, (x, y, r) in enumerate(((-0.6, -0.5, 0.2), (-0.2, -0.55, 0.8), (0.3, -0.45, 0.5), (0.7, -0.6, 1.2))):
        m.box(x, y, G, 0.26, 0.2, 0.12, "soapstone" if i % 2 else "soapstone_dark", rot=r, bevel=0.02)
    for i in range(4):
        m.frustum(-0.2 + i * 0.12, -0.15, G, 0.04, 0.036, 0.04, "soapstone", n=8)
    return m


def silversmith():
    """The silversmith: a small snug hall with a bright forge, a workbench and a locked chest; brooches on a board."""
    m = base(1.9)
    stave_box(m, 0.0, 0.35, G, 1.2, 0.7, 0.26)
    sod_roof(m, 0.0, 0.35, G + 0.26, 1.32, 0.84, 0.22, axis="x")
    finial(m, -0.66, 0.35, G + 0.26 + 0.12, s=1.0, axis="x", sign=-1)
    finial(m, 0.66, 0.35, G + 0.26 + 0.12, s=1.0, axis="x", sign=1)
    plank_door(m, -0.3, 0.35 - 0.354, G, w=0.12, h=0.18)
    m.box(0.3, 0.35 - 0.356, G + 0.12, 0.2, 0.014, 0.1, "dark")
    m.ball(0.3, 0.35 - 0.36, G + 0.17, 0.03, "glow", sz=0.5, seg=6, rings=3)
    m.box(0.4, -0.45, G, 0.5, 0.2, 0.14, "tarred_light")
    m.box(0.55, -0.45, G + 0.14, 0.16, 0.12, 0.1, "dark")
    m.box(0.55, -0.45, G + 0.14, 0.17, 0.13, 0.014, "iron")
    for i in range(5):
        m.ball(0.2 + i * 0.05, -0.45, G + 0.16, 0.014, "gold" if i % 2 else "iron", sz=0.5, seg=5, rings=3)
    firepit(m, -0.5, -0.5)
    return m


def comb_maker():
    """The comb-maker: a bench in a lean-to shed, antler tines and combs on a rack."""
    m = base(0.9)
    stave_box(m, 0.0, 0.14, G, 0.6, 0.38, 0.15)
    sod_roof(m, 0.0, 0.14, G + 0.15, 0.7, 0.5, 0.14, axis="x", tufts=False)
    plank_door(m, -0.15, 0.14 - 0.194, G, w=0.08, h=0.11)
    m.box(0.15, -0.28, G, 0.3, 0.1, 0.08, "tarred_light")
    for i in range(5):
        m.box(0.06 + i * 0.05, -0.28, G + 0.08, 0.03, 0.04, 0.012, "daub")
    for i in range(3):
        m.beam((-0.3 + i * 0.05, -0.3, G), (-0.25 + i * 0.05, -0.3, G + 0.12), 0.01, 0.01, "daub")
    return m


def wright():
    """The wright (repairs): a timber yard with a boat-rib frame on stocks, adzes, planks stacked and a steam box."""
    m = base(0.9, "soil")
    for i in range(4):
        m.box(-0.0, -0.25, G + 0.1 + i * 0.012, 0.6 - i * 0.02, 0.016, 0.012, "plank")
    for i in range(5):
        x = -0.24 + i * 0.12
        rod(m, (x, -0.25, G + 0.02), (x - 0.02 * (i % 2), -0.22, G + 0.18), 0.01, "tarred_light", n=5)
        rod(m, (x, -0.25, G + 0.02), (x - 0.02 * (i % 2), -0.28, G + 0.18), 0.01, "tarred_light", n=5)
    for i in range(5):
        m.box(0.0, 0.25 + 0.0, G + i * 0.02, 0.5, 0.1, 0.018, "plank", rot=0.05 * i)
    m.box(-0.32, 0.25, G, 0.18, 0.2, 0.12, "dark")
    m.beam((0.3, 0.3, G + 0.01), (0.34, 0.3, G + 0.08), 0.016, 0.014, "iron")
    return m


def market():
    """The market: a paved square of stalls under hide awnings, with baskets, fish, cloth and furs."""
    m = base(1.9, "paving")
    stalls = ((-0.55, 0.45, "sail_red", ("hay", "fish")), (0.5, 0.45, "linen", ("sail", "sail_red")), (-0.55, -0.45, "hide", ("fur", "hide_dark")), (0.5, -0.45, "blue", ("mead", "soapstone")))
    for x, y, awn, goods in stalls:
        for dx in (-1, 1):
            post(m, x + dx * 0.3, y + 0.17, G, 0.3, r=0.012)
            post(m, x + dx * 0.3, y - 0.17, G, 0.25, r=0.012)
        sheet(m, (x - 0.34, y + 0.19, 0.32), (x + 0.34, y + 0.19, 0.32), (x + 0.34, y - 0.2, 0.26), (x - 0.34, y - 0.2, 0.26), awn, t=0.008)
        m.box(x, y, G, 0.56, 0.24, 0.1, "tarred_light")
        for i in range(4):
            m.ball(x - 0.2 + i * 0.13, y, G + 0.12, 0.04, goods[i % 2], sz=0.6, seg=6, rings=3)
    m.lathe(0.0, 0.0, [(G, 0.1), (G + 0.05, 0.09)], "stone", n=10)
    barrel(m, 0.0, 0.05, G)
    return m


def tradepost():
    """The trading post: a hall of the merchants with scales hung at the door, bales and chests, a timber-fenced yard."""
    m = base(2.9)
    stave_box(m, -0.2, 0.75, G, 1.5, 0.8, 0.3)
    sod_roof(m, -0.2, 0.75, G + 0.3, 1.64, 0.96, 0.26, axis="x")
    for sgn in (-1, 1):
        finial(m, -0.2 + sgn * 0.84, 0.75, G + 0.3 + 0.14, s=1.3, axis="x", sign=sgn)
    plank_door(m, -0.2, 0.75 - 0.404, G, w=0.16, h=0.22)
    # balance scales on a post
    post(m, 0.7, -0.4, G, 0.3, r=0.014)
    m.beam((0.55, -0.4, 0.3), (0.85, -0.4, 0.3), 0.01, 0.01, "iron")
    for dx in (0.55, 0.85):
        m.beam((dx, -0.4, 0.3), (dx, -0.4, 0.22), 0.003, 0.003, "linen")
        m.frustum(dx, -0.4, 0.2, 0.035, 0.03, 0.02, "iron", n=8)
    for i, (x, y) in enumerate(((-0.9, -0.6), (-0.65, -0.55), (-0.8, -0.4))):
        m.ball(x, y, G + 0.06, 0.1, ("sail", "sail_red", "fur")[i], sz=0.7, seg=7, rings=4)
    for i in range(3):
        m.box(0.0 + i * 0.22, -0.65, G, 0.18, 0.12, 0.1, "tarred_light", rot=0.1 * i, bevel=0.01)
        m.box(0.0 + i * 0.22, -0.65, G + 0.1, 0.19, 0.13, 0.012, "iron", rot=0.1 * i)
    for i in range(4):
        barrel(m, 1.1, 0.4 + i * 0.12, G, 1.4)
    fence(m, -1.4, -1.0, 1.4, -1.0, h=0.1)
    return m


BUILDERS = {"smithy": smithy, "oilpress": loom_house, "winery": mead_brewery, "pottery": stone_carver, "carpenter": silversmith,
            "barber": comb_maker, "engineer": wright, "market": market, "tradepost": tradepost}

if __name__ == "__main__":
    run(BUILDERS)
