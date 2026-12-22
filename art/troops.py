"""What marks a cohort in the field: the standard its fort plants on a tile.

One piece, a vexillum: a stone footing, a tall pole, a crossbar with a red cloth hung from it, and a bronze eagle
on a ball at the top. The game draws it at the tile the player chose (`src/render/troopsView.ts`).

Run: blender -b -P art/troops.py                 (all)
     blender -b -P art/troops.py -- standard     (only the named ones)
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common  # noqa: E402
from common import Model  # noqa: E402
from build_all import OUT, sheet  # noqa: E402

Z = 0.014
POLE = 0.95


def standard():
    """A footing of stones, a tall pole, a red cloth under a crossbar, a bronze eagle and a fringe of bronze studs."""
    m = Model("standard")
    m.box(0, 0, Z, 0.16, 0.16, 0.05, "stone_light", bevel=0.01)
    m.box(0, 0, Z + 0.05, 0.1, 0.1, 0.03, "stone_dark", bevel=0.008)
    m.lathe(0, 0, [(Z + 0.08, 0.02), (Z + 0.1, 0.014), (Z + POLE, 0.01)], "timber", n=8)
    top = Z + POLE - 0.1
    m.box(0, 0, top, 0.36, 0.016, 0.016, "timber_light")
    for sx in (-0.18, 0.18):
        m.ball(sx, 0, top, 0.014, "bronze", seg=6, rings=4)
    w, h = 0.15, 0.38
    sheet(m, (-w, -0.012, top - 0.01), (w, -0.012, top - 0.01), (w, -0.016, top - h), (-w, -0.016, top - h), "red", t=0.008)
    m.box(0, -0.02, top - h + 0.02, 0.3, 0.012, 0.016, "bronze")
    m.box(0, -0.02, top - 0.17, 0.12, 0.01, 0.12, "bronze")
    # the eagle: a body, a spread wing each side and a head
    m.ball(0, 0, Z + POLE + 0.03, 0.03, "bronze", seg=8, rings=5)
    for sx in (-1, 1):
        m.box(sx * 0.05, 0, Z + POLE + 0.035, 0.07, 0.01, 0.02, "bronze", rot=sx * 0.3)
    m.ball(0, 0, Z + POLE + 0.07, 0.014, "bronze", seg=6, rings=4)
    return m


BUILDERS = {"standard": standard}

if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(BUILDERS)
    for name in wanted:
        path = BUILDERS[name]().export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
