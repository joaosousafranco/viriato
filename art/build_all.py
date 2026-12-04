"""Build every Viriato model and export it as .glb into public/models.

Run: blender -b -P art/build_all.py
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import Model  # noqa: E402

OUT = os.path.join(HERE, "..", "public", "models")
os.makedirs(OUT, exist_ok=True)


def window(m, x, y, z, w=0.07, h=0.09, facing="front", shutters=True):
    """A small opening with a timber lintel, a stone sill and open shutters. (x, y) is on the wall face."""
    def bx(dx, dz, sw, sd, sh, mat):
        if facing == "front":
            m.box(x + dx, y, z + dz, sw, sd, sh, mat)
        else:
            m.box(x, y + dx, z + dz, sd, sw, sh, mat)
    bx(0, 0, w, 0.014, h, "dark")
    bx(0, h, w + 0.03, 0.022, 0.014, "timber")
    bx(0, -0.012, w + 0.03, 0.026, 0.012, "stone_light")
    bx(0, 0.0, 0.008, 0.018, h, "timber")
    if shutters:
        for s in (-1, 1):
            bx(s * (w * 0.5 + w * 0.24), 0, w * 0.46, 0.012, h, "timber_light")


def door(m, x, y, z, w=0.12, h=0.2, facing="front"):
    """Double plank door in a stone frame with a step."""
    def bx(dx, dz, sw, sd, sh, mat):
        if facing == "front":
            m.box(x + dx, y, z + dz, sw, sd, sh, mat)
        else:
            m.box(x, y + dx, z + dz, sd, sw, sh, mat)
    bx(0, 0, w, 0.014, h, "timber")
    bx(0, 0, 0.006, 0.018, h, "dark")
    for s in (-1, 1):
        bx(s * (w * 0.5 + 0.011), 0, 0.022, 0.024, h + 0.012, "stone_light")
    bx(0, h, w + 0.07, 0.03, 0.022, "stone_light")
    bx(0, -0.004, w + 0.08, 0.06, 0.012, "stone_light")


def walls(m, cx, cy, z0, sx, sy, h, mat="plaster", dado="red", dado_h=0.09, cornice=True):
    """A rendered wall block with a painted band along the foot and a moulding under the eaves."""
    m.box(cx, cy, z0, sx, sy, h, mat, bevel=0.006)
    if dado:
        m.box(cx, cy, z0, sx + 0.008, sy + 0.008, dado_h, dado, bevel=0.004)
    if cornice:
        m.box(cx, cy, z0 + h - 0.016, sx + 0.02, sy + 0.02, 0.016, "stone_light", bevel=0.004)


def amphora(m, x, y, z=0.0, s=1.0):
    m.frustum(x, y, z, 0.02 * s, 0.045 * s, 0.07 * s, "terracotta_dark", n=6)
    m.frustum(x, y, z + 0.07 * s, 0.045 * s, 0.02 * s, 0.05 * s, "terracotta_dark", n=6)


def sack(m, x, y, z=0.0):
    m.ball(x, y, z + 0.035, 0.05, "linen", sz=0.75)


def house0():
    m = Model("house0")
    m.box(0, 0, 0, 0.84, 0.84, 0.012, "soil_light")
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 0.4, sy * 0.4, 0, 0.035, 0.035, 0.16, "timber")
    for s in (-1, 1):
        m.box(0, s * 0.4, 0.12, 0.8, 0.012, 0.012, "linen")
        m.box(s * 0.4, 0, 0.12, 0.012, 0.8, 0.012, "linen")
    m.box(0.12, 0.1, 0.012, 0.16, 0.1, 0.05, "stone")
    m.box(0.2, 0.02, 0.012, 0.1, 0.09, 0.035, "stone_dark", rot=0.5)
    m.box(-0.18, -0.12, 0.012, 0.3, 0.05, 0.035, "timber_light", rot=0.3)
    m.box(-0.16, -0.05, 0.012, 0.3, 0.05, 0.035, "timber_light", rot=0.2)
    return m


def house1():
    m = Model("house1")
    m.box(0, 0, 0, 0.86, 0.86, 0.012, "soil_light")
    m.gable(-0.08, 0.06, 0.012, 0.5, 0.62, 0.4, "hide", axis="y")
    m.gable(-0.08, 0.06, 0.012, 0.3, 0.64, 0.25, "dark", axis="y")
    m.gable(-0.08, 0.1, 0.012, 0.52, 0.2, 0.41, "hide_dark", axis="y")
    for y in (-0.27, 0.39):
        m.box(-0.08, y, 0, 0.022, 0.022, 0.47, "timber")
    m.box(-0.08, 0.06, 0.42, 0.02, 0.7, 0.02, "timber")
    # camp fire
    for i in range(6):
        a = i * math.pi / 3
        m.box(0.27 + math.cos(a) * 0.07, -0.25 + math.sin(a) * 0.07, 0.012, 0.045, 0.04, 0.03, "stone_dark", rot=a)
    m.frustum(0.27, -0.25, 0.012, 0.04, 0.0, 0.08, "ochre", n=5)
    m.box(0.3, 0.22, 0.012, 0.1, 0.22, 0.05, "timber_light", rot=0.2)
    sack(m, 0.3, 0.02)
    return m


def house2():
    m = Model("house2")
    m.box(0, 0, 0, 0.88, 0.88, 0.012, "soil_light")
    m.frustum(-0.04, 0.06, 0.012, 0.31, 0.3, 0.27, "stone", n=10)
    m.frustum(-0.04, 0.06, 0.012, 0.32, 0.32, 0.06, "stone_dark", n=10)
    m.frustum(-0.04, 0.06, 0.26, 0.42, 0.03, 0.42, "thatch", n=10)
    m.frustum(-0.04, 0.06, 0.25, 0.44, 0.38, 0.05, "thatch_dark", n=10)
    m.box(-0.04, -0.245, 0.012, 0.12, 0.03, 0.19, "dark")
    m.box(-0.04, -0.26, 0.2, 0.16, 0.03, 0.025, "timber")
    # wattle fence and pots
    for i in range(5):
        m.box(0.36, -0.36 + i * 0.13, 0.012, 0.022, 0.022, 0.14, "timber")
    m.box(0.36, -0.1, 0.09, 0.014, 0.56, 0.02, "timber_light")
    amphora(m, 0.25, -0.33)
    amphora(m, 0.17, -0.37, s=0.8)
    return m


def house3():
    """A townsman's house: rendered walls, tiled roof, a walled yard with a lean-to."""
    m = Model("house3")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    m.box(0, 0.1, 0.012, 0.76, 0.54, 0.03, "stone")
    walls(m, 0, 0.1, 0.04, 0.72, 0.5, 0.36, dado="ochre")
    m.gable(0, 0.1, 0.4, 0.84, 0.64, 0.17, "terracotta", axis="x")
    door(m, -0.12, -0.152, 0.04, w=0.11, h=0.2)
    window(m, 0.16, -0.152, 0.2)
    window(m, 0.362, 0.1, 0.2, facing="side", shutters=False)
    window(m, -0.362, 0.1, 0.2, facing="side", shutters=False)
    window(m, 0.0, 0.352, 0.2, shutters=False)
    # yard wall with a gate gap, lean-to store, jars and a bench
    m.box(0.3, -0.4, 0.012, 0.26, 0.04, 0.15, "plaster_warm", bevel=0.006)
    m.box(-0.36, -0.4, 0.012, 0.14, 0.04, 0.15, "plaster_warm", bevel=0.006)
    m.box(0.41, -0.26, 0.012, 0.04, 0.24, 0.15, "plaster_warm", bevel=0.006)
    for (x, y, sx, sy) in ((0.3, -0.4, 0.28, 0.06), (-0.36, -0.4, 0.16, 0.06), (0.41, -0.26, 0.06, 0.26)):
        m.box(x, y, 0.16, sx, sy, 0.014, "terracotta")
    m.box(0.3, -0.24, 0.012, 0.16, 0.14, 0.16, "plaster_warm", bevel=0.006)
    m.beam((0.2, -0.33, 0.165), (0.2, -0.15, 0.22), 0.02, 0.012, "timber")
    m.box(0.3, -0.25, 0.175, 0.2, 0.19, 0.016, "terracotta_dark", rot=0.0)
    amphora(m, -0.34, -0.3)
    amphora(m, -0.27, -0.33, s=0.8)
    m.box(0.02, -0.19, 0.012, 0.12, 0.04, 0.035, "timber_light")
    return m


def house4():
    """A villa: two-storey range, wings round a garden court, columned porch."""
    m = Model("house4")
    m.box(0, 0, 0, 0.94, 0.94, 0.012, "paving")
    m.box(0, 0.2, 0.012, 0.9, 0.48, 0.03, "stone_light")
    walls(m, 0, 0.2, 0.04, 0.86, 0.44, 0.56, dado="red", dado_h=0.11)
    m.box(0, 0.2, 0.32, 0.868, 0.448, 0.012, "ochre", bevel=0.003)
    m.hip(0, 0.2, 0.6, 0.96, 0.54, 0.17, "terracotta", ridge=0.46)
    m.box(0, 0.2, 0.588, 0.96, 0.54, 0.014, "timber")
    for x in (-0.28, 0, 0.28):
        window(m, x, -0.024, 0.4, w=0.055, h=0.1)
    for x in (-0.28, 0.28):
        window(m, x, 0.424, 0.4, w=0.055, h=0.1, shutters=False)
    for s in (-1, 1):
        window(m, s * 0.434, 0.2, 0.4, w=0.055, h=0.1, facing="side", shutters=False)
    # wings
    for s in (-1, 1):
        walls(m, s * 0.33, -0.2, 0.012, 0.2, 0.4, 0.27, dado="red", dado_h=0.09)
        m.gable(s * 0.33, -0.2, 0.282, 0.28, 0.46, 0.085, "terracotta", axis="y")
        window(m, s * 0.33, -0.404, 0.15, w=0.05, h=0.07)
        window(m, s * 0.33 - s * 0.104, -0.2, 0.15, w=0.05, h=0.07, facing="side", shutters=False)
    # porch
    m.box(0, -0.41, 0.012, 0.42, 0.08, 0.025, "stone_light")
    for x in (-0.17, -0.06, 0.06, 0.17):
        m.column(x, -0.41, 0.037, 0.22, r=0.02)
    m.box(0, -0.41, 0.257, 0.44, 0.08, 0.03, "marble", bevel=0.005)
    m.gable(0, -0.41, 0.287, 0.46, 0.1, 0.07, "terracotta", axis="y", fill="marble", overhang=0.012)
    # garden court: pool, hedges, cypress
    m.box(0, -0.16, 0.012, 0.2, 0.22, 0.022, "stone_light", bevel=0.005)
    m.box(0, -0.16, 0.03, 0.15, 0.17, 0.008, "water")
    for s in (-1, 1):
        m.box(s * 0.16, -0.16, 0.012, 0.035, 0.22, 0.04, "green_dark", bevel=0.012)
    m.lathe(-0.15, 0.0, [(0.012, 0.012), (0.05, 0.03), (0.14, 0.024), (0.24, 0.004)], "green_dark", n=8)
    m.lathe(0.15, 0.0, [(0.012, 0.012), (0.05, 0.03), (0.14, 0.024), (0.24, 0.004)], "green_dark", n=8)
    door(m, 0, -0.024, 0.04, w=0.1, h=0.2)
    return m


def well():
    m = Model("well")
    m.frustum(0, 0, 0, 0.36, 0.34, 0.02, "paving", n=10)
    m.frustum(0, 0, 0.02, 0.17, 0.16, 0.17, "stone", n=9)
    m.frustum(0, 0, 0.17, 0.125, 0.125, 0.025, "water", n=9)
    m.frustum(0, 0, 0.19, 0.18, 0.18, 0.0, "stone_dark", n=9)
    for s in (-1, 1):
        m.box(s * 0.19, 0, 0.02, 0.035, 0.035, 0.42, "timber")
    m.box(0, 0, 0.36, 0.42, 0.03, 0.03, "timber_light")
    m.gable(0, 0, 0.44, 0.5, 0.3, 0.1, "terracotta", axis="x", fill="timber", overhang=0.03)
    m.box(0.1, -0.2, 0.02, 0.07, 0.07, 0.08, "timber_light")
    return m


def farm():
    m = Model("farm")
    m.box(0, 0, 0, 2.9, 2.9, 0.014, "soil")
    # wheat rows
    for i in range(9):
        y = -1.25 + i * 0.3
        length = 2.6 if i < 5 else 1.55
        cx = 0.0 if i < 5 else -0.52
        m.box(cx, y, 0.014, length, 0.17, 0.13, "wheat")
        m.box(cx, y, 0.014, length + 0.02, 0.05, 0.16, "thatch")
    # farmhouse in the back right corner
    m.box(0.86, 0.9, 0.014, 0.8, 0.66, 0.06, "stone")
    m.box(0.86, 0.9, 0.07, 0.78, 0.64, 0.34, "plaster_warm")
    m.gable(0.86, 0.9, 0.41, 0.88, 0.78, 0.26, "thatch", axis="x")
    m.box(0.86, 0.9, 0.395, 0.88, 0.78, 0.02, "thatch_dark")
    door(m, 0.7, 0.576, 0.07, w=0.11, h=0.19)
    window(m, 1.0, 0.578, 0.2)
    # hay stacks, cart and fence
    m.frustum(0.5, 0.38, 0.014, 0.14, 0.02, 0.24, "thatch", n=8)
    m.frustum(0.82, 0.3, 0.014, 0.11, 0.02, 0.19, "thatch_dark", n=8)
    m.box(1.2, 0.3, 0.06, 0.26, 0.16, 0.07, "timber_light")
    for s in (-1, 1):
        m.frustum(1.2, 0.3 + s * 0.09, 0.03, 0.055, 0.055, 0.02, "timber", n=8)
    for i in range(12):
        t = -1.42 + i * 0.258
        for (x, y) in ((t, -1.42), (t, 1.42), (-1.42, t), (1.42, t)):
            m.box(x, y, 0.014, 0.03, 0.03, 0.15, "timber")
    for (x, y, sx, sy) in ((0, -1.42, 2.84, 0.015), (0, 1.42, 2.84, 0.015), (-1.42, 0, 0.015, 2.84), (1.42, 0, 0.015, 2.84)):
        m.box(x, y, 0.1, sx, sy, 0.02, "timber_light")
    return m


def granary():
    m = Model("granary")
    m.box(0, 0, 0, 2.9, 2.9, 0.014, "paving")
    # raised store on stone piers
    for ix in range(5):
        for iy in range(3):
            m.box(-1.0 + ix * 0.5, 0.0 + iy * 0.5, 0.014, 0.16, 0.16, 0.14, "stone_dark")
    m.box(0, 0.5, 0.15, 2.4, 1.5, 0.06, "stone")
    walls(m, 0, 0.5, 0.21, 2.3, 1.4, 0.7, dado="plaster_warm", dado_h=0.12)
    for ix in range(6):
        x = -1.1 + ix * 0.44
        m.box(x, -0.22, 0.21, 0.1, 0.06, 0.62, "plaster_warm")
        if ix < 5:
            m.box(x + 0.22, -0.205, 0.66, 0.16, 0.012, 0.05, "dark")
    m.gable(0, 0.5, 0.91, 2.5, 1.62, 0.42, "terracotta", axis="x")
    # loading door, ramp and steps
    m.box(0, -0.205, 0.21, 0.34, 0.03, 0.42, "timber")
    m.box(0, -0.215, 0.63, 0.42, 0.04, 0.03, "timber_light")
    for i in range(4):
        m.box(0, -0.3 - i * 0.07, 0.014, 0.5, 0.08, 0.16 - i * 0.04, "stone_light")
    # yard goods
    for (x, y) in ((-0.9, -0.8), (-0.78, -0.86), (-0.84, -0.72), (-1.02, -0.9)):
        sack(m, x, y)
    sack(m, -0.86, -0.8, 0.06)
    for i in range(4):
        amphora(m, 0.7 + i * 0.11, -0.75, s=1.2)
    for i in range(3):
        amphora(m, 0.75 + i * 0.11, -0.87, s=1.2)
    m.box(-0.2, -1.0, 0.014, 0.3, 0.22, 0.2, "timber_light")
    m.box(0.12, -1.05, 0.014, 0.24, 0.24, 0.16, "timber")
    return m


def stall(m, x, y, awning, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy):
        return x + dx * c - dy * s, y + dx * s + dy * c
    for dx in (-0.2, 0.2):
        for dy in (-0.13, 0.13):
            px, py = at(dx, dy)
            m.box(px, py, 0.014, 0.025, 0.025, 0.3 if dy > 0 else 0.26, "timber")
    m.box(x, y, 0.014 + 0.1, 0.42, 0.24, 0.025, "timber_light", rot=rot)
    px, py = at(0, -0.02)
    m.box(px, py, 0.29, 0.5, 0.36, 0.02, awning, rot=rot)
    px, py = at(0, -0.19)
    m.box(px, py, 0.25, 0.5, 0.02, 0.05, "linen", rot=rot)
    for i, mat in enumerate(("green", "ochre", "red")):
        px, py = at(-0.12 + i * 0.12, 0)
        m.box(px, py, 0.14, 0.09, 0.14, 0.035, mat, rot=rot)


def market():
    m = Model("market")
    m.box(0, 0, 0, 1.92, 1.92, 0.014, "paving")
    # store house at the back
    m.box(0, 0.6, 0.014, 1.5, 0.5, 0.05, "stone")
    walls(m, 0, 0.6, 0.06, 1.46, 0.46, 0.36, dado="ochre")
    m.gable(0, 0.6, 0.42, 1.56, 0.58, 0.2, "terracotta", axis="x")
    for x in (-0.45, 0, 0.45):
        m.box(x, 0.365, 0.06, 0.2, 0.02, 0.24, "dark")
    stall(m, -0.55, -0.1, "red")
    stall(m, 0.55, -0.1, "blue")
    stall(m, 0, -0.6, "ochre")
    for (x, y) in ((-0.75, -0.7), (-0.66, -0.62), (0.7, -0.7)):
        sack(m, x, y)
    for i in range(3):
        amphora(m, 0.62 + i * 0.1, -0.52, s=1.1)
    m.box(-0.2, 0.2, 0.014, 0.16, 0.16, 0.12, "timber_light")
    return m


def prefecture():
    m = Model("prefecture")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    m.box(0, 0.05, 0.012, 0.52, 0.52, 0.5, "stone")
    m.box(0, 0.05, 0.012, 0.56, 0.56, 0.08, "stone_dark")
    m.box(0, 0.05, 0.51, 0.6, 0.6, 0.04, "timber")
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 0.26, 0.05 + sy * 0.26, 0.55, 0.035, 0.035, 0.24, "timber")
    for s in (-1, 1):
        m.box(0, 0.05 + s * 0.27, 0.55, 0.56, 0.02, 0.09, "timber_light")
        m.box(s * 0.27, 0.05, 0.55, 0.02, 0.56, 0.09, "timber_light")
    m.hip(0, 0.05, 0.79, 0.74, 0.74, 0.2, "terracotta")
    door(m, 0, -0.214, 0.012, w=0.12, h=0.22)
    window(m, 0, -0.213, 0.36, w=0.05, h=0.08, shutters=False)
    # banner and water buckets
    m.box(0.36, -0.34, 0.012, 0.025, 0.025, 0.62, "timber")
    m.box(0.3, -0.34, 0.46, 0.12, 0.012, 0.16, "red")
    for x in (-0.36, -0.27):
        m.frustum(x, -0.34, 0.012, 0.03, 0.04, 0.07, "timber_light", n=6)
    return m


def shrine():
    m = Model("shrine")
    m.box(0, 0, 0, 1.92, 1.92, 0.014, "paving")
    m.box(0, 0.2, 0.014, 1.2, 1.4, 0.2, "stone_light")
    for i in range(4):
        m.box(0, -0.52 - i * 0.07, 0.014, 0.8, 0.08, 0.16 - i * 0.04, "stone_light")
    walls(m, 0, 0.45, 0.214, 0.92, 0.8, 0.56, dado="red", dado_h=0.12, cornice=False)
    door(m, 0, 0.046, 0.214, w=0.24, h=0.38)
    for x in (-0.45, -0.15, 0.15, 0.45):
        m.column(x, -0.38, 0.214, 0.56, r=0.045)
    for y in (-0.1,):
        for x in (-0.45, 0.45):
            m.column(x, y, 0.214, 0.56, r=0.045)
    m.box(0, 0.2, 0.774, 1.16, 1.36, 0.07, "marble")
    m.gable(0, 0.2, 0.844, 1.24, 1.44, 0.3, "terracotta", axis="y")
    m.gable(0, -0.5, 0.86, 0.96, 0.02, 0.22, "ochre", axis="y")
    m.ball(0, 0.2, 1.17, 0.045, "bronze")
    # altar with flame
    m.box(0, -1.0, 0.014, 0.3, 0.22, 0.16, "marble")
    m.box(0, -1.0, 0.174, 0.34, 0.26, 0.025, "stone_light")
    m.frustum(0, -1.0, 0.2, 0.05, 0.0, 0.1, "ochre", n=5)
    for x in (-0.78, 0.78):
        m.frustum(x, -0.78, 0.014, 0.05, 0.0, 0.42, "green_dark", n=6)
        m.frustum(x, 0.78, 0.014, 0.05, 0.0, 0.42, "green_dark", n=6)
    return m


def forum():
    m = Model("forum")
    m.box(0, 0, 0, 1.94, 1.94, 0.014, "paving")
    m.box(0, 0, 0.014, 1.8, 1.8, 0.07, "stone_light")
    # hall at the back
    walls(m, 0, 0.55, 0.084, 1.6, 0.6, 0.52, dado="red", dado_h=0.12)
    m.gable(0, 0.55, 0.604, 1.72, 0.72, 0.24, "terracotta", axis="x")
    door(m, 0, 0.246, 0.084, w=0.22, h=0.32)
    for x in (-0.55, 0.55):
        window(m, x, 0.247, 0.36, w=0.08, h=0.1)
    # colonnades down both sides
    for s in (-1, 1):
        for i in range(4):
            m.column(s * 0.74, 0.1 - i * 0.27, 0.084, 0.36, r=0.035)
        m.box(s * 0.74, -0.3, 0.444, 0.14, 1.0, 0.04, "marble")
        m.box(s * 0.76, -0.3, 0.484, 0.22, 1.04, 0.03, "terracotta")
    # steps, statue and strongbox
    for i in range(2):
        m.box(0, -0.94 - i * 0.05, 0.014, 1.0, 0.06, 0.05 - i * 0.025, "stone_light")
    m.box(0, -0.35, 0.084, 0.2, 0.2, 0.16, "marble")
    m.frustum(0, -0.35, 0.244, 0.045, 0.03, 0.2, "bronze", n=6)
    m.ball(0, -0.35, 0.47, 0.035, "bronze")
    m.box(0.4, -0.1, 0.084, 0.16, 0.11, 0.09, "timber")
    m.box(0.4, -0.1, 0.174, 0.17, 0.12, 0.02, "bronze")
    return m


def rubble():
    m = Model("rubble")
    m.box(0, 0, 0, 0.86, 0.86, 0.01, "soil")
    blocks = [(-0.2, 0.1, 0.22, 0.14, 0.1, 0.3), (0.15, 0.2, 0.18, 0.12, 0.08, 1.0), (0.2, -0.15, 0.24, 0.1, 0.07, 2.1),
              (-0.1, -0.22, 0.14, 0.12, 0.12, 0.7), (-0.3, -0.1, 0.1, 0.1, 0.06, 1.6), (0.02, 0.0, 0.16, 0.16, 0.14, 0.2)]
    for i, (x, y, sx, sy, sz, r) in enumerate(blocks):
        m.box(x, y, 0.01, sx, sy, sz, "stone" if i % 2 else "stone_dark", rot=r)
    m.box(0.05, 0.05, 0.05, 0.6, 0.04, 0.04, "char", rot=0.6)
    m.box(-0.05, -0.05, 0.08, 0.5, 0.04, 0.04, "char", rot=2.0)
    m.box(0.28, 0.3, 0.01, 0.04, 0.04, 0.2, "char", rot=0.3)
    return m


def walker(role):
    """A small rounded figure about 0.27 tall, facing -Y.

    Bare limbs and feet use untextured materials below hip / at arm's width so the
    renderer can swing them when the figure walks (see applyDetail in textures.ts).
    """
    tunic = {"settler": "tunic_cream", "cart": "tunic_brown", "buyer": "tunic_blue", "seller": "tunic_green",
             "prefect": "tunic_red", "priest": "tunic_white", "taxman": "tunic_purple"}[role]
    long_robe = role in ("priest", "taxman")
    m = Model("walker_" + role)
    # legs and sandalled feet
    for s in (-1, 1):
        m.capsule((s * 0.02, 0.0, 0.016), (s * 0.022, 0.0, 0.088), 0.011, 0.015, "skin")
        m.capsule((s * 0.02, 0.006, 0.008), (s * 0.021, -0.024, 0.007), 0.009, 0.008, "leather", n=6)
    # tunic: flared hem, belted waist, chest, rounded shoulders
    hem = 0.05 if long_robe else 0.097
    prof = [(hem, 0.05), (hem + 0.004, 0.053), (0.12, 0.046), (0.146, 0.037), (0.172, 0.045), (0.192, 0.05), (0.205, 0.04), (0.213, 0.018)]
    m.lathe(0, 0, prof, tunic, n=12, sy=0.68)
    m.lathe(0, 0, [(0.142, 0.039), (0.146, 0.041), (0.152, 0.039)], "leather", n=12, sy=0.68)
    # short sleeves, arms
    for s in (-1, 1):
        m.capsule((s * 0.058, 0.0, 0.176), (s * 0.063, -0.004, 0.106), 0.011, 0.009, "skin")
    # neck, head, hair
    m.lathe(0, 0, [(0.205, 0.014), (0.225, 0.013)], "skin", n=8)
    m.ball(0, -0.002, 0.243, 0.03, "skin", sz=1.12, seg=12, rings=8)
    m.ball(0, 0.007, 0.25, 0.031, "hair_grey" if role in ("priest", "taxman") else "hair", sz=0.95, seg=12, rings=8)
    m.ball(0, -0.03, 0.238, 0.006, "skin", seg=6, rings=4)
    for s in (-1, 1):
        m.ball(s * 0.011, -0.027, 0.248, 0.0035, "hair", seg=6, rings=4)
    if role == "prefect":
        m.ball(0, 0.002, 0.252, 0.034, "bronze", sz=0.85, seg=12, rings=8)
        m.box(0, 0.004, 0.276, 0.01, 0.06, 0.024, "red")
        m.lathe(0.085, -0.02, [(0.06, 0.022), (0.064, 0.026), (0.11, 0.03)], "timber_light", n=8)
    elif role == "priest":
        m.box(0, 0.004, 0.13, 0.1, 0.02, 0.08, "tunic_white", rot=0.5)
    elif role == "taxman":
        m.box(0, -0.036, 0.11, 0.028, 0.01, 0.1, "ochre")
        m.box(0.085, -0.02, 0.085, 0.05, 0.035, 0.035, "timber")
    elif role == "settler":
        m.ball(0, 0.048, 0.165, 0.042, "linen", sz=0.85, seg=10, rings=6)
        m.box(0.08, -0.03, 0.0, 0.01, 0.01, 0.25, "timber")
    elif role == "cart":
        m.box(0, -0.17, 0.05, 0.13, 0.17, 0.05, "timber_light")
        for s in (-1, 1):
            m.frustum(s * 0.075, -0.17, 0.0, 0.045, 0.045, 0.0, "timber", n=8)
            m.box(s * 0.075, -0.17, 0.0, 0.016, 0.09, 0.09, "timber")
            m.box(s * 0.045, -0.06, 0.085, 0.01, 0.1, 0.01, "timber")
        m.ball(-0.025, -0.16, 0.125, 0.045, "linen", sz=0.7, seg=10, rings=6)
        m.ball(0.03, -0.19, 0.125, 0.045, "linen", sz=0.7, seg=10, rings=6)
    else:  # buyer / seller carry a basket on the head
        m.lathe(0, 0, [(0.278, 0.03), (0.3, 0.046), (0.31, 0.048)], "thatch", n=10)
        m.ball(0, 0, 0.312, 0.034, "ochre" if role == "seller" else "linen", sz=0.5, seg=10, rings=5)
    return m


if __name__ == "__main__":
    builders = [house0, house1, house2, house3, house4, well, farm, granary, market, prefecture, shrine, forum, rubble]
    models = [b() for b in builders] + [walker(r) for r in ("settler", "cart", "buyer", "seller", "prefect", "priest", "taxman")]
    for model in models:
        path = model.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
