"""Norse houses, level 0 to 8: a pegged plot, a hide camp, a pit house, a wattle hut, a timber
house, a longhouse, a longhouse with a store, a great longhouse and the hall farmstead.

Run: blender -b -P art/norse/houses.py [-- house5 ...]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, firepit, sheet, run, sack, woodpile  # noqa: E402


def house0():
    """A plot pegged out: corner stakes and cord, a sod stack, cut timber and a hearth ring."""
    m = Model("house0")
    ground(m, 0.86)
    for sx in (-1, 1):
        for sy in (-1, 1):
            post(m, sx * 0.39, sy * 0.39, 0.0, 0.14, r=0.013)
    for s in (-1, 1):
        m.beam((-0.39, s * 0.39, 0.1), (0.39, s * 0.39, 0.1), 0.006, 0.006, "linen")
        m.beam((s * 0.39, -0.39, 0.1), (s * 0.39, 0.39, 0.1), 0.006, 0.006, "linen")
    for i in range(3):
        m.box(0.16, 0.14 + i * 0.01, 0.012 + i * 0.03, 0.2 - i * 0.03, 0.14, 0.03, "sod", rot=0.1 * i, bevel=0.008)
    woodpile(m, -0.18, -0.12, rot=0.3, n=5)
    stone_ring(m, 0.05, -0.22, r=0.06)
    for i in range(3):
        rod(m, (-0.3, 0.2 + i * 0.05, 0.03), (-0.05, 0.3 + i * 0.03, 0.03), 0.014, "tarred_light", n=6)
    return m


def house1():
    """A camp: a hide lean-to on two poles, a fire, a sleeping fur and baggage."""
    m = Model("house1")
    ground(m, 0.86)
    for sx in (-1, 1):
        post(m, sx * 0.24, 0.1, 0.0, 0.32, r=0.014)
    m.beam((-0.26, 0.1, 0.32), (0.26, 0.1, 0.32), 0.016, 0.014, "tarred_light")
    for s in (-1, 1):
        rod(m, (s * 0.24, -0.2, 0.0), (s * 0.24, 0.1, 0.32), 0.008, "tarred", n=5)
    # the hide hangs from the ridge pole to the ground at the back and falls open at the front
    sheet(m, (-0.27, 0.1, 0.31), (0.27, 0.1, 0.31), (0.27, -0.26, 0.04), (-0.27, -0.26, 0.04), "hide", t=0.01)
    for sx in (-1, 1):
        sheet(m, (sx * 0.27, 0.1, 0.3), (sx * 0.27, 0.1, 0.3), (sx * 0.27, -0.26, 0.04), (sx * 0.27, 0.1, 0.04), "hide_dark", t=0.008)
    m.box(0.0, -0.0, 0.012, 0.3, 0.22, 0.012, "fur", rot=0.1)
    firepit(m, 0.04, -0.34)
    sack(m, -0.3, 0.3)
    sack(m, -0.22, 0.34)
    barrel(m, 0.28, 0.3)
    woodpile(m, 0.2, -0.05, rot=1.3, n=3)
    return m


def house2():
    """A pit house: a low timber-framed hut half sunk in the ground under a sod mound, a ladder-step door."""
    m = Model("house2")
    ground(m, 0.86)
    m.box(0, 0.02, G - 0.002, 0.7, 0.5, 0.05, "soil", bevel=0.01)
    m.box(0, 0.02, 0.04, 0.6, 0.4, 0.07, "dark", bevel=0.006)
    sod_roof(m, 0.0, 0.02, 0.1, 0.72, 0.5, 0.17, axis="x", fill="soil")
    smoke_hole(m, 0.08, 0.02, 0.26, 0.9)
    plank_door(m, -0.15, -0.205, 0.04, w=0.08, h=0.11)
    for i in range(3):
        m.box(-0.15, -0.28 - i * 0.03, 0.012 + i * 0.012, 0.1, 0.03, 0.012, "stone", bevel=0.004)
    woodpile(m, 0.3, -0.32, rot=0.1, n=3)
    barrel(m, -0.33, -0.3)
    return m


def house3():
    """A wattle-and-daub hut with a thatched roof and a smoke hole."""
    m = Model("house3")
    ground(m, 0.88)
    wattle_box(m, 0, 0.02, G, 0.62, 0.4, 0.16)
    thatch_roof(m, 0, 0.02, 0.17, 0.74, 0.54, 0.2, axis="x", fill="daub")
    plank_door(m, -0.12, -0.18, G, w=0.08, h=0.12)
    m.box(0.14, -0.182, 0.08, 0.06, 0.012, 0.05, "dark")
    smoke_hole(m, 0.0, 0.02, 0.36, 0.7)
    woodpile(m, 0.32, -0.28, rot=0.0, n=3)
    barrel(m, -0.33, -0.3)
    return m


def house4():
    """A timber house of upright staves under a sod roof, with a door and a louvred smoke vent."""
    m = Model("house4")
    ground(m, 0.9)
    stave_box(m, 0, 0.02, G, 0.7, 0.42, 0.19)
    sod_roof(m, 0, 0.02, 0.2, 0.82, 0.56, 0.2, axis="x")
    plank_door(m, -0.16, -0.19, G, w=0.09, h=0.14)
    m.box(0.16, -0.194, 0.09, 0.06, 0.012, 0.05, "dark")
    smoke_hole(m, 0.1, 0.02, 0.39)
    woodpile(m, 0.34, -0.32, n=4)
    sack(m, -0.35, -0.3)
    return m


def longhouse(m, cx, cy, length, width, wall_h, roof_h, finials=False, bays=True):
    stave_box(m, cx, cy, G, length, width, wall_h)
    sod_roof(m, cx, cy, G + wall_h, length + 0.1, width + 0.14, roof_h, axis="x")
    smoke_hole(m, cx + length * 0.12, cy, G + wall_h + roof_h - 0.005, 1.1)
    smoke_hole(m, cx - length * 0.22, cy, G + wall_h + roof_h - 0.005, 0.8)
    plank_door(m, cx - length * 0.28, cy - width / 2 - 0.004, G, w=0.095, h=0.15)
    if bays:
        for k in (-0.05, 0.28):
            m.box(cx + length * k, cy - width / 2 - 0.006, G + wall_h * 0.55, 0.06, 0.012, 0.045, "dark")
    # stave buttresses along the long wall hold the roof's weight, as at Trelleborg
    for i in range(5):
        x = cx - length / 2 + 0.06 + i * (length - 0.12) / 4
        m.beam((x, cy - width / 2 - 0.05, G), (x, cy - width / 2 - 0.01, G + wall_h), 0.016, 0.012, "tarred_light")
    if finials:
        for sgn in (-1, 1):
            finial(m, cx + sgn * (length / 2 + 0.05), cy, G + wall_h + roof_h * 0.55, s=1.0, axis="x", sign=sgn)


def house5():
    m = Model("house5")
    ground(m, 0.92)
    longhouse(m, 0, 0.04, 0.78, 0.4, 0.2, 0.2)
    woodpile(m, 0.32, -0.34, n=5)
    barrel(m, -0.36, -0.34)
    return m


def house6():
    """A longhouse with a raised store on posts and a wattle fence round a small yard."""
    m = Model("house6")
    ground(m, 0.94)
    longhouse(m, 0, 0.16, 0.78, 0.4, 0.2, 0.2)
    # a stabbur: a store on stone-footed posts keeps grain from damp and mice
    sx, sy = 0.3, -0.22
    for dx in (-1, 1):
        for dy in (-1, 1):
            m.ball(sx + dx * 0.1, sy + dy * 0.08, G + 0.02, 0.025, "stone", sz=0.7, seg=6, rings=3)
            post(m, sx + dx * 0.1, sy + dy * 0.08, G + 0.02, 0.07, r=0.012)
    stave_box(m, sx, sy, G + 0.09, 0.28, 0.22, 0.13)
    sod_roof(m, sx, sy, G + 0.22, 0.34, 0.28, 0.1, axis="y", tufts=False)
    fence(m, -0.43, -0.42, 0.0, -0.42)
    fence(m, -0.43, -0.42, -0.43, -0.05)
    woodpile(m, -0.3, -0.25, n=4)
    barrel(m, -0.15, -0.3)
    return m


def house7():
    """A chieftain's longhouse: carved gable beasts, painted door, shields on the wall, a rune stone."""
    m = Model("house7")
    ground(m, 0.94)
    longhouse(m, 0, 0.1, 0.84, 0.5, 0.22, 0.24, finials=True, bays=False)
    # painted door frame and a row of round shields along the eave
    m.box(-0.23, 0.1 - 0.254, G + 0.17, 0.2, 0.01, 0.025, "red")
    for i in range(6):
        x = -0.28 + i * 0.12
        m.ball(x + 0.06, 0.1 - 0.262, G + 0.15, 0.032, "shield_red" if i % 2 else "sail", sz=0.25, seg=8, rings=4)
        m.ball(x + 0.06, 0.1 - 0.268, G + 0.15, 0.008, "iron", sz=0.6, seg=5, rings=3)
    runestone(m, 0.36, -0.28, h=0.17, w=0.06)
    woodpile(m, -0.36, -0.3, n=4)
    barrel(m, -0.2, -0.33)
    return m


def house8():
    """A hall farmstead: a great hall with beasts on its gables, a byre, a raised store, a smithy lean-to, a fenced yard."""
    m = Model("house8")
    ground(m, 0.96)
    longhouse(m, 0, 0.26, 0.86, 0.46, 0.22, 0.24, finials=True, bays=False)
    for i in range(5):
        x = -0.3 + i * 0.12
        m.ball(x + 0.06, 0.26 - 0.234, G + 0.15, 0.03, "shield_red" if i % 2 else "sail", sz=0.25, seg=8, rings=4)
    # byre at the west end
    stave_box(m, -0.3, -0.14, G, 0.3, 0.2, 0.1)
    sod_roof(m, -0.3, -0.14, G + 0.1, 0.36, 0.26, 0.1, axis="x", tufts=False)
    # raised store
    for dx in (-1, 1):
        for dy in (-1, 1):
            m.ball(0.3 + dx * 0.08, -0.14 + dy * 0.07, G + 0.02, 0.022, "stone", sz=0.7, seg=6, rings=3)
            post(m, 0.3 + dx * 0.08, -0.14 + dy * 0.07, G + 0.02, 0.06, r=0.011)
    stave_box(m, 0.3, -0.14, G + 0.08, 0.22, 0.18, 0.11)
    sod_roof(m, 0.3, -0.14, G + 0.19, 0.28, 0.24, 0.09, axis="y", tufts=False)
    runestone(m, 0.02, -0.34, h=0.16, w=0.055)
    fence(m, -0.46, -0.4, 0.46, -0.4)
    woodpile(m, 0.4, -0.3, n=3)
    return m


BUILDERS = {f.__name__: f for f in (house0, house1, house2, house3, house4, house5, house6, house7, house8)}

if __name__ == "__main__":
    run(BUILDERS)
