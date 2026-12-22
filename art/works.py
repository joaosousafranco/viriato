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


# ---------------------------------------------------------------- the Great Theatre
# Emerita's theatre: a half-round bank of seats with an arcaded outer wall, a paved orchestra in the middle and the
# stage building across the back. The seats open towards the front (-Y), the stage building stands at the back.

TC = (0.0, 0.85)            # the centre of the half circle
R_OUT, R_IN = 2.3, 0.78     # outer wall and orchestra edge
TIERS, STEP = 7, 0.2
SCENE_Y, SCENE_W, SCENE_D = 2.0, 4.3, 0.34
T_WALL = 0.64


def on_arc(r, a):
    """A point on the half circle (a from 0 to pi goes round the front) and the turn of a box lying along it."""
    return (TC[0] + r * math.cos(a), TC[1] - r * math.sin(a)), math.atan2(-math.cos(a), -math.sin(a))


def arc_boxes(m, r, n, sy, h, mat, z0=Z, gap=1.07):
    """A curved wall or step made of n straight blocks."""
    chord = 2 * r * math.sin(PI / (2 * n)) * gap
    for i in range(n):
        (x, y), rot = on_arc(r, PI * (i + 0.5) / n)
        m.plain_box(x, y, z0, chord, sy, h, mat, rot=rot)


def theatre_yard(m):
    slab(m, 4.9, 4.9, Z, "soil_light")


def theatre_arcade(m, bays, mat="stone_light", n=14):
    """Arched bays round the outer wall for the listed positions, a plain wall for the rest."""
    for i in range(n):
        (x, y), rot = on_arc(R_OUT, PI * (i + 0.5) / n)
        if i in bays:
            arch_wall(m, x, y, Z, 0.34, 0.42, T_WALL, 0.22, mat, rot=rot, side=0.09, n=8)
        else:
            m.plain_box(x, y, Z, 2 * R_OUT * math.sin(PI / (2 * n)) * 1.07, 0.22, T_WALL, "stone", rot=rot)


def theatre_spokes(m, h):
    """Radial walls under the seating, carrying the tiers."""
    for k in range(1, 6):
        a = PI * k / 6
        (x0, y0), _ = on_arc(R_IN, a)
        (x1, y1), _ = on_arc(R_OUT, a)
        m.plain_box((x0 + x1) / 2, (y0 + y1) / 2, Z, math.hypot(x1 - x0, y1 - y0), 0.14, h, "stone", rot=math.atan2(y1 - y0, x1 - x0))


def theatre_seats(m, tiers):
    for k in range(tiers):
        arc_boxes(m, R_IN + STEP * (k + 0.5), 18 + 2 * k, STEP * 1.05, 0.07 * (k + 1), "marble" if k % 2 else "stone_light")


def theatre_scene(m, h, columns=False):
    P = m.plain_box
    P(0, SCENE_Y, Z, SCENE_W, SCENE_D, h, "stone")
    for s in (-1, 1):
        P(s * (SCENE_W / 2 - 0.2), SCENE_Y - 0.45, Z, 0.4, 0.9, h * 0.8, "stone")
    if columns:
        for i in range(9):
            x = -SCENE_W / 2 + 0.45 + i * (SCENE_W - 0.9) / 8
            gcol(m, x, SCENE_Y - SCENE_D / 2 - 0.1, Z, h * 0.5, r=0.04)
            gcol(m, x, SCENE_Y - SCENE_D / 2 - 0.1, Z + h * 0.5 + 0.04, h * 0.4, r=0.034)
        P(0, SCENE_Y - SCENE_D / 2 - 0.1, Z + h * 0.5, SCENE_W - 0.6, 0.14, 0.04, "marble")
        P(0, SCENE_Y - SCENE_D / 2 - 0.1, Z + h * 0.94, SCENE_W - 0.6, 0.14, 0.04, "marble")
        for x in (-0.9, 0, 0.9):
            P(x, SCENE_Y - SCENE_D / 2 - 0.005, Z + 0.1, 0.34, 0.02, h * 0.34, "stone_dark")


def theatre_stage(n):
    """What the site looks like once n-1 of the four stages are built: marked out, footings, arcaded walls with the
    stage wall up, the seating laid under a bare stage building."""
    m = Model("greattheatre_stage%d" % n)
    theatre_yard(m)
    P = m.plain_box
    if n == 1:
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.lathe(sx * 2.25, sy * 2.2, [(Z, 0.025), (Z + 0.36, 0.016)], "timber", n=6)
        for i in range(15):
            (x, y), _ = on_arc(R_OUT, PI * i / 14)
            m.lathe(x, y, [(Z, 0.015), (Z + 0.14, 0.01)], "timber_light", n=5)
        arc_boxes(m, R_OUT, 14, 0.1, 0.006, "soil")
        P(0, SCENE_Y, Z, SCENE_W, 0.1, 0.006, "soil")
        stones(m, [(-1.6, -2.1, 0.2), (-1.3, -2.05, -0.2), (1.5, -2.1, 0.3)])
        woodpile(m, 1.9, -1.9, Z, rot=0.5, n=5)
        sack(m, 0.2, -2.1, Z)
    elif n == 2:
        arc_boxes(m, R_OUT, 14, 0.22, 0.05, "stone_dark")
        arc_boxes(m, R_IN, 12, 0.18, 0.04, "stone_dark")
        for k in range(1, 6):
            (x0, y0), _ = on_arc(R_IN, PI * k / 6)
            (x1, y1), _ = on_arc(R_OUT, PI * k / 6)
            P((x0 + x1) / 2, (y0 + y1) / 2, Z, math.hypot(x1 - x0, y1 - y0), 0.14, 0.04, "stone_dark", rot=math.atan2(y1 - y0, x1 - x0))
        P(0, SCENE_Y, Z, SCENE_W, SCENE_D, 0.05, "stone_dark")
        stones(m, [(-1.7, -2.1, 0.1), (1.6, -2.05, -0.3)])
        woodpile(m, 0.4, -2.05, Z, rot=0.1, n=5)
    elif n == 3:
        # walls done: the arcade round, the spokes, the stage wall; the arches still on their timber
        theatre_arcade(m, set())
        theatre_spokes(m, 0.45)
        theatre_scene(m, 0.7)
        for i in range(14):
            (x, y), rot = on_arc(R_OUT + 0.16, PI * (i + 0.5) / 14)
            P(x, y, Z, 0.05, 0.05, 0.5, "timber", rot=rot)
        stones(m, [(1.3, -2.1, 0.2)])
    else:
        # seating done: the tiers in place, the stage building still a bare wall
        theatre_arcade(m, set(range(14)))
        theatre_seats(m, TIERS)
        P(0, 0.3, Z, 1.0, 0.7, 0.012, "soil")
        theatre_scene(m, 0.7)
        stones(m, [(1.5, 1.3, 0.2), (-1.5, 1.2, -0.2)])
        woodpile(m, -1.9, 1.6, Z, rot=0.3, n=4)
    return m


def greattheatre():
    m = Model("greattheatre")
    theatre_yard(m)
    P = m.plain_box
    theatre_arcade(m, set(range(14)))
    theatre_seats(m, TIERS)
    # a paved orchestra, and the stage before the stage building
    for k, r in enumerate((0.15, 0.35, 0.55, 0.7)):
        arc_boxes(m, r, 10, 0.2, 0.014, "paving", z0=Z)
    P(TC[0], TC[1] + 0.62, Z, 2.3, 0.6, 0.022, "paving")
    P(0, SCENE_Y - 0.7, Z, SCENE_W - 0.8, 0.45, 0.1, "timber_light")
    theatre_scene(m, 1.0, columns=True)
    # the gallery along the top of the outer wall: columns on the rim with a cornice over them
    for i in range(15):
        (x, y), _ = on_arc(R_OUT - 0.04, PI * i / 14)
        gcol(m, x, y, Z + T_WALL, 0.3, r=0.03)
    arc_boxes(m, R_OUT - 0.04, 28, 0.14, 0.035, "marble", z0=Z + T_WALL + 0.3)
    # awning posts on the rim, and potted shrubs at the door ends
    for s in (-1, 1):
        potted(m, s * 2.1, TC[1] + 0.15, Z, s=1.8)
    return m


BUILDERS = {"cryptoporticus_stage%d" % n: (lambda n=n: cryptoporticus_stage(n)) for n in (1, 2, 3, 4)}
BUILDERS["cryptoporticus"] = cryptoporticus
for _n in (1, 2, 3, 4):
    BUILDERS["greattheatre_stage%d" % _n] = (lambda n=_n: theatre_stage(n))
BUILDERS["greattheatre"] = greattheatre

if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name, build in BUILDERS.items():
        # a bare name asks for the stages and the finished work together
        if wanted and not any(name == w or name.startswith(w + "_") for w in wanted):
            continue
        path = build().export(OUT)
        print("exported", os.path.basename(path), os.path.getsize(path))
