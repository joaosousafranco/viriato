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


def window(m, x, y, z, w=0.07, h=0.09, facing="front"):
    if facing == "front":
        m.box(x, y, z, w, 0.012, h, "dark")
    else:
        m.box(x, y, z, 0.012, w, h, "dark")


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
    m = Model("house3")
    m.box(0, 0, 0, 0.9, 0.9, 0.012, "paving")
    m.box(0, 0.06, 0.012, 0.74, 0.56, 0.06, "stone")
    m.box(0, 0.06, 0.07, 0.72, 0.54, 0.36, "plaster")
    m.gable(0, 0.06, 0.43, 0.8, 0.66, 0.22, "terracotta", axis="x")
    m.box(0, 0.06, 0.415, 0.8, 0.66, 0.02, "terracotta_dark")
    m.box(0, 0.06, 0.645, 0.82, 0.04, 0.02, "terracotta_dark")
    m.box(-0.1, -0.215, 0.07, 0.11, 0.02, 0.2, "timber")
    m.box(-0.1, -0.22, 0.27, 0.15, 0.025, 0.02, "timber_light")
    window(m, 0.17, -0.212, 0.2)
    window(m, -0.28, -0.212, 0.2)
    window(m, 0.362, 0.06, 0.2, facing="side")
    window(m, -0.362, 0.06, 0.2, facing="side")
    # lean-to shed
    m.box(0.28, -0.3, 0.012, 0.22, 0.14, 0.16, "plaster_warm")
    m.box(0.28, -0.31, 0.17, 0.26, 0.2, 0.02, "terracotta_dark")
    amphora(m, -0.36, -0.33)
    return m


def house4():
    m = Model("house4")
    m.box(0, 0, 0, 0.94, 0.94, 0.012, "paving")
    # two-storey main range at the back
    m.box(0, 0.2, 0.012, 0.86, 0.44, 0.1, "red")
    m.box(0, 0.2, 0.11, 0.86, 0.44, 0.5, "plaster")
    m.hip(0, 0.2, 0.61, 0.94, 0.52, 0.2, "terracotta", ridge=0.46)
    m.box(0, 0.2, 0.6, 0.94, 0.52, 0.018, "terracotta_dark")
    for x in (-0.28, 0, 0.28):
        window(m, x, -0.022, 0.42, w=0.06, h=0.1)
    # side wings round a courtyard
    for s in (-1, 1):
        m.box(s * 0.32, -0.2, 0.012, 0.22, 0.4, 0.08, "red")
        m.box(s * 0.32, -0.2, 0.09, 0.22, 0.4, 0.22, "plaster")
        m.gable(s * 0.32, -0.2, 0.31, 0.28, 0.44, 0.1, "terracotta", axis="y")
        window(m, s * 0.32, -0.402, 0.17, w=0.06, h=0.07)
    # entrance porch
    m.box(0, -0.4, 0.012, 0.44, 0.06, 0.03, "stone_light")
    for x in (-0.16, 0.16):
        m.column(x, -0.4, 0.04, 0.24, r=0.025)
    m.box(0, -0.4, 0.28, 0.44, 0.08, 0.03, "marble")
    m.gable(0, -0.4, 0.31, 0.44, 0.08, 0.07, "terracotta", axis="y")
    # courtyard pool and plants
    m.box(0, -0.16, 0.012, 0.18, 0.2, 0.025, "stone_light")
    m.box(0, -0.16, 0.03, 0.13, 0.15, 0.012, "water")
    m.frustum(-0.15, -0.02, 0.012, 0.03, 0.0, 0.2, "green_dark", n=6)
    m.frustum(0.15, -0.02, 0.012, 0.03, 0.0, 0.2, "green_dark", n=6)
    m.box(0, -0.02, 0.012, 0.1, 0.02, 0.2, "timber")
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
    m.gable(0, 0, 0.44, 0.5, 0.26, 0.1, "terracotta", axis="x")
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
    m.box(0.7, 0.575, 0.07, 0.12, 0.02, 0.2, "timber")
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
    m.box(0, 0.5, 0.21, 2.3, 1.4, 0.7, "plaster")
    for ix in range(6):
        x = -1.1 + ix * 0.44
        m.box(x, -0.22, 0.21, 0.1, 0.06, 0.62, "plaster_warm")
        if ix < 5:
            m.box(x + 0.22, -0.205, 0.66, 0.16, 0.012, 0.05, "dark")
    m.gable(0, 0.5, 0.91, 2.5, 1.62, 0.42, "terracotta", axis="x")
    m.box(0, 0.5, 0.895, 2.5, 1.62, 0.025, "terracotta_dark")
    m.box(0, 0.5, 1.325, 2.52, 0.06, 0.03, "terracotta_dark")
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
    m.box(0, 0.6, 0.06, 1.46, 0.46, 0.36, "plaster")
    m.gable(0, 0.6, 0.42, 1.56, 0.58, 0.2, "terracotta", axis="x")
    m.box(0, 0.6, 0.405, 1.56, 0.58, 0.02, "terracotta_dark")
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
    m.box(0, -0.215, 0.012, 0.14, 0.02, 0.24, "timber")
    window(m, 0, -0.213, 0.36, w=0.05, h=0.08)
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
    m.box(0, 0.45, 0.214, 0.92, 0.8, 0.56, "plaster")
    m.box(0, 0.045, 0.214, 0.26, 0.02, 0.4, "timber")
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
    m.box(0, 0.55, 0.084, 1.6, 0.6, 0.1, "red")
    m.box(0, 0.55, 0.184, 1.6, 0.6, 0.42, "plaster")
    m.gable(0, 0.55, 0.604, 1.72, 0.72, 0.24, "terracotta", axis="x")
    m.box(0, 0.55, 0.59, 1.72, 0.72, 0.02, "terracotta_dark")
    m.box(0, 0.245, 0.084, 0.26, 0.02, 0.34, "timber")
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
    """A small figure about 0.26 tall, facing -Y."""
    tunic = {"settler": "plaster_warm", "cart": "thatch_dark", "buyer": "blue", "seller": "green",
             "prefect": "red", "priest": "white", "taxman": "purple"}[role]
    m = Model("walker_" + role)
    for s in (-1, 1):
        m.box(s * 0.022, 0, 0, 0.022, 0.026, 0.09, "skin")
    m.frustum(0, 0, 0.07, 0.055, 0.036, 0.12, tunic, n=7)
    m.ball(0, 0, 0.225, 0.036, "skin")
    for s in (-1, 1):
        m.box(s * 0.055, 0, 0.1, 0.018, 0.022, 0.08, "skin")
    if role == "prefect":
        m.ball(0, 0, 0.24, 0.038, "bronze", sz=0.7)
        m.box(0, 0, 0.26, 0.012, 0.06, 0.025, "red")
        m.frustum(0.07, -0.02, 0.06, 0.028, 0.034, 0.06, "timber_light", n=6)
    elif role == "priest":
        m.box(0, 0.005, 0.12, 0.1, 0.02, 0.09, "white", rot=0.5)
        m.box(0, 0, 0.235, 0.08, 0.08, 0.02, "white")
    elif role == "taxman":
        m.box(0, -0.036, 0.1, 0.03, 0.012, 0.1, "ochre", rot=0.0)
        m.box(0.07, -0.02, 0.07, 0.05, 0.035, 0.04, "timber")
    elif role == "settler":
        m.ball(0, 0.05, 0.16, 0.045, "linen", sz=0.8)
        m.box(0.065, -0.03, 0.0, 0.012, 0.012, 0.24, "timber")
    elif role == "cart":
        m.box(0, -0.16, 0.05, 0.13, 0.17, 0.05, "timber_light")
        for s in (-1, 1):
            m.frustum(s * 0.075, -0.16, 0.0, 0.045, 0.045, 0.0, "timber", n=8)
            m.box(s * 0.075, -0.16, 0.0, 0.016, 0.09, 0.09, "timber")
            m.box(s * 0.05, -0.05, 0.085, 0.012, 0.1, 0.012, "timber")
        m.ball(-0.025, -0.15, 0.125, 0.045, "linen", sz=0.7)
        m.ball(0.03, -0.18, 0.125, 0.045, "linen", sz=0.7)
    else:  # buyer / seller carry a basket on the head
        m.frustum(0, 0, 0.262, 0.035, 0.05, 0.035, "thatch", n=7)
        m.ball(0, 0, 0.3, 0.03, "ochre" if role == "seller" else "linen", sz=0.6)
    return m


if __name__ == "__main__":
    builders = [house0, house1, house2, house3, house4, well, farm, granary, market, prefecture, shrine, forum, rubble]
    models = [b() for b in builders] + [walker(r) for r in ("settler", "cart", "buyer", "seller", "prefect", "priest", "taxman")]
    for model in models:
        path = model.export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
