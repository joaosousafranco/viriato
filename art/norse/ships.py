"""Norse ships: the longship under sail at sea (`ship`, which the game sails), moored with its sail furled,
hauled out for the winter on rollers, and the broad cargo knarr.

Waterline is z = 0; the bow is -Y, as in Rome's ship. Parts are written by `longship(m, ...)` so the boat shed
can put the same hull into its berths.

Run: blender -b -P art/norse/ships.py [-- ship longship_moored ...]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: E402,F401,F403
from kit import Model, rod, run, sheet, barrel, sack  # noqa: E402

FACES = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
LONGSHIP = [(-0.84, 0.01, 0.24, 0.05), (-0.72, 0.055, 0.125, -0.005), (-0.45, 0.125, 0.09, -0.045), (-0.1, 0.16, 0.078, -0.058),
            (0.25, 0.14, 0.082, -0.05), (0.55, 0.09, 0.105, -0.02), (0.82, 0.012, 0.24, 0.05)]
KNARR = [(-0.62, 0.015, 0.2, 0.03), (-0.5, 0.1, 0.14, -0.04), (-0.28, 0.2, 0.11, -0.08), (0.0, 0.24, 0.1, -0.09),
         (0.28, 0.21, 0.11, -0.08), (0.48, 0.12, 0.15, -0.03), (0.6, 0.02, 0.2, 0.03)]


def loft(m, sections, mat_side, mat_deck, cx=0.0, cy=0.0, z0=0.0, s=1.0, flip=1):
    """A hull through cross-sections (y, half width, gunwale height, keel depth), bow first."""
    def ring(y, w, top, keel):
        return [(0.0, y, keel), (w * 0.72, y, keel * 0.45), (w, y, top * 0.45), (w * 0.96, y, top), (-w * 0.96, y, top), (-w, y, top * 0.45), (-w * 0.72, y, keel * 0.45)]

    rings = [ring(*sec) for sec in sections]
    n = len(rings[0])
    tf = lambda v: (cx + v[0] * s, cy + v[1] * s * flip, z0 + v[2] * s)
    verts = [tf(v) for r in rings for v in r]
    sides, decks = [], []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            (decks if i == 3 else sides).append((k * n + i, (k + 1) * n + i, (k + 1) * n + j, k * n + j))
    ends = [tuple(range(n)), tuple(reversed(range((len(rings) - 1) * n, len(rings) * n)))]
    m._add(verts, sides + ends, mat_side)
    m._add(list(verts), decks, mat_deck)


def longship(m, state="sail", cx=0.0, cy=0.0, z0=0.0, s=1.0, flip=1, sections=LONGSHIP, shields=True):
    """The longship in one of its states: 'sail' (sail set, oars shipped), 'moored' (sail furled, tent up), 'bare' (hull only)."""
    P = lambda x, y, z: (cx + x * s, cy + y * s * flip, z0 + z * s)
    loft(m, sections, "tarred_light", "plank", cx, cy, z0, s, flip)
    top = lambda y: [t for (yy, w, t, k) in sections if abs(yy - y) < 1e-6][0]
    # strakes, a painted band and the rubbing rail along each side
    for k in range(len(sections) - 1):
        (y0, w0, t0, _), (y1, w1, t1, _) = sections[k], sections[k + 1]
        for sx in (-1, 1):
            m.beam(P(sx * w0, y0, t0 * 0.6), P(sx * w1, y1, t1 * 0.6), 0.012 * s, 0.022 * s, "sail_red")
            m.beam(P(sx * w0 * 0.97, y0, t0), P(sx * w1 * 0.97, y1, t1), 0.018 * s, 0.014 * s, "tarred")
    # stem and stern posts curling up; the beast's head at the bow
    for sgn, yy in ((-1, sections[0][0]), (1, sections[-1][0])):
        pts = [(0, yy * 0.96, 0.15), (0, yy * 1.0, 0.26), (0, yy * 1.03, 0.34), (0, yy * 1.0, 0.4)]
        if sgn > 0:
            pts = [(0, yy * 0.96, 0.15), (0, yy * 1.0, 0.25), (0, yy * 1.02, 0.34), (0, yy * 0.98, 0.42)]
        for a, b in zip(pts, pts[1:]):
            rod(m, P(*a), P(*b), 0.022 * s, "tarred_light", n=6, r1=0.016 * s)
    hx = P(0, sections[0][0] * 1.0, 0.4)
    m.ball(hx[0], hx[1], hx[2], 0.034 * s, "gold", sz=1.1, seg=7, rings=4)
    m.beam(P(0, sections[0][0] * 1.0, 0.4), P(0, sections[0][0] * 1.0 + 0.07 * -flip, 0.37), 0.018 * s, 0.014 * s, "gold")
    # shields hung along the gunwale, alternately red and straw
    if shields:
        for i in range(9):
            y = -0.5 + i * 0.125
            for sx in (-1, 1):
                w = max(w for (yy, w, t, k) in sections) * 0.94
                m.ball(*P(sx * (w + 0.01), y, 0.1), 0.034 * s, "shield_red" if i % 2 else "sail", sz=0.18, seg=8, rings=4)
    # thwarts and a keelson
    for i in range(8):
        m.plain_box(*P(0, -0.5 + i * 0.145, 0.06), 0.3 * s, 0.018 * s, 0.012 * s, "plank")
    # steering oar at the stern, starboard side
    m.beam(P(0.17, 0.62, 0.16), P(0.24, 0.86, -0.07), 0.016 * s, 0.014 * s, "tarred_light")
    m.plain_box(*P(0.24, 0.88, -0.1), 0.02 * s, 0.07 * s, 0.1 * s, "plank")
    if state == "bare":
        return
    mast = lambda z: P(0, -0.05, z)
    if state == "sail":
        rod(m, mast(0.0), mast(1.05), 0.02 * s, "tarred_light", n=8, r1=0.013 * s)
        rod(m, P(-0.4, -0.06, 0.86), P(0.4, -0.06, 0.86), 0.013 * s, "tarred_light", n=6)
        # the square sail, bellied forward, in broad red and straw stripes
        cols, rows = 8, 5

        def cloth(u, v, back):
            x = (u - 0.5) * 0.74 * (0.95 + 0.05 * v)
            z = 0.36 + v * 0.5
            y = -0.06 - math.sin(u * math.pi) * (0.12 - 0.05 * v) + (0.006 if back else 0.0)
            return P(x, y, z)
        for i in range(cols):
            u0, u1 = i / cols, (i + 1) / cols
            for j in range(rows):
                v0, v1 = j / rows, (j + 1) / rows
                vs = [cloth(u, v, b) for b in (False, True) for (u, v) in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
                m._add(vs, FACES, "sail_red" if i % 2 == 0 else "sail")
        for sx in (-1, 1):
            m.beam(P(sx * 0.33, -0.1, 0.36), P(sx * 0.18, -0.4, 0.1), 0.005 * s, 0.005 * s, "dark")
        for p in ((0, -0.8, 0.22), (0, 0.8, 0.22), (-0.15, 0.1, 0.09), (0.15, 0.1, 0.09)):
            m.beam(mast(1.03), P(*p), 0.005 * s, 0.005 * s, "dark")
    else:
        # moored: the mast lowered along the boat in its crutch, the sail furled, a tent of hide over the middle
        rod(m, P(0, -0.7, 0.2), P(0, 0.5, 0.2), 0.019 * s, "tarred_light", n=8)
        rod(m, P(-0.24, 0.0, 0.2), P(0.24, 0.0, 0.2), 0.011 * s, "tarred_light", n=5)
        m.beam(P(0, -0.55, 0.214), P(0, 0.2, 0.214), 0.05 * s, 0.03 * s, "sail")
        m.gable(cx + 0.0, cy + 0.28 * s * flip, z0 + 0.1 * s, 0.3 * s, 0.38 * s, 0.14 * s, "hide", axis="y", fill="hide_dark", overhang=0.01)
        for dy in (-1, 1):
            m.plain_box(*P(0, -0.5 + dy * 0.0, 0.2), 0.012 * s, 0.012 * s, 0.1 * s, "tarred_light")
        # oars stacked on the thwarts
        for sx in (-1, 1):
            m.beam(P(sx * 0.07, -0.55, 0.12), P(sx * 0.07, 0.1, 0.12), 0.011 * s, 0.011 * s, "tarred_light")


def longship_sail():
    m = Model("ship")
    longship(m, "sail")
    return m


def longship_moored():
    m = Model("ship_moored")
    longship(m, "moored")
    return m


def longship_hauled():
    """Hauled out for winter: the hull on timber rollers and props, the mast down, an awning of hide stretched over it."""
    m = Model("ship_hauled")
    z0 = 0.09
    longship(m, "bare", z0=z0 + 0.06, shields=False)
    for i in range(7):
        y = -0.6 + i * 0.2
        rod(m, (-0.14, y, 0.0), (0.14, y, 0.0), 0.03, "tarred", n=7)
    for sx in (-1, 1):
        m.beam((sx * 0.2, -0.7, 0.0), (sx * 0.2, 0.7, 0.0), 0.03, 0.04, "tarred_light")
    for i in range(4):
        for sx in (-1, 1):
            y = -0.45 + i * 0.3
            m.beam((sx * 0.3, y, 0.0), (sx * 0.14, y, 0.22), 0.02, 0.02, "tarred_light")
    rod(m, (0, -0.7, 0.3), (0, 0.5, 0.3), 0.019, "tarred_light", n=8)
    m.gable(0.0, 0.0, 0.28, 0.4, 1.3, 0.16, "hide", axis="y", fill="hide_dark", overhang=0.01)
    return m


def knarr():
    """The broad cargo ship: deeper and shorter, a half-deck fore and aft, bales and casks in the hold, one square sail."""
    m = Model("knarr")
    longship(m, "sail", sections=KNARR, shields=False, s=1.0)
    for i in range(3):
        for j in range(2):
            barrel(m, -0.1 + i * 0.1, -0.3 + j * 0.16, 0.06, 0.9)
    for i in range(3):
        sack(m, 0.1, 0.0 + i * 0.1, 0.06)
    return m


BUILDERS = {"ship": longship_sail, "ship_moored": longship_moored, "ship_hauled": longship_hauled, "knarr": knarr}

if __name__ == "__main__":
    run(BUILDERS)
