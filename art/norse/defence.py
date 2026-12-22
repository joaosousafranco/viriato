"""Norse defence: the watchtower and the ring fort (after Trelleborg and Fyrkat).

Run: blender -b -P art/norse/defence.py
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, G, TAU, finial, post, rod, run  # noqa: E402


def watchtower():
    """A timber watchtower: four leaning posts, a plank platform with a parapet, a turf-roofed lookout and a beacon fire basket."""
    m = Model("tower")
    m.box(0, 0, 0, 1.8, 1.8, G, "soil", bevel=0.004)
    m.frustum(0, 0, G, 0.65, 0.6, 0.1, "sod", n=14)
    for sx in (-1, 1):
        for sy in (-1, 1):
            rod(m, (sx * 0.4, sy * 0.4, G + 0.08), (sx * 0.24, sy * 0.24, 0.75), 0.04, "tarred_light", n=7)
    for z, k in ((0.25, 0.34), (0.5, 0.29)):
        for s in (-1, 1):
            m.beam((-k, s * k, G + z), (k, s * k, G + z), 0.018, 0.016, "tarred")
            m.beam((s * k, -k, G + z), (s * k, k, G + z), 0.018, 0.016, "tarred")
    m.box(0, 0, 0.74, 0.74, 0.74, 0.03, "plank", bevel=0.005)
    for s in (-1, 1):
        m.box(0, s * 0.36, 0.77, 0.74, 0.02, 0.1, "tarred_light")
        m.box(s * 0.36, 0, 0.77, 0.02, 0.74, 0.1, "tarred_light")
    for sx in (-1, 1):
        for sy in (-1, 1):
            post(m, sx * 0.3, sy * 0.3, 0.77, 0.32, r=0.016)
    m.gable(0, 0, 1.09, 0.8, 0.8, 0.22, "sod", axis="x", fill="tarred", overhang=0.02)
    for s in (-1, 1):
        m.box(0, s * 0.3, 0.85, 0.5, 0.02, 0.16, "tarred_light")
    # ladder and a beacon basket on a pole
    for k in (-1, 1):
        m.beam((0.18 + k * 0.04, -0.52, G), (0.18 + k * 0.04, -0.36, 0.74), 0.012, 0.012, "tarred")
    for r in range(8):
        m.beam((0.14, -0.5 + r * 0.02, G + 0.04 + r * 0.085), (0.22, -0.5 + r * 0.02, G + 0.04 + r * 0.085), 0.008, 0.008, "tarred_light")
    post(m, 0.5, 0.5, G, 0.6, r=0.016)
    m.lathe(0.5, 0.5, [(0.6, 0.03), (0.66, 0.06), (0.7, 0.05)], "char", n=7)
    m.ball(0.5, 0.5, 0.71, 0.03, "glow", sz=0.9, seg=5, rings=3)
    return m


def ring_fort():
    """A ring fort: a round turf rampart faced with timber, four gates on a cross of roads, longhouses in the quarters, a banner."""
    m = Model("fort")
    R = 1.38
    m.box(0, 0, 0, 2.9, 2.9, G, "sod_dark", bevel=0.004)
    n = 40
    for i in range(n):
        a0, a1 = i * TAU / n, (i + 1) * TAU / n
        a = (a0 + a1) / 2
        gate = min(abs(math.sin(2 * a)), 1) < 0.001 or any(abs(((a - g + math.pi) % TAU) - math.pi) < 0.13 for g in (0, math.pi / 2, math.pi, 3 * math.pi / 2))
        if gate:
            continue
        for r0, r1, h, mat in ((R - 0.07, R + 0.1, 0.16, "sod"), (R + 0.1, R + 0.12, 0.2, "tarred")):
            p0 = (math.cos(a0) * r0, math.sin(a0) * r0)
            p1 = (math.cos(a1) * r0, math.sin(a1) * r0)
            m.beam((p0[0], p0[1], G), (p1[0], p1[1], G), 0.02 + (r1 - r0) * 2 if mat == "sod" else 0.03, h, mat)
        m.beam((math.cos(a0) * (R + 0.13), math.sin(a0) * (R + 0.13), G + 0.2), (math.cos(a1) * (R + 0.13), math.sin(a1) * (R + 0.13), G + 0.2), 0.03, 0.04, "tarred_light")
    # gate towers
    for g in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        for s in (-1, 1):
            a = g + s * 0.15
            x, y = math.cos(a) * R, math.sin(a) * R
            m.box(x, y, G, 0.14, 0.14, 0.3, "tarred", rot=a, bevel=0.01)
            m.gable(x, y, G + 0.3, 0.18, 0.18, 0.1, "sod", axis="x", fill="tarred", overhang=0.01)
    # cross roads
    m.box(0, 0, G, 2.6, 0.2, 0.004, "paving")
    m.box(0, 0, G, 0.2, 2.6, 0.004, "paving")
    # a longhouse in each quarter, set square to the roads
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        cx, cy = sx * 0.56, sy * 0.56
        stave_box(m, cx, cy, G, 0.6, 0.26, 0.12)
        sod_roof(m, cx, cy, G + 0.12, 0.68, 0.34, 0.12, axis="x", tufts=False)
    m.box(0, 0, G, 0.12, 0.12, 0.2, "tarred_light")
    post(m, 0, 0, G, 0.7, r=0.014)
    m._add([(0, 0, 0.7), (0.2, 0, 0.67), (0.18, 0, 0.55), (0, 0, 0.55)], [(0, 1, 2, 3)], "sail_red")
    m._add([(0, 0, 0.7), (0, 0, 0.55), (0.18, 0, 0.55), (0.2, 0, 0.67)], [(0, 1, 2, 3)], "sail_red")
    return m


BUILDERS = {"tower": watchtower, "fort": ring_fort}

if __name__ == "__main__":
    run(BUILDERS)
