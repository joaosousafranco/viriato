"""Walking townspeople for Viriato, made from MakeHuman (MPFB) bodies.

Run with:  blender -b -P art/people.py        (needs the MPFB extension enabled)

Each role gets a MakeHuman body that is posed with its arms hanging, decimated, dressed in a
tunic grown from its own torso faces plus a skirt wrapped round the hips and legs, and given
the accessory of its trade. Writes public/models/walker_<role>.glb.

Walk animation contract (see applyDetail in src/.../textures.ts): untextured materials
(skin, leather, hair*, bronze) swing as LEG below the hip height and as ARM between hip and
shoulder height when |x| is beyond a side threshold. The numbers printed at the end of a run
(METRICS lines) are what those thresholds have to be tuned to.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Model, PALETTE, _bake_ao, _linear  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models")

BODY_HEIGHT = 0.266       # sole to crown, before hair
BODY_TRIS = 1800          # decimation target for the whole naked body
ARM_ANGLE = 12  # how far the hanging arms lean out from vertical
CLOTH = 0.0026            # how far the tunic stands off the skin
ROBE_HEM = 0.032
TUNIC_HEM = 0.087        # just above the knee; the same for everyone so one hip pivot fits all

ROLES = {
    # tunic material, long robe, grey hair, body height factor, MakeHuman macro overrides
    "settler": dict(tunic="tunic_cream", macro=dict(gender=1.0, age=0.5, muscle=0.6, weight=0.45), h=0.99),
    "cart": dict(tunic="tunic_brown", macro=dict(gender=1.0, age=0.55, muscle=0.85, weight=0.6), h=1.0),
    "buyer": dict(tunic="tunic_blue", macro=dict(gender=0.0, age=0.5, muscle=0.4, weight=0.5), h=0.95, bun=True, arm=14),
    "seller": dict(tunic="tunic_green", macro=dict(gender=1.0, age=0.6, muscle=0.5, weight=0.8), h=0.97),
    "prefect": dict(tunic="tunic_red", macro=dict(gender=1.0, age=0.5, muscle=0.9, weight=0.5), h=1.0),
    "priest": dict(tunic="tunic_white", macro=dict(gender=1.0, age=0.85, muscle=0.35, weight=0.4), h=0.97,
                   robe=True, grey=True),
    "taxman": dict(tunic="tunic_purple", macro=dict(gender=1.0, age=0.75, muscle=0.35, weight=0.85), h=0.96,
                   robe=True, grey=True),
}


# ----------------------------------------------------------------------------- MakeHuman body

def _clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)


def _aim(arm, root, tip, direction):
    """Rotate pose bone `root` about its head so that the line to `tip`'s tail points along `direction`."""
    pb, tp = arm.pose.bones[root], arm.pose.bones[tip]
    cur = (tp.tail - pb.head).normalized()
    q = cur.rotation_difference(Vector(direction).normalized())
    pb.matrix = Matrix.Translation(pb.head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pb.head) @ pb.matrix
    bpy.context.view_layer.update()


def make_body(macro, tris, arm_angle):
    """A posed, helper-free, decimated MakeHuman body as (mesh, landmarks in metres)."""
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService

    _clear_scene()
    info = TargetService.get_default_macro_info_dict()
    info.update(macro)
    body = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                                     feet_on_ground=True, scale=0.1, macro_detail_dict=info)
    arm = HumanService.add_builtin_rig(body, "default", import_weights=True)
    bpy.context.view_layer.update()
    sa, ca = math.sin(arm_angle), math.cos(arm_angle)
    for side, s in ((".L", 1.0), (".R", -1.0)):
        _aim(arm, "upperarm01" + side, "upperarm02" + side, (s * sa, 0.02, -ca))
        _aim(arm, "lowerarm01" + side, "lowerarm02" + side, (s * sa, -0.10, -ca))
        _aim(arm, "wrist" + side, "wrist" + side, (s * sa * 0.5, -0.12, -ca))
        _aim(arm, "upperleg01" + side, "lowerleg02" + side, (s * 0.035, -0.02, -1.0))
    marks = {n: arm.pose.bones[n].head.copy() for n in
             ("neck01", "spine03", "spine04", "lowerleg01.L", "upperarm01.L", "upperarm02.L", "lowerarm01.L")}

    # helpers are already masked out by MPFB's "Hide helpers" modifier; decimate what is left
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    full = sum(len(p.vertices) - 2 for p in body.evaluated_get(dg).data.polygons)
    dec = body.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = tris / full
    dec.use_symmetry = True
    dec.symmetry_axis = "X"
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    mesh = bpy.data.meshes.new_from_object(body.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    return mesh, marks


# ----------------------------------------------------------------------------- figure builder

class Figure:
    def __init__(self, role):
        self.role = role
        self.spec = ROLES[role]
        self.bm = bmesh.new()
        self.mats = []
        self.kind = None  # face int layer: 1 bare arm, 2 leg, 3 head, 4 cloth, 5 accessory
        self.metrics = {}

    def mat(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def add(self, verts, faces, mat, smooth=False, kind=5):
        bm = self.bm
        vs = [bm.verts.new(v) for v in verts]
        mi = self.mat(mat)
        out = []
        for f in faces:
            try:
                face = bm.faces.new([vs[i] for i in f])
            except ValueError:
                continue
            face.material_index = mi
            face.smooth = smooth
            face[self.kind] = kind
            out.append(face)
        return out

    def add_model(self, model, smooth=False):
        for verts, faces, mat in model.parts:
            self.add(verts, faces, mat, smooth=smooth)

    # ------------------------------------------------------------------ body
    def build(self):
        spec = self.spec
        mesh, marks = make_body(spec["macro"], BODY_TRIS, math.radians(spec.get("arm", ARM_ANGLE)))
        bm = self.bm
        bm.from_mesh(mesh)
        self.kind = bm.faces.layers.int.new("kind")
        skin = self.mat("skin")

        # scale to game size, feet on the ground, centred
        zs = [v.co.z for v in bm.verts]
        z0, z1 = min(zs), max(zs)
        s = BODY_HEIGHT * spec["h"] / (z1 - z0)
        mid = [v.co.y for v in bm.verts if 0.45 < (v.co.z - z0) / (z1 - z0) < 0.6 and abs(v.co.x) < 0.1]
        cy = (min(mid) + max(mid)) / 2
        for v in bm.verts:
            v.co = Vector((v.co.x * s, (v.co.y - cy) * s, (v.co.z - z0) * s))
        mk = {k: Vector((p.x * s, (p.y - cy) * s, (p.z - z0) * s)) for k, p in marks.items()}
        top = (z1 - z0) * s
        for f in bm.faces:
            f.material_index = skin
            f.smooth = True

        # eye sockets (the eyeballs were helper geometry): close them with a dark face
        boundary = [e for e in bm.edges if e.is_boundary]
        if boundary:
            filled = bmesh.ops.holes_fill(bm, edges=boundary, sides=0)["faces"]
            dark = self.mat("hair")
            for f in filled:
                f.material_index = dark
                f.smooth = True

        long_robe = spec.get("robe", False)
        hem = ROBE_HEM if long_robe else TUNIC_HEM
        belt = mk["spine03"].z + 0.004
        z_low = belt - 0.008
        neck_co = mk["neck01"] + Vector((0, 0, 0.0035))
        neck_no = Vector((0, -0.5, 1)).normalized()

        # sleeve line: as high as the arms still hang free of the body below it
        sleeve = mk["upperarm02.L"].z
        while True:
            comps = self._components_below(sleeve)
            arms = [c for c in comps if len(c) > 8 and min(abs(v.co.x) for v in c) > 0.012]
            rest = [c for c in comps if len(c) > 8 and c not in arms]
            if len(arms) == 2 and len(rest) == 1:
                break
            sleeve -= 0.002
            if sleeve < belt:
                raise RuntimeError("arms never separate from the torso")
        sleeve -= 0.004
        self._cut(Vector((0, 0, sleeve)), Vector((0, 0, 1)), list(bm.faces))
        comps = self._components_below(sleeve - 1e-5)
        arm_verts = set()
        for c in comps:
            if len(c) > 8 and min(abs(v.co.x) for v in c) > 0.012:
                arm_verts.update(c)
        not_arm = [f for f in bm.faces if not any(v in arm_verts for v in f.verts)]
        for co, no in ((Vector((0, 0, hem)), Vector((0, 0, 1))), (Vector((0, 0, z_low)), Vector((0, 0, 1))),
                       (neck_co, neck_no)):
            self._cut(co, no, [f for f in not_arm if f.is_valid])
            not_arm = [f for f in bm.faces if not any(v in arm_verts for v in f.verts)]

        # sort the faces
        region, hidden = [], []
        wrap = []  # points the skirt has to enclose
        for f in bm.faces:
            c = f.calc_center_median()
            if any(v in arm_verts for v in f.verts):
                f[self.kind] = 1
            elif (c - neck_co).dot(neck_no) > 0:
                f[self.kind] = 3
            elif c.z < hem:
                f[self.kind] = 2
            elif c.z < z_low:
                hidden.append(f)
            else:
                region.append(f)
        for f in hidden + region:
            for v in f.verts:
                if v.co.z <= belt + 0.008:
                    wrap.append(v.co.copy())
        for f in bm.faces:  # shins inside a long robe still need wrapping
            if f[self.kind] == 2:
                wrap.extend(v.co.copy() for v in f.verts if v.co.z > hem - 0.004)

        # hair: everything above a line from the top of the forehead down to the nape, puffed out
        head = [v.co.copy() for f in bm.faces if f[self.kind] == 3 for v in f.verts]
        self.head_top = max(p.z for p in head)
        crown = [p for p in head if p.z > self.head_top - 0.02]
        self.head_x = (min(p.x for p in crown) + max(p.x for p in crown)) / 2
        self.head_y = (min(p.y for p in crown) + max(p.y for p in crown)) / 2
        self.head_rx = (max(p.x for p in crown) - min(p.x for p in crown)) / 2
        self.head_ry = (max(p.y for p in crown) - min(p.y for p in crown)) / 2
        hair = self.mat("hair_grey" if spec.get("grey") else "hair")
        line_co = Vector((0, self.head_y - self.head_ry, self.head_top - spec.get("hairline", 0.009)))
        line_no = Vector((0, 0.78, 1)).normalized()
        self._cut(line_co, line_no, [f for f in bm.faces if f[self.kind] == 3])
        hair_faces = [f for f in bm.faces if f[self.kind] == 3 and f.material_index == skin
                      and (f.calc_center_median() - line_co).dot(line_no) > 0]
        bm.normal_update()
        hair_set = set(hair_faces)
        for f in hair_faces:
            f.material_index = hair
        for v in {v for f in hair_faces for v in f.verts}:
            if all(lf in hair_set for lf in v.link_faces):
                v.co += v.normal * 0.003
        self.head_top = max(v.co.z for f in hair_faces for v in f.verts)
        if spec.get("bun"):
            m = Model("bun")
            m.ball(self.head_x, self.head_y + self.head_ry * 0.95, self.head_top - 0.02, 0.011, "hair", seg=8, rings=5)
            self.add_model(m, smooth=True)

        # sandals: sole, ankle strap and a strap over the instep
        leather = self.mat("leather")
        up = Vector((0, 0, 1))
        for z in (0.017, 0.022):
            self._cut(Vector((0, 0, z)), up, [f for f in bm.faces if f[self.kind] == 2])
        for y in (-0.012, -0.019):
            self._cut(Vector((0, y, 0)), Vector((0, 1, 0)),
                      [f for f in bm.faces if f[self.kind] == 2 and f.calc_center_median().z < 0.017])
        for f in bm.faces:
            if f[self.kind] != 2:
                continue
            c = f.calc_center_median()
            if c.z < 0.004 or 0.017 < c.z < 0.022 or (c.z < 0.017 and -0.019 < c.y < -0.012):
                f.material_index = leather

        # tunic: a shell grown off the torso and upper arms
        bm.normal_update()
        tunic = spec["tunic"]
        self.shell = []  # (corner positions, corner normals) for overlays such as sash and shawl
        region_set = set(region)
        new_v = {}
        for f in region:
            for v in f.verts:
                if v not in new_v:
                    new_v[v] = bm.verts.new(v.co + v.normal * CLOTH)
        ti = self.mat(tunic)
        for f in region:
            nf = bm.faces.new([new_v[v] for v in f.verts])
            nf.material_index = ti
            nf.smooth = True
            nf[self.kind] = 4
            self.shell.append(([v.co.copy() for v in f.verts], [v.normal.copy() for v in f.verts]))
        for e in {e for f in region for e in f.edges}:
            if sum(1 for lf in e.link_faces if lf in region_set) == 1:
                a, b = e.verts
                nf = bm.faces.new([a, b, new_v[b], new_v[a]])
                nf.material_index = ti
                nf.smooth = True
                nf[self.kind] = 4
        bmesh.ops.delete(bm, geom=hidden + region, context="FACES")

        # skirt: rings that enclose hips and legs, never narrowing on the way down
        n = 14
        rings = 6 if long_robe else 4
        z_top = belt + 0.005
        cyc = sum(p.y for p in wrap) / len(wrap)
        dirs = [(math.cos(i * 2 * math.pi / n), math.sin(i * 2 * math.pi / n)) for i in range(n)]
        zs = [z_top + (hem - z_top) * k / rings for k in range(rings + 1)]
        slab = (z_top - hem) / rings * 0.75
        radii = []
        for k, z in enumerate(zs):
            pts = [p for p in wrap if abs(p.z - z) < slab]
            row = [max(p.x * dx + (p.y - cyc) * dy for p in pts) + 0.0036 for dx, dy in dirs]
            if radii:
                row = [max(r, q + 0.0004) for r, q in zip(row, radii[-1])]
            radii.append(row)
        radii[-1] = [r + 0.0015 for r in radii[-1]]
        self._rings(zs, radii, dirs, cyc, tunic, smooth=True, kind=4)
        self.skirt = (zs, radii, dirs, cyc)
        # belt
        bz = [belt - 0.0035, belt + 0.0035]
        brow = [r + 0.0016 for r in self._skirt_radius(belt)]
        # (timber, not leather: a leather belt would count as bare limb and swing with the arms)
        self._rings(bz, [brow, brow], dirs, cyc, "timber", smooth=False, kind=4)

        self.belt, self.hem, self.sleeve, self.top = belt, hem, sleeve, top
        self.hands = {}
        for sgn in (-1, 1):
            pts = [v.co for v in arm_verts if v.co.x * sgn > 0]
            low = min(p.z for p in pts)
            tip = [p for p in pts if p.z < low + 0.012]
            self.hands[sgn] = Vector((sum(p.x for p in tip) / len(tip), sum(p.y for p in tip) / len(tip), low))
        self.back_y = max(p.y for p in wrap if p.z > belt)
        self.chest_z = (sleeve + belt) / 2 + 0.008
        self.accessories()
        self._measure()

    def _components_below(self, z):
        low = {v for v in self.bm.verts if v.co.z < z}
        seen, comps = set(), []
        for v in low:
            if v in seen:
                continue
            comp, stack = [], [v]
            seen.add(v)
            while stack:
                a = stack.pop()
                comp.append(a)
                for e in a.link_edges:
                    b = e.other_vert(a)
                    if b in low and b not in seen:
                        seen.add(b)
                        stack.append(b)
            comps.append(comp)
        return comps

    def _cut(self, co, no, faces):
        geom = set(faces)
        for f in faces:
            geom.update(f.verts)
            geom.update(f.edges)
        bmesh.ops.bisect_plane(self.bm, geom=list(geom), dist=1e-6, plane_co=co, plane_no=no)

    def _skirt_radius(self, z):
        zs, radii, _dirs, _c = self.skirt
        for k in range(len(zs) - 1):
            if zs[k] >= z >= zs[k + 1]:
                t = (zs[k] - z) / (zs[k] - zs[k + 1])
                return [a + (b - a) * t for a, b in zip(radii[k], radii[k + 1])]
        return radii[0] if z > zs[0] else radii[-1]

    def _rings(self, zs, radii, dirs, cyc, mat, smooth, kind):
        n = len(dirs)
        verts = []
        for z, row in zip(zs, radii):
            verts += [(r * dx, cyc + r * dy, z) for r, (dx, dy) in zip(row, dirs)]
        k = len(zs) - 1
        faces = [tuple(range(n)), tuple(reversed(range(k * n, (k + 1) * n)))]
        for j in range(k):
            for i in range(n):
                i2 = (i + 1) % n
                faces.append((j * n + i, (j + 1) * n + i, (j + 1) * n + i2, j * n + i2))
        self.add(verts, faces, mat, smooth=smooth, kind=kind)

    def overlay(self, mat, extra, planes):
        """A strip of cloth lying on the tunic: the tunic shell, kept only on the inner side of `planes`."""
        tmp = bmesh.new()
        for cos, nos in self.shell:
            tmp.faces.new([tmp.verts.new(c + n * (CLOTH + extra)) for c, n in zip(cos, nos)])
        bmesh.ops.remove_doubles(tmp, verts=tmp.verts, dist=1e-6)
        for co, no in planes:
            geom = list(tmp.verts) + list(tmp.edges) + list(tmp.faces)
            bmesh.ops.bisect_plane(tmp, geom=geom, dist=1e-6, plane_co=Vector(co), plane_no=Vector(no).normalized(),
                                   clear_outer=True)
        tmp.verts.index_update()
        verts = [tuple(v.co) for v in tmp.verts]
        faces = [tuple(v.index for v in f.verts) for f in tmp.faces]
        tmp.free()
        self.add(verts, faces, mat, smooth=True, kind=4)

    # ------------------------------------------------------------------ accessories
    def accessories(self):
        role = self.role
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        hand = self.hands[1]
        m = Model("acc")
        if role == "prefect":
            # bronze helmet with a red crest, bucket in the hand
            rx, ry, rz = self.head_rx + 0.006, self.head_ry + 0.006, 0.0235
            cz = ht - 0.0205
            verts, faces = [], []
            seg, rows = 10, 4
            for j in range(rows + 1):
                phi = (math.pi / 2) * (1 - j / rows)  # 90 deg (rim) .. 0 (crown)
                for i in range(seg):
                    a = i * 2 * math.pi / seg
                    verts.append((hx + math.sin(phi) * math.cos(a) * rx, hy + math.sin(phi) * math.sin(a) * ry,
                                  cz + math.cos(phi) * rz))
            faces.append(tuple(range(seg)))
            for j in range(rows):
                for i in range(seg):
                    i2 = (i + 1) % seg
                    faces.append((j * seg + i, j * seg + i2, (j + 1) * seg + i2, (j + 1) * seg + i))
            self.add(verts, faces, "bronze", smooth=True)
            m.lathe(hx, hy, [(cz - 0.002, rx + 0.0025), (cz + 0.001, rx + 0.0025)], "bronze", n=10, sy=ry / rx)
            m.plain_box(hx, hy + 0.003, cz + rz - 0.004, 0.007, ry * 2.0, 0.015, "red")
            bz = hand.z - 0.034
            m.lathe(hand.x + 0.004, hand.y, [(bz, 0.012), (bz + 0.003, 0.014), (bz + 0.03, 0.017)], "timber_light", n=8)
        elif role == "priest":
            # shawl over the shoulders
            self.overlay("linen", 0.0022, [((0, 0, self.chest_z - 0.008), (0, 0, -1))])
        elif role == "taxman":
            # sash from the left shoulder to the right hip, strongbox in the hand
            c = (0, 0, self.chest_z - 0.004)
            no = Vector((1, 0, 1)).normalized()
            w = 0.0075
            self.overlay("ochre", 0.002, [
                (Vector(c) + no * w, no), (Vector(c) - no * w, -no),
                ((0, 0, self.belt + 0.004), (0, 0, -1)),
                ((0.031, 0, 0), (1, 0, 0)), ((-0.031, 0, 0), (-1, 0, 0)),
            ])
            m.plain_box(hand.x + 0.004, hand.y, hand.z - 0.032, 0.042, 0.03, 0.028, "timber")
            m.plain_box(hand.x + 0.004, hand.y, hand.z - 0.008, 0.044, 0.032, 0.005, "ochre")
        elif role == "settler":
            # bundle on the back, staff at the hand
            m.ball(0, self.back_y + 0.022, self.chest_z + 0.004, 0.032, "linen", sz=0.85, seg=10, rings=6)
            m.plain_box(hand.x + 0.012, hand.y - 0.016, 0.0, 0.007, 0.007, 0.25, "timber")
        elif role == "cart":
            # two-wheeled handcart pushed in front
            cy, r = -0.165, 0.042
            m.plain_box(0, cy, 0.05, 0.12, 0.15, 0.008, "timber_light")
            for s in (-1, 1):
                m.plain_box(s * 0.056, cy, 0.058, 0.008, 0.15, 0.032, "timber_light")
                m.beam((s * 0.05, cy + 0.07, 0.072), (s * 0.05, -0.022, self.hands[1].z + 0.004), 0.008, 0.008, "timber")
                self._wheel(s * 0.068, cy, r, r, 0.012, "timber")
            for y in (cy - 0.075 + 0.004, cy + 0.075 - 0.004):
                m.plain_box(0, y, 0.058, 0.104, 0.008, 0.032, "timber_light")
            m.ball(-0.022, cy + 0.02, 0.092, 0.036, "linen", sz=0.7, seg=8, rings=5)
            m.ball(0.024, cy - 0.03, 0.09, 0.036, "linen", sz=0.7, seg=8, rings=5)
        else:
            # basket carried on the head
            z = ht - 0.003
            m.lathe(hx, hy, [(z, 0.021), (z + 0.016, 0.034), (z + 0.024, 0.036)], "thatch", n=10)
            m.ball(hx, hy, z + 0.024, 0.031, "ochre" if role == "seller" else "linen", sz=0.5, seg=10, rings=5)
        round_mats = ("linen", "ochre", "thatch")
        for verts, faces, mat in m.parts:
            self.add(verts, faces, mat, smooth=mat in round_mats)

    def _wheel(self, cx, cy, cz, r, w, mat, n=10):
        verts = []
        for dx in (-w / 2, w / 2):
            for i in range(n):
                a = i * 2 * math.pi / n
                verts.append((cx + dx, cy + math.cos(a) * r, cz + math.sin(a) * r))
        faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, n + i, n + j, j))
        self.add(verts, faces, mat)

    # ------------------------------------------------------------------ numbers for the shader
    def _measure(self):
        bm = self.bm
        swing = {i for i, n in enumerate(self.mats) if n in ("skin", "leather", "bronze") or n.startswith("hair")}
        arm_min, arm_top, arm_low, other_max, leg_top = 9.0, 0.0, 9.0, 0.0, 0.0
        for f in bm.faces:
            if f.material_index not in swing:
                continue
            for v in f.verts:
                if f[self.kind] == 1:
                    arm_min = min(arm_min, abs(v.co.x))
                    arm_top = max(arm_top, v.co.z)
                    arm_low = min(arm_low, v.co.z)
                elif f[self.kind] == 2:
                    leg_top = max(leg_top, v.co.z)
        for f in bm.faces:
            if f.material_index in swing and f[self.kind] != 1:
                for v in f.verts:
                    if self.hem - 1e-4 < v.co.z < arm_top + 1e-4 and f[self.kind] != 2:
                        other_max = max(other_max, abs(v.co.x))
        upper = [v.co for f in bm.faces if f.material_index in swing and f[self.kind] not in (1, 2) for v in f.verts]
        zs = [v.co.z for v in bm.verts]
        body_top = max(v.co.z for f in bm.faces if f[self.kind] == 3 for v in f.verts)
        self.metrics = dict(total=max(zs), body_top=body_top, hem=self.hem, leg_top=leg_top, shoulder=arm_top,
                            hand_low=arm_low, head_flat_low=min(p.z for p in upper), head_flat_max_x=max(abs(p.x) for p in upper), arm_min_x=arm_min, other_max_x=other_max, belt=self.belt,
                            hand_min_x=min(abs(v.co.x) for f in bm.faces if f[self.kind] == 1 for v in f.verts if v.co.z < arm_low + 0.035), skirt_rx=max(self._skirt_radius(self.hands[1].z + 0.01)[0],
                                                                      self._skirt_radius(self.hands[1].z + 0.01)[7]))

    # ------------------------------------------------------------------ export
    def export(self, out_dir):
        name = "walker_" + self.role
        bm = self.bm
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for layers in (bm.verts.layers.deform, bm.loops.layers.uv, bm.loops.layers.color, bm.loops.layers.float_color):
            for layer in list(layers.values()):
                layers.remove(layer)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for n in self.mats:
            mat = bpy.data.materials.new(n)
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Base Color"].default_value = _linear(PALETTE[n])
            bsdf.inputs["Roughness"].default_value = 0.9
            mat.diffuse_color = _linear(PALETTE[n])
            mat.name = n
            mesh.materials.append(mat)
        mesh.update()
        _bake_ao(mesh)
        # one AO value per vertex on smooth surfaces, so the exporter does not split every corner
        col = mesh.color_attributes["Col"].data
        acc = {}
        for poly in mesh.polygons:
            if poly.use_smooth:
                for li in poly.loop_indices:
                    key = (mesh.loops[li].vertex_index, poly.material_index)
                    a = acc.setdefault(key, [0.0, 0])
                    a[0] += col[li].color[0]
                    a[1] += 1
        for poly in mesh.polygons:
            if poly.use_smooth:
                for li in poly.loop_indices:
                    a = acc[(mesh.loops[li].vertex_index, poly.material_index)]
                    k = a[0] / a[1]
                    col[li].color = (k, k, k, 1.0)
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
        path = os.path.join(out_dir, name + ".glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True,
                                  export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                                  export_active_vertex_color_when_no_material=True)
        return path, tris


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = OUT
    if "--out" in argv:
        out = argv[argv.index("--out") + 1]
    only = [a for a in argv if a in ROLES] or list(ROLES)
    report = []
    for role in only:
        fig = Figure(role)
        fig.build()
        mats = list(fig.mats)
        path, tris = fig.export(out)
        report.append("METRICS %s tris=%d bytes=%d mats=%s %s" % (
            role, tris, os.path.getsize(path), ",".join(mats),
            " ".join("%s=%.4f" % kv for kv in fig.metrics.items())))
    print("\n".join(report))
