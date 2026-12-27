"""Norse walking figures: the same MakeHuman bodies as Rome's people, dressed as the North dressed.

Every role has its own Norse dress, not Rome's recoloured: trousers and wrapped shins, long sleeves, leather shoes,
cloaks, hoods and fur caps; the women in a strap dress with two brooches; no straw hats, togas or laurels.
Writes public/models/norse/walker_<role>.glb for every role the game asks for.

Run: blender -b -P art/norse/people.py [-- peasant raider ...]   (needs the MPFB extension enabled)
"""
import math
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

# cloth and leather of the legs and arms. These names are drawn flat, so the walk shader swings them with the limbs.
common.PALETTE.update({"trouser": "#5d5446", "wrap": "#b4a78a"})
# cloaks, hoods and caps are "tunic_*": textured, so they stay on the body while the arm under them swings
common.PALETTE.update({"tunic_fur": "#6d5138", "tunic_moss": "#44553a", "tunic_rust": "#8a4a2c", "tunic_pale": "#d8d2bd"})

# who wears a beard: the grown men; women, boys and the young keep a clean chin
BEARDED = {"settler", "cart", "prefect", "taxman", "homeless", "leaver", "gladiator", "engineer", "porter", "caravan", "peasant",
           "charioteer", "enslaved", "priest", "doctor", "teacher", "librarian", "barber", "actor"}

# a shorter tunic than Rome's, ending where the hip pivot of the walk begins
people.TUNIC_HEM = 0.094

WOMAN = dict(gender=0.0, age=0.5, muscle=0.4, weight=0.5)
# what Rome's table says that the North says otherwise: nobody's robe but the women's dress and the priest's coat
DRESS = {
    "buyer": dict(tunic="tunic_blue", robe=True, bun=False),
    "seller": dict(tunic="tunic_rust", robe=True, bun=False, macro=WOMAN, h=0.95),
    "priest": dict(tunic="tunic_pale", robe=True, grey=True),
    "taxman": dict(robe=False),
    "doctor": dict(tunic="tunic_green", robe=False),
    "teacher": dict(robe=False),
    "librarian": dict(robe=False),
    "gladiator": dict(tunic="tunic_drab"),
    "caravan": dict(tris=1500),
}
for _role, _over in DRESS.items():
    people.ROLES[_role] = dict(people.ROLES[_role], **_over)

above = lambda z: ((0, 0, z), (0, 0, -1))
below = lambda z: ((0, 0, z), (0, 0, 1))
right_of = lambda x: ((x, 0, 0), (-1, 0, 0))
left_of = lambda x: ((x, 0, 0), (1, 0, 0))


class NorseFigure(people.Figure):
    def accessories(self):
        role = self.role
        self.dress()
        if role in BEARDED:
            self._beard("hair_grey" if self.spec.get("grey") else "hair")
        m = people.Model("acc")
        if role in ("raider", "soldier", "raider_bow", "raider_horse"):
            self.warrior(m)
        elif role in ("cart", "homeless", "leaver"):
            super().accessories()
            if role == "cart":
                self.hood("tunic_moss")
        elif role != "enslaved":
            getattr(self, role)(m)
        for verts, faces, mat in m.parts:
            self.add(verts, faces, mat, smooth=mat in ("linen", "tunic_sack"))

    # ------------------------------------------------------------------ what everyone wears
    def dress(self):
        """Long sleeves, trousers, shins wrapped and leather shoes. The barefoot keep their bare legs."""
        for s in (-1, 1):
            if self.role != "gladiator":
                sleeve = "sleeve_" + self.spec["tunic"][6:]
                common.PALETTE[sleeve] = common.PALETTE[self.spec["tunic"]]
                people.FLAT += () if sleeve in people.FLAT else (sleeve,)
                self._recolour(1, s, self.hands[s].z + 0.02, self.sleeve, sleeve)
            if not self.spec.get("barefoot"):
                self._recolour(2, s, -0.01, 0.022, "leather")
                self._recolour(2, s, 0.026, 0.038, "wrap")
                if self.role != "caravan":
                    self._recolour(2, s, 0.042, 0.054, "wrap")
                self._recolour(2, s, 0.022, self.hem + 0.004, "trouser")

    def belted(self, mat="leather", half=0.005):
        dirs, cyc = self.skirt[2], self.skirt[3]
        row = [r + 0.0034 for r in self._skirt_radius(self.belt)]
        # textured: a flat belt would swing with the arms
        self._rings([self.belt - half, self.belt + half], [row, row], dirs, cyc, "hide_dark" if mat == "leather" else mat, smooth=False, kind=4)

    def cloak(self, m, mat):
        """A cloak down the back, pinned with a brooch on one shoulder."""
        mid_y = (self.front_y + self.back_y) / 2
        if self.role != "caravan":  # his pony already costs what a figure may weigh
            self.overlay(mat, 0.0026, [((0, mid_y - 0.002, 0), (0, 1, 0)), above(self.belt - 0.004)])
            self.overlay(mat, 0.0026, [((0, mid_y - 0.002, 0), (0, -1, 0)), above(self.chest_z - 0.006), right_of(0.006)])
        self.panel([0, 1, 2, 3, 4, 5, 6, 7], self.sleeve if self.role == "caravan" else self.belt + 0.005, self.hem - 0.006, [mat], extra=0.0048, steps=3)
        m.ball(0.015, self.front_y - 0.004, self.sleeve - 0.008, 0.0055, "bronze", seg=8, rings=5)

    def hood(self, mat):
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        self.blob((hx, hy + 0.006, ht - 0.026), (self.head_rx + 0.0075, self.head_ry + 0.0075, 0.035), mat, seg=10, rings=7,
                  keep=lambda p: not (p.y < hy - self.head_ry * 0.25 and p.z < ht - 0.004))
        self.spin((hx, hy + self.head_ry + 0.002, ht - 0.026), (0, 0.8, -0.5), [(0.0, 0.012), (0.022, 0.001)], mat, n=6)

    def fur_cap(self, m):
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        rx, ry = self.head_rx + 0.0065, self.head_ry + 0.0065
        cz = ht - 0.019
        self._dome(rx, ry, 0.027, cz, mat="tunic_fur")
        m.lathe(hx, hy, [(cz - 0.005, rx + 0.002), (cz, rx + 0.005), (cz + 0.005, rx + 0.001)], "tunic_fur", n=10, sy=ry / rx)

    def braid(self):
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        for k, r in enumerate((0.0105, 0.0095, 0.0085, 0.0075, 0.006)):
            self.blob((hx, hy + self.head_ry * 0.85 + 0.0015 * k, ht - 0.04 - 0.014 * k), (r, r, 0.01), "hair", seg=6, rings=4)

    def headscarf(self, mat):
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        self.blob((hx, hy + 0.003, ht - 0.018), (self.head_rx + 0.0055, self.head_ry + 0.0055, 0.024), mat, seg=10, rings=6,
                  keep=lambda p: not (p.y < hy - self.head_ry * 0.35 and p.z < ht - 0.008))
        self.spin((hx, hy + self.head_ry + 0.002, ht - 0.026), (0, 0.45, -1), [(0.0, 0.011), (0.03, 0.0015)], mat, n=6)

    def strap_dress(self, m, apron):
        """The long dress with an apron hung on two straps from a pair of brooches."""
        belt, chest = self.belt, self.chest_z
        mid_y = (self.front_y + self.back_y) / 2
        self.panel([8, 9, 10, 11, 12, 13], belt + 0.004, self.hem + 0.02, [apron], extra=0.0026, steps=4)
        self.panel([1, 2, 3, 4, 5, 6], belt + 0.004, self.hem + 0.02, [apron], extra=0.0026, steps=4)
        self.overlay(apron, 0.0018, [((0, mid_y - 0.004, 0), (0, 1, 0)), right_of(-0.015), left_of(0.015),
                                     above(belt + 0.003), below(chest + 0.008)])
        for s in (-1, 1):
            lo, hi = sorted((s * 0.0095, s * 0.0145))
            self.overlay(apron, 0.0018, [right_of(lo), left_of(hi), above(chest + 0.008)])
            self.spin((s * 0.012, self.front_y - 0.001, chest + 0.01), (0, -1, 0), [(0.0, 0.0058), (0.003, 0.0045), (0.0045, 0.001)], "bronze", n=8)
        for i, x in enumerate((-0.006, 0.0, 0.006)):  # a string of beads between the brooches
            m.ball(x, self.front_y - 0.004, chest + 0.004 - (0.002 if i == 1 else 0), 0.0028, ("warpaint", "bronze", "iron")[i], seg=6, rings=4)

    def basket(self, m, hand, fill):
        """A basket hung from the hand."""
        z = hand.z - 0.034
        m.lathe(hand.x + 0.012, hand.y, [(z, 0.012), (z + 0.018, 0.019), (z + 0.02, 0.0185)], "timber_light", n=9)
        m.ball(hand.x + 0.012, hand.y, z + 0.02, 0.0165, fill, sz=0.5, seg=8, rings=5)
        for s in (-1, 1):
            m.beam((hand.x + 0.012, hand.y + s * 0.017, z + 0.02), (hand.x + 0.004, hand.y, hand.z + 0.006), 0.002, 0.002, "leather")

    def shield(self, m, face):
        """Round shield on the left arm: wooden face painted in the clan's colour, iron boss."""
        left = self.hands[1]
        sx, sz_, cy_ = left.x + 0.004, left.z + 0.04, left.y - 0.004
        self.spin((sx, cy_, sz_), (1, 0, 0), [(0.0, 0.03), (0.004, 0.03), (0.0055, 0.027)], "leather", n=12)
        self.spin((sx + 0.0045, cy_, sz_), (1, 0, 0), [(0.0, 0.0215), (0.0025, 0.021), (0.0035, 0.014)], face, n=12)
        self.spin((sx + 0.007, cy_, sz_), (1, 0, 0), [(0.0, 0.0125), (0.004, 0.0095), (0.0075, 0.003)], "iron", n=8)

    def spear(self, m):
        right = self.hands[-1]
        px, py = right.x - 0.01, right.y - 0.015
        m.plain_box(px, py, 0.0, 0.006, 0.006, 0.296, "timber")
        self.spin((px, py, 0.294), (0, 0, 1), [(0.0, 0.004), (0.006, 0.0075), (0.014, 0.005), (0.034, 0.0006)], "iron", n=4, smooth=False, sq=0.45)

    # ------------------------------------------------------------------ the fighters
    def warrior(self, m):
        """A Norse fighter. The raider goes bare-headed with a braid and an axe; the housecarl (soldier) and the
        rider wear a conical helm with a nasal bar and carry a spear; the bowman has a fur cap and a quiver."""
        role = self.role
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        right = self.hands[-1]
        belt = self.belt
        dirs = self.skirt[2]
        if role in ("soldier", "raider_horse"):
            self.overlay("tunic_mail", 0.0022, [above(belt - 0.004)])
            self.panel(list(range(len(dirs) + 1)), belt + 0.004, self.hem + 0.012, ["tunic_mail"], extra=0.0024, steps=2)
            rx, ry, rz = self.head_rx + 0.006, self.head_ry + 0.006, 0.0235
            cz = ht - 0.0205
            self._dome(rx, ry, rz, cz, mat="iron")
            m.lathe(hx, hy, [(cz - 0.002, rx + 0.0025), (cz + 0.001, rx + 0.0025)], "iron", n=10, sy=ry / rx)
            self.spin((hx, hy, cz + rz - 0.004), (0, 0, 1), [(0.0, 0.005), (0.008, 0.0035), (0.016, 0.0012)], "iron", n=8)
            m.plain_box(hx, hy - ry - 0.003, cz - 0.01, 0.004, 0.003, 0.026, "iron")  # the nasal
            self.shield(m, "warpaint" if role == "soldier" else "shield_red")
            self.spear(m)
            return
        self.belted()
        self.overlay("hide", 0.0026, [(Vector((0, 0, self.chest_z - 0.002)) - Vector((-1, 0, 1)).normalized() * 0.004, Vector((1, 0, -1)).normalized()), above(belt + 0.004)])
        if role == "raider_bow":
            self.fur_cap(m)
            self._bow(self.hands[1])
            return
        self.blob((hx, hy + self.head_ry * 0.72, ht - 0.043), (0.0172, 0.0125, 0.03), "hair", seg=8, rings=6)
        self.shield(m, "shield_red")
        # a bearded axe: a haft carried upright with the blade at the top
        g = Vector((right.x, right.y - 0.004, right.z + 0.009))
        m.plain_box(g.x - 0.004, g.y - 0.006, g.z - 0.03, 0.005, 0.005, 0.12, "leather")
        m.beam((g.x - 0.004, g.y - 0.006, g.z + 0.075), (g.x - 0.004, g.y - 0.034, g.z + 0.082), 0.004, 0.022, "iron")

    # ------------------------------------------------------------------ the townspeople, each their own
    def settler(self, m):
        hand = self.hands[1]
        self.fur_cap(m)
        self.belted()
        m.ball(0, self.back_y + 0.022, self.chest_z + 0.004, 0.032, "tunic_sack", sz=0.85, seg=10, rings=6)
        m.plain_box(hand.x + 0.012, hand.y - 0.016, 0.0, 0.007, 0.007, 0.25, "timber")

    def buyer(self, m):
        self.strap_dress(m, "tunic_rust")
        self.headscarf("linen")
        self.basket(m, self.hands[1], "tunic_sack")

    def seller(self, m):
        self.strap_dress(m, "tunic_blue")
        self.braid()
        # a tray of wares held before her
        a, b = self.hands[1], self.hands[-1]
        y, z = min(a.y, b.y) - 0.016, a.z + 0.02
        m.plain_box(0, y, z, abs(a.x - b.x) + 0.02, 0.03, 0.005, "timber_light")
        for i, x in enumerate((-0.022, -0.007, 0.008, 0.023)):
            m.ball(x, y, z + 0.01, 0.0068, ("ochre", "linen", "tunic_red", "hide")[i], seg=6, rings=4)

    def prefect(self, m):
        self.belted()
        self.cloak(m, "tunic_slate")
        self.fur_cap(m)
        self.shield(m, "warpaint")
        self.spear(m)

    def priest(self, m):
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        hand = self.hands[1]
        self.belted("tunic_dark", half=0.0035)
        self.panel([10, 11, 12], self.belt + 0.004, self.hem + 0.008, ["tunic_drab"], extra=0.0022, steps=5)
        # neck ring of silver
        z = self.sleeve + 0.008
        for i in range(12):
            a0, a1 = i * math.pi / 6, (i + 1) * math.pi / 6
            p = lambda a: (hx + math.cos(a) * 0.016, hy + 0.004 + math.sin(a) * 0.015, z - 0.007 * max(0.0, -math.sin(a)))
            m.beam(p(a0), p(a1), 0.0035, 0.0035, "iron")
        x, y = hand.x + 0.012, hand.y - 0.016
        m.plain_box(x, y, 0.0, 0.006, 0.006, 0.272, "timber")
        m.ball(x, y, 0.28, 0.01, "timber_light", sz=1.4, seg=7, rings=5)

    def taxman(self, m):
        hand = self.hands[1]
        self.belted()
        self.cloak(m, "tunic_moss")
        self.fur_cap(m)
        m.plain_box(hand.x + 0.004, hand.y, hand.z - 0.032, 0.042, 0.03, 0.028, "timber")
        m.plain_box(hand.x + 0.004, hand.y, hand.z - 0.008, 0.044, 0.032, 0.005, "iron")

    def attendant(self, m):
        hand = self.hands[1]
        self.belted()
        self.overlay("linen", 0.004, [right_of(0.011), left_of(0.027), above(self.chest_z - 0.016)])
        z = hand.z - 0.036
        m.lathe(hand.x + 0.006, hand.y, [(z, 0.014), (z + 0.03, 0.018), (z + 0.031, 0.0165)], "timber_light", n=9)
        m.lathe(hand.x + 0.006, hand.y, [(z + 0.008, 0.0165), (z + 0.012, 0.017)], "timber", n=9)
        m.beam((hand.x + 0.006, hand.y - 0.017, z + 0.03), (hand.x + 0.004, hand.y, hand.z + 0.008), 0.002, 0.002, "leather")
        m.beam((hand.x + 0.006, hand.y + 0.017, z + 0.03), (hand.x + 0.004, hand.y, hand.z + 0.008), 0.002, 0.002, "leather")

    def doctor(self, m):
        other = self.hands[-1]
        self.belted()
        # herbs hung at the belt and held in bunches
        for k, x in enumerate((-0.016, 0.0, 0.016)):
            y = self.front_y - 0.008
            self.spin((x, y, self.belt - 0.004), (0, -0.2, -1), [(0.0, 0.002), (0.022, 0.0072), (0.028, 0.002)], "green" if k % 2 == 0 else "green_dark", n=6)
        for dx in (-0.007, 0.0, 0.007):
            self.spin((other.x + dx * 0.6, other.y - 0.012, other.z), (dx * 8, -0.4, 1), [(0.0, 0.0015), (0.03, 0.007), (0.042, 0.001)], "green", n=5)
        self.overlay("hide_dark", 0.003, [right_of(-0.027), left_of(-0.015), above(self.chest_z - 0.012)])
        m.ball(0.026, self.back_y + 0.004, self.belt - 0.01, 0.016, "hide", sz=0.9, seg=8, rings=5)

    def teacher(self, m):
        hand, other = self.hands[1], self.hands[-1]
        self.belted()
        self.cloak(m, "tunic_dark")
        x, y = hand.x + 0.012, hand.y - 0.016
        m.plain_box(x, y, 0.0, 0.007, 0.007, 0.27, "timber_light")
        for k in range(7):  # runes cut down the staff
            m.plain_box(x, y - 0.004, 0.13 + k * 0.018, 0.006, 0.0015, 0.008, "warpaint" if k % 2 else "dark")
        m.plain_box(other.x - 0.006, other.y - 0.004, other.z - 0.034, 0.006, 0.02, 0.05, "timber")

    def librarian(self, m):
        hand = self.hands[1]
        self.belted()
        self.cloak(m, "tunic_rust")
        # an armful of rune staves
        for k in range(5):
            x, z = hand.x + 0.004 + (k % 3 - 1) * 0.006, hand.z - 0.004 + (k // 3) * 0.006
            self.tube((x, hand.y - 0.038 + k * 0.002, z), (x, hand.y + 0.03 + k * 0.002, z), 0.0028, "timber_light", n=5)
        self.tube((hand.x - 0.004, hand.y - 0.004, hand.z - 0.008), (hand.x + 0.014, hand.y - 0.004, hand.z - 0.008), 0.0016, "leather", n=4)

    def barber(self, m):
        hand, other = self.hands[1], self.hands[-1]
        self.belted()
        self.panel([8, 9, 10, 11, 12, 13], self.belt - 0.002, self.hem + 0.002, ["hide"], extra=0.0028, steps=2)
        # an antler comb in one hand and a tine of antler to cut the next from
        m.plain_box(hand.x + 0.004, hand.y - 0.012, hand.z - 0.002, 0.006, 0.034, 0.008, "linen")
        for k in range(7):
            m.plain_box(hand.x + 0.004, hand.y - 0.027 + k * 0.005, hand.z - 0.012, 0.004, 0.0022, 0.01, "linen")
        pts = [Vector((other.x, other.y - 0.006, other.z)) + Vector(d) for d in ((0, 0, 0), (0, -0.018, 0.016), (0, -0.022, 0.04), (0, -0.012, 0.058))]
        for (a, b), r in zip(zip(pts, pts[1:]), (0.004, 0.003, 0.002)):
            self.tube(a, b, r, "linen", n=5)

    def actor(self, m):
        hand = self.hands[1]
        self.belted("tunic_ochre")
        self.cloak(m, "tunic_moss")
        # a skald's lyre carried in the hand
        x, y, z = hand.x + 0.01, hand.y - 0.012, hand.z - 0.012
        m.plain_box(x, y, z, 0.008, 0.034, 0.02, "timber_light")
        for s in (-1, 1):
            m.beam((x, y + s * 0.014, z + 0.018), (x, y + s * 0.02, z + 0.066), 0.006, 0.006, "timber_light")
        m.beam((x, y - 0.023, z + 0.064), (x, y + 0.023, z + 0.064), 0.006, 0.006, "timber")
        for k in (-1, 0, 1):
            m.beam((x + 0.004, y + k * 0.007, z + 0.014), (x + 0.004, y + k * 0.009, z + 0.064), 0.0012, 0.0012, "linen")

    def gladiator(self, m):
        # a wrestler: bare arms, a broad belt, wrists bound
        self.belted("tunic_rust", half=0.008)
        for s in (-1, 1):
            self._recolour(1, s, self.hands[s].z + 0.022, self.hands[s].z + 0.05, "leather")
        hz = self.head_top - 0.0185
        m.lathe(self.head_x, self.head_y, [(hz, self.head_rx + 0.0052), (hz + 0.005, self.head_rx + 0.0052)], "warpaint", n=10,
                sy=(self.head_ry + 0.0052) / (self.head_rx + 0.0052))
        self.braid()

    def charioteer(self, m):
        # a horse handler with a halter: a coil of rope in the hand and a lead over the shoulder
        right = self.hands[-1]
        self.belted()
        self.panel(list(range(len(self.skirt[2]) + 1)), self.hem + 0.008, self.hem, ["tunic_pale"], extra=0.0022, steps=1)
        c = Vector((right.x - 0.006, right.y - 0.004, right.z - 0.016))
        for i in range(10):
            a0, a1 = i * math.pi / 5, (i + 1) * math.pi / 5
            p = lambda a: tuple(c + Vector((0, math.cos(a) * 0.022, math.sin(a) * 0.022)))
            m.beam(p(a0), p(a1), 0.0045, 0.0045, "leather")
        self.overlay("hide_dark", 0.003, [right_of(-0.024), left_of(-0.014), above(self.chest_z - 0.012)])

    def engineer(self, m):
        left, right = self.hands[1], self.hands[-1]
        self.fur_cap(m)
        self.belted()
        self.panel([8, 9, 10, 11, 12, 13], self.belt - 0.002, self.hem + 0.002, ["hide_dark"], extra=0.0028, steps=2)
        # a builder's measuring rod, notched, and a mallet
        x, y = left.x + 0.013, left.y - 0.016
        m.plain_box(x, y, 0.0, 0.006, 0.006, 0.3, "timber_light")
        for k in range(9):
            m.plain_box(x, y, 0.03 + k * 0.03, 0.0075, 0.0075, 0.004, "dark")
        g = Vector((right.x, right.y - 0.002, right.z + 0.008))
        self.tube(g + Vector((0, 0.012, -0.002)), g + Vector((0, -0.036, 0.008)), 0.003, "leather", n=5)
        self.tube(g + Vector((0, -0.04, -0.004)), g + Vector((0, -0.04, 0.022)), 0.0085, "leather", n=6)

    def porter(self, m):
        self.belted()
        self.hood("tunic_rust")
        # a cask on the back, roped over the shoulders
        y, z = self.back_y + 0.03, self.chest_z - 0.008
        self.spin((-0.032, y, z), (1, 0, 0), [(0.0, 0.018), (0.012, 0.024), (0.032, 0.026), (0.052, 0.024), (0.064, 0.018)], "timber_light", n=10)
        for x in (-0.021, 0.021):
            self.spin((x - 0.002, y, z), (1, 0, 0), [(0.0, 0.0258), (0.004, 0.0258)], "timber", n=10)
        for s in (-1, 1):
            lo, hi = sorted((s * 0.012, s * 0.017))
            self.overlay("hide_dark", 0.003, [right_of(lo), left_of(hi), above(self.belt + 0.004)])

    def caravan(self, m):
        left, right = self.hands[1], self.hands[-1]
        self.cloak(m, "tunic_teal")
        self.fur_cap(m)
        m.plain_box(left.x + 0.012, left.y - 0.016, 0.0, 0.007, 0.007, 0.262, "timber")
        self._donkey(m, -0.022, 0.075, right)

    def peasant(self, m):
        hand = self.hands[1]
        self.belted()
        self.hood("tunic_drab")
        x, y = hand.x + 0.012, hand.y - 0.014
        m.plain_box(x, y, 0.0, 0.006, 0.006, 0.24, "timber")
        m.plain_box(x, y - 0.014, 0.0, 0.03, 0.03, 0.005, "iron")


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    only = [a for a in argv if a in people.ROLES] or list(people.ROLES)
    for role in only:
        fig = NorseFigure(role)
        fig.build()
        path, tris = fig.export(OUT)
        print("exported", os.path.basename(path), tris, os.path.getsize(path))
