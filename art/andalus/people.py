"""Figures and the ship of al-Andalus, which the Norse meet as traders and as raiders (a neighbour, never played).

Caravan: a merchant in an indigo robe and white turban leading a laden donkey. Raider: a turbaned fighter with a
leather shield and a curved sword. Ship: a slim qarib under a lateen sail. Writes public/models/andalus.

Run: blender -b -P art/andalus/people.py [-- walker_caravan walker_raider walker_raider_bow walker_raider_horse ship]   (figures need Blender's MPFB extension)
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "norse"))  # kit and ships
sys.path.insert(0, os.path.join(HERE, ".."))  # first, so `people` is Rome's and not a script of the same name
import common  # noqa: E402
import people  # noqa: E402
from mathutils import Vector  # noqa: E402

OUT = os.path.join(HERE, "..", "..", "public", "models", "andalus")

common.PALETTE.update({"hair": "#2a1d14", "hair_grey": "#8d8880", "tunic_ochre": "#d2a03a", "tunic_wool": "#2f4a78", "tunic_blue": "#2c4a7a"})
common.PALETTE.setdefault("turban", "#efe9db")


class AndalusFigure(people.Figure):
    def accessories(self):
        if self.role.startswith("raider"):
            self.raider()
            return
        super().accessories()
        self.turban()

    def turban(self):
        """White cloth wound round the head in two bands."""
        m = people.Model("turban")
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        rx, ry = self.head_rx + 0.0055, self.head_ry + 0.0055
        sy = ry / rx
        z = ht - 0.034
        m.lathe(hx, hy, [(z, rx), (z + 0.01, rx + 0.004), (z + 0.02, rx + 0.001), (z + 0.03, rx * 0.8), (z + 0.036, rx * 0.4), (z + 0.038, 0.002)], "turban", n=12, sy=sy)
        m.lathe(hx, hy, [(z + 0.012, rx + 0.0055), (z + 0.017, rx + 0.0055)], "tunic_ochre", n=12, sy=sy)
        for verts, faces, mat in m.parts:
            self.add(verts, faces, mat, smooth=True)

    def raider(self):
        """A turbaned fighter: beard, wide sash, leather shield (adarga) on the left arm, a curved sword in the right hand."""
        m = people.Model("acc")
        left, right = self.hands[1], self.hands[-1]
        belt = self.belt
        dirs, cyc = self.skirt[2], self.skirt[3]
        self._beard("hair")
        row = [r + 0.0036 for r in self._skirt_radius(belt)]
        self._rings([belt - 0.007, belt + 0.007], [row, row], dirs, cyc, "leather", smooth=False, kind=4)
        self.turban()
        if self.role == "raider_bow":
            self._bow(left)
            for verts, faces, mat in m.parts:
                self.add(verts, faces, mat)
            return
        sx, sz_ = left.x + 0.004, left.z + 0.04
        cy_ = left.y - 0.004
        self.spin((sx, cy_, sz_), (1, 0, 0), [(0.0, 0.03), (0.004, 0.03), (0.0055, 0.027)], "leather", n=10, sq=1.25)
        self.spin((sx + 0.0045, cy_, sz_), (1, 0, 0), [(0.0, 0.0215), (0.0025, 0.021), (0.0035, 0.014)], "warpaint", n=10, sq=1.25)
        self.spin((sx + 0.007, cy_, sz_), (1, 0, 0), [(0.0, 0.0125), (0.004, 0.0095), (0.0075, 0.003)], "bronze", n=8)
        g = Vector((right.x, right.y - 0.004, right.z + 0.009))
        # the blade curves forward and up
        pts = [g + Vector(d) for d in ((0, -0.006, 0.0), (0, -0.03, 0.004), (0, -0.054, 0.014), (0, -0.07, 0.03), (0, -0.075, 0.046))]
        for (a, b), h in zip(zip(pts, pts[1:]), (0.01, 0.011, 0.009, 0.007)):
            m.beam(tuple(a), tuple(b), 0.003, h, "iron")
        m.beam(tuple(g + Vector((0, 0.01, 0.001))), tuple(pts[0]), 0.005, 0.006, "bronze")
        m.beam(tuple(g + Vector((0, 0.012, -0.004))), tuple(g + Vector((0, 0.008, -0.004))), 0.005, 0.012, "bronze")
        for verts, faces, mat in m.parts:
            self.add(verts, faces, mat)


def qarib():
    """A slim sea-going qarib: a low hull with a high pointed bow, a lateen sail on a long slanted yard, a steering oar."""
    import ships
    from kit import Model, rod, sheet
    m = Model("ship")
    secs = [(-0.74, 0.01, 0.2, 0.03), (-0.6, 0.07, 0.12, -0.02), (-0.34, 0.14, 0.09, -0.055), (0.0, 0.17, 0.08, -0.065),
            (0.34, 0.15, 0.085, -0.055), (0.56, 0.09, 0.1, -0.02), (0.7, 0.03, 0.15, 0.02)]
    ships.loft(m, secs, "plank", "timber_light")
    for k in range(len(secs) - 1):
        (y0, w0, t0, _), (y1, w1, t1, _) = secs[k], secs[k + 1]
        for sx in (-1, 1):
            m.beam((sx * w0, y0, t0 * 0.6), (sx * w1, y1, t1 * 0.6), 0.012, 0.022, "tunic_teal")
            m.beam((sx * w0 * 0.97, y0, t0), (sx * w1 * 0.97, y1, t1), 0.018, 0.014, "timber")
    rod(m, (0, -0.68, 0.13), (0, -0.78, 0.3), 0.022, "timber_light", n=6, r1=0.012)
    rod(m, (0, 0.66, 0.15), (0, 0.72, 0.26), 0.02, "timber_light", n=6, r1=0.014)
    # mast leaning forward, a long yard slanted across it and a triangular sail
    rod(m, (0, -0.1, 0.06), (0, -0.14, 0.7), 0.018, "timber", n=8, r1=0.012)
    rod(m, (0, -0.62, 0.15), (0, 0.4, 0.8), 0.012, "timber_light", n=6)
    cols = 6
    for i in range(cols):
        u0, u1 = i / cols, (i + 1) / cols
        pts = lambda u: ((0, -0.62 + (0.4 + 0.62) * u, 0.15 + 0.65 * u), (0, -0.55 + 1.0 * u * 0.2, 0.12))
        for b in (0, 1):
            pass
        a0, b0 = pts(u0)
        a1, b1 = pts(u1)
        bell = 0.05 * math.sin(math.pi * (u0 + u1) / 2)
        top0, top1 = (a0[0] + bell, a0[1], a0[2] - 0.01), (a1[0] + bell, a1[1], a1[2] - 0.01)
        low0, low1 = (b0[0] + bell * 1.4, -0.4 + 0.5 * u0, 0.14), (b1[0] + bell * 1.4, -0.4 + 0.5 * u1, 0.14)
        sheet(m, top0, top1, low1, low0, "turban" if i % 2 else "linen", t=0.006)
    m.beam((0.17, 0.4, 0.16), (0.24, 0.66, -0.06), 0.016, 0.014, "timber_light")
    m.plain_box(0.24, 0.68, -0.1, 0.02, 0.07, 0.1, "plank")
    m.gable(0, 0.4, 0.1, 0.22, 0.3, 0.07, "linen", axis="y", fill="timber")
    return m


def run_ship():
    from kit import run
    run({"ship": qarib})


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    want = lambda n: not argv or n in argv
    for role in ("caravan", "raider", "raider_bow", "raider_horse"):
        if want("walker_" + role):
            fig = AndalusFigure(role)
            fig.build()
            path, tris = fig.export(OUT)
            print("exported", os.path.basename(path), tris, os.path.getsize(path))
    if want("ship"):
        import kit
        kit.OUT = OUT
        run_ship()
