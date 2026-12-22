"""Viriato models: the great works, one model for each stage of building and one for the finished work.

`<kind>_stage1` .. `<kind>_stage4` are what the site looks like while that stage is being built (the first is
the marked-out site and its footings, each later one shows what the stage before it left standing), and `<kind>`
is the finished work. The game draws scaffolding round the site while a stage is under way.

Run: blender -b -P art/works.py                      (all)
     blender -b -P art/works.py -- cryptoporticus    (only the named ones)
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import Model  # noqa: E402
import build_all as B  # noqa: E402
from batch3_civic import arch_wall, HEX  # noqa: E402
from build_all import OUT, col, gcol, potted, sack, slab, woodpile  # noqa: E402

Z = 0.014
PI = math.pi


# ---------------------------------------------------------------- the Cryptoporticus
# Aeminium's vaulted terrace: a long gallery of round arches facing the street, a solid back wall cut into the hill,
# and a paved terrace on top with a colonnade along the back. Six bays of 0.42 across 2.52 tiles, 1.9 deep.

CW, CD = 2.52, 1.9          # width and depth of the gallery
BAYS, BAY = 6, 0.42         # six bays, the opening 0.28 and a pier of 0.07 either side
FRONT = -CD / 2
WALL_H, ARCH_H = 0.62, 0.42  # height of the front wall, and of its openings to the crown


def bay_x(i):
    return -CW / 2 + BAY * (i + 0.5)


def stones(m, spots, mat="stone_light", h=0.07):
    """Cut blocks lying about the site."""
    for (x, y, r) in spots:
        m.box(x, y, Z, 0.16, 0.09, h, mat, rot=r, bevel=0.008)
        m.box(x + 0.02, y + 0.01, Z + h, 0.12, 0.08, h * 0.8, mat, rot=r + 0.2, bevel=0.008)


def crypto_yard(m):
    """The ground round the work: bare earth with a track in front."""
    slab(m, 2.9, 2.9, Z, "soil_light")
    m.plain_box(0, -1.28, Z, 2.2, 0.3, 0.004, "soil")


def crypto_footings(m, h=0.05):
    """The line of the walls laid out in stone, with the bay positions marked."""
    P = m.plain_box
    P(0, FRONT, Z, CW, 0.2, h, "stone_dark")
    P(0, -FRONT, Z, CW, 0.24, h, "stone_dark")
    for s in (-1, 1):
        P(s * (CW / 2 - 0.1), 0, Z, 0.2, CD, h, "stone_dark")
    for i in range(BAYS + 1):
        x = -CW / 2 + BAY * i
        P(x, FRONT, Z + h, 0.1, 0.22, 0.03, "stone")


def crypto_piers(m, upto, h):
    """The front piers of the first `upto` bays (and the far one), up to h."""
    P = m.plain_box
    for i in range(upto + 1):
        x = -CW / 2 + BAY * i
        P(x, FRONT, Z, 0.14, 0.2, h, "stone_light")


def crypto_walls(m, h, back=True, sides=True):
    P = m.plain_box
    if back:
        P(0, -FRONT, Z, CW, 0.24, h, "stone")
    if sides:
        for s in (-1, 1):
            P(s * (CW / 2 - 0.1), 0, Z, 0.2, CD, h, "stone")


def crypto_arches(m, bays, mat="stone_light"):
    """Finished arched bays along the front."""
    for i in bays:
        arch_wall(m, bay_x(i), FRONT, Z, 0.28, ARCH_H, WALL_H, 0.2, mat, side=0.07, n=8)


def centering(m, bays):
    """Timber frames holding up a vault while it is built: two ribs and a prop either side."""
    for i in bays:
        x = bay_x(i)
        for dy in (-0.07, 0.07):
            for k in range(6):
                a0, a1 = PI * k / 6, PI * (k + 1) / 6
                p0 = (x + 0.14 * math.cos(a0), FRONT + dy, Z + ARCH_H - 0.14 + 0.14 * math.sin(a0))
                p1 = (x + 0.14 * math.cos(a1), FRONT + dy, Z + ARCH_H - 0.14 + 0.14 * math.sin(a1))
                m.beam(p0, p1, 0.02, 0.018, "timber_light")
        for s in (-1, 1):
            m.plain_box(x + s * 0.13, FRONT, Z, 0.025, 0.16, ARCH_H - 0.14, "timber")


def terrace(m, floor=True, parapet=False, colonnade=False):
    P = m.plain_box
    z = Z + WALL_H
    if floor:
        P(0, 0, z, CW, CD, 0.05, "stone_light")
        P(0, 0, z + 0.05, CW - 0.2, CD - 0.2, 0.012, "paving")
    if parapet:
        for i in range(24):
            x = -CW / 2 + 0.06 + i * (CW - 0.12) / 23
            m.lathe(x, FRONT + 0.06, [(z + 0.062, 0.022), (z + 0.1, 0.014), (z + 0.15, 0.02)], "marble", n=8)
        P(0, FRONT + 0.06, z + 0.15, CW - 0.08, 0.06, 0.03, "marble")
    if colonnade:
        for i in range(BAYS + 1):
            gcol(m, -CW / 2 + 0.2 + i * (CW - 0.4) / BAYS, -FRONT - 0.3, z + 0.062, 0.34, r=0.035)
        P(0, -FRONT - 0.3, z + 0.062 + 0.34, CW - 0.1, 0.1, 0.04, "marble")
        P(0, -FRONT - 0.3, z + 0.062 + 0.38, CW - 0.04, 0.12, 0.03, "stone_light")


def cryptoporticus_stage(n):
    """What the site looks like once n-1 of its four stages are built: marked out, footings laid, walls and piers
    up with the vaults still on their timber, vaults closed under a bare top."""
    m = Model("cryptoporticus_stage%d" % n)
    crypto_yard(m)
    if n == 1:
        # marked out: corner posts, a trench line, blocks and timber on the ground
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.lathe(sx * (CW / 2 + 0.12), sy * (CD / 2 + 0.12), [(Z, 0.025), (Z + 0.34, 0.016)], "timber", n=6)
        for dx, dy, sx, sy in ((0, FRONT, CW, 0.12), (0, -FRONT, CW, 0.12), (-CW / 2, 0, 0.12, CD), (CW / 2, 0, 0.12, CD)):
            m.plain_box(dx, dy, Z, sx, sy, 0.006, "soil")
        stones(m, [(-1.0, -1.18, 0.1), (-0.8, -1.12, -0.2), (0.9, -1.2, 0.3)])
        woodpile(m, 1.15, -1.15, Z, rot=0.4)
        sack(m, 0.4, -1.2, Z)
    elif n == 2:
        # foundations done: the footings laid in stone
        crypto_footings(m)
        stones(m, [(-1.1, -1.22, 0.2), (1.05, -1.24, -0.1)])
        woodpile(m, 0.2, -1.2, Z, rot=0.1, n=5)
    elif n == 3:
        # walls done: back and side walls full height, the front piers up to the springing, vaults waiting on timber
        crypto_walls(m, WALL_H)
        crypto_piers(m, BAYS, ARCH_H - 0.1)
        m.plain_box(0, FRONT, Z, CW, 0.2, 0.05, "stone_dark")
        centering(m, range(BAYS))
        stones(m, [(1.1, -1.24, 0.1)])
    else:
        # vaults done: every arch closed, the top still bare earth and a heap of stone for the terrace
        crypto_walls(m, WALL_H)
        crypto_arches(m, range(BAYS))
        m.plain_box(0, 0, Z + WALL_H, CW - 0.2, CD - 0.2, 0.02, "soil")
        stones(m, [(0.6, -0.2, 0.2), (0.8, 0.4, -0.3), (-0.5, 0.2, 0.1)], h=0.07)
        woodpile(m, -0.9, 0.3, Z + WALL_H + 0.02, rot=0.2)
    return m


def cryptoporticus():
    m = Model("cryptoporticus")
    crypto_yard(m)
    crypto_walls(m, WALL_H)
    crypto_arches(m, range(BAYS))
    terrace(m, parapet=True, colonnade=True)
    # a broad stair up one end, and shrubs in pots along the street
    P = m.plain_box
    for i in range(5):
        P(CW / 2 + 0.17, -0.3, Z, 0.34 - i * 0.05, 0.5, (i + 1) * WALL_H / 5, "stone_light")
    for i in (0, 2, 4):
        potted(m, bay_x(i) + BAY / 2, FRONT - 0.18, Z, s=1.6)
    return m


BUILDERS = {"cryptoporticus_stage%d" % n: (lambda n=n: cryptoporticus_stage(n)) for n in (1, 2, 3, 4)}
BUILDERS["cryptoporticus"] = cryptoporticus

if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name, build in BUILDERS.items():
        # a bare name asks for the stages and the finished work together
        if wanted and not any(name == w or name.startswith(w + "_") for w in wanted):
            continue
        path = build().export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
