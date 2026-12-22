"""Norse walking figures: the same MakeHuman bodies as Rome's people, dressed as the North dressed.

Wool tunics dyed with madder, woad and weld; fair and red hair; beards on the men; the warriors
get a conical helm, a round painted shield and an axe or spear instead of Rome's falcata.
Writes public/models/norse/walker_<role>.glb for every role the game asks for.

Run: blender -b -P art/norse/people.py [-- peasant raider ...]   (needs the MPFB extension enabled)
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
import common  # noqa: E402
import people  # noqa: E402
from mathutils import Vector  # noqa: E402

OUT = os.path.join(HERE, "..", "..", "public", "models", "norse")

# the North's colours: undyed wool, madder red, woad blue, weld yellow, lichen green, fair hair
common.PALETTE.update({
    "hair": "#b58a45", "hair_grey": "#8d8880",
    "tunic_cream": "#cdc2a2", "tunic_brown": "#80613f", "tunic_blue": "#35577f", "tunic_green": "#5a7a44",
    "tunic_red": "#a4402c", "tunic_white": "#e3ddcf", "tunic_purple": "#5d4570", "tunic_drab": "#8a7a5e",
    "tunic_paleblue": "#8fb0c4", "tunic_ochre": "#c4962f", "tunic_violet": "#6a4f8c", "tunic_dark": "#3f3733",
    "tunic_slate": "#566b82", "tunic_undyed": "#b4a98d", "tunic_racing": "#4b8a52", "tunic_sack": "#a58c62", "tunic_wool": "#4a3f38",
})

common.PALETTE.setdefault("fur", "#7a5c40")

# who wears a beard: the grown men; women, boys and the young keep a clean chin
BEARDED = {"settler", "cart", "prefect", "taxman", "homeless", "leaver", "gladiator", "engineer", "porter", "caravan", "peasant", "charioteer", "enslaved"}


class NorseFigure(people.Figure):
    def accessories(self):
        if self.role in ("raider", "soldier"):
            self.warrior()
            return
        super().accessories()
        if self.role in BEARDED:
            self._beard("hair")

    def warrior(self):
        """A Norse fighter. The raider goes bare-headed with a braid and an axe; the housecarl (soldier) wears a
        conical helm with a nasal bar, a mail shirt and carries a spear."""
        m = people.Model("acc")
        role = self.role
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        left, right = self.hands[1], self.hands[-1]
        belt = self.belt
        above = lambda z: ((0, 0, z), (0, 0, -1))
        dirs, cyc = self.skirt[2], self.skirt[3]
        self._beard("hair")
        if role == "soldier":
            self.overlay("tunic_mail", 0.0022, [above(belt - 0.004)])
            n = len(dirs)
            self.panel(list(range(n + 1)), belt + 0.004, self.hem + 0.03, ["tunic_mail"], extra=0.0024, steps=2)
            rx, ry, rz = self.head_rx + 0.006, self.head_ry + 0.006, 0.0235
            cz = ht - 0.0205
            self._dome(rx, ry, rz, cz, mat="iron")
            m.lathe(hx, hy, [(cz - 0.002, rx + 0.0025), (cz + 0.001, rx + 0.0025)], "iron", n=10, sy=ry / rx)
            self.spin((hx, hy, cz + rz - 0.004), (0, 0, 1), [(0.0, 0.005), (0.008, 0.0035), (0.016, 0.0012)], "iron", n=8)
            m.plain_box(hx, hy - ry - 0.003, cz - 0.01, 0.004, 0.003, 0.026, "iron")  # the nasal
        else:
            self.blob((hx, hy + self.head_ry * 0.72, ht - 0.043), (0.0172, 0.0125, 0.03), "hair", seg=8, rings=6)
            row = [r + 0.0034 for r in self._skirt_radius(belt)]
            self._rings([belt - 0.006, belt + 0.006], [row, row], dirs, cyc, "leather", smooth=False, kind=4)
            self.overlay("fur", 0.0026, [(Vector((0, 0, self.chest_z - 0.002)) - Vector((-1, 0, 1)).normalized() * 0.004, Vector((1, 0, -1)).normalized()), above(belt + 0.004)])
        # round shield on the left arm: wooden face, painted in the clan's colour, iron boss
        sx, sz_ = left.x + 0.004, left.z + 0.04
        cy_ = left.y - 0.004
        self.spin((sx, cy_, sz_), (1, 0, 0), [(0.0, 0.03), (0.004, 0.03), (0.0055, 0.027)], "leather", n=12)
        self.spin((sx + 0.0045, cy_, sz_), (1, 0, 0), [(0.0, 0.0215), (0.0025, 0.021), (0.0035, 0.014)], "shield_red" if role == "raider" else "warpaint", n=12)
        self.spin((sx + 0.007, cy_, sz_), (1, 0, 0), [(0.0, 0.0125), (0.004, 0.0095), (0.0075, 0.003)], "iron", n=8)
        g = Vector((right.x, right.y - 0.004, right.z + 0.009))
        if role == "soldier":
            px, py = right.x - 0.01, right.y - 0.015
            m.plain_box(px, py, 0.0, 0.006, 0.006, 0.296, "timber")
            self.spin((px, py, 0.294), (0, 0, 1), [(0.0, 0.004), (0.006, 0.0075), (0.014, 0.005), (0.034, 0.0006)], "iron", n=4, smooth=False, sq=0.45)
        else:
            # a bearded axe: a haft carried upright with the blade at the top
            m.plain_box(g.x - 0.004, g.y - 0.006, g.z - 0.03, 0.005, 0.005, 0.12, "leather")
            m.beam((g.x - 0.004, g.y - 0.006, g.z + 0.075), (g.x - 0.004, g.y - 0.034, g.z + 0.082), 0.004, 0.022, "iron")
        for verts, faces, mat in m.parts:
            self.add(verts, faces, mat, smooth=mat in ("linen", "ochre", "thatch"))


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    only = [a for a in argv if a in people.ROLES] or list(people.ROLES)
    for role in only:
        fig = NorseFigure(role)
        fig.build()
        path, tris = fig.export(OUT)
        print("exported", os.path.basename(path), tris, os.path.getsize(path))
