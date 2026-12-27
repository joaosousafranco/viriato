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

PALETTE.setdefault("tunic_undyed", "#cfc4a8")  # cloth as it came from the loom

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
    "homeless": dict(tunic="tunic_drab", macro=dict(gender=1.0, age=0.5, muscle=0.3, weight=0.25), h=0.97,
                     barefoot=True),
    # someone driven out by the town's mood: a homeless figure with a bindle on a stick, walking for the map's edge
    "leaver": dict(tunic="tunic_drab", macro=dict(gender=1.0, age=0.5, muscle=0.4, weight=0.3), h=0.97,
                   barefoot=True),
    "attendant": dict(tunic="tunic_paleblue", macro=dict(gender=1.0, age=0.42, muscle=0.5, weight=0.45), h=0.97),
    "doctor": dict(tunic="tunic_cream", macro=dict(gender=1.0, age=0.85, muscle=0.4, weight=0.5), h=0.98,
                   robe=True, grey=True, beard=True),
    "teacher": dict(tunic="tunic_ochre", macro=dict(gender=1.0, age=0.8, muscle=0.3, weight=0.2), h=0.99,
                    robe=True, grey=True, hairline=0.005),
    "actor": dict(tunic="tunic_violet", macro=dict(gender=1.0, age=0.45, muscle=0.5, weight=0.45), h=0.98),
    "gladiator": dict(tunic="tunic_dark", macro=dict(gender=1.0, age=0.5, muscle=1.0, weight=0.65), h=1.0),
    "librarian": dict(tunic="tunic_slate", macro=dict(gender=1.0, age=0.6, muscle=0.35, weight=0.5), h=0.97,
                      robe=True),
    "barber": dict(tunic="tunic_white", macro=dict(gender=1.0, age=0.55, muscle=0.5, weight=0.65), h=0.97),
    "charioteer": dict(tunic="tunic_racing", macro=dict(gender=1.0, age=0.4, muscle=0.8, weight=0.4), h=0.97),
    "engineer": dict(tunic="tunic_cream", macro=dict(gender=1.0, age=0.6, muscle=0.6, weight=0.55), h=0.98),
    "soldier": dict(tunic="tunic_red", macro=dict(gender=1.0, age=0.45, muscle=0.9, weight=0.5), h=1.0),
    "porter": dict(tunic="tunic_sack", macro=dict(gender=1.0, age=0.45, muscle=1.0, weight=0.6), h=0.98),
    "caravan": dict(tunic="tunic_ochre", macro=dict(gender=1.0, age=0.6, muscle=0.5, weight=0.6), h=0.98,
                    tris=1500),
    "peasant": dict(tunic="tunic_drab", macro=dict(gender=1.0, age=0.5, muscle=0.8, weight=0.45), h=0.98),
    # one of the town's enslaved people: the work of a peasant in plain undyed cloth and bare feet, with no hat and no tool
    "enslaved": dict(tunic="tunic_undyed", macro=dict(gender=1.0, age=0.5, muscle=0.8, weight=0.45), h=0.98,
                     barefoot=True),
    "raider": dict(tunic="tunic_wool", macro=dict(gender=1.0, age=0.45, muscle=0.95, weight=0.5), h=1.0,
                   hairline=0.011),
}
# the raider who shoots and the raider who rides: the same man, armed otherwise
ROLES["raider_bow"] = dict(ROLES["raider"])
ROLES["raider_horse"] = dict(ROLES["raider"], tris=1400)


NEW_ROLES = ("homeless", "leaver", "attendant", "doctor", "teacher", "actor", "gladiator", "librarian", "barber")
# Circus, works, garrison, trade and the hills. Props follow the walk contract above: anything the
# hand holds that should swing with the arm is in an untextured material (leather, bronze, iron,
# shield_*) and stays between hip and shoulder height; everything else is in a textured one.
FIELD_ROLES = ("charioteer", "engineer", "soldier", "porter", "caravan", "raider", "raider_bow", "raider_horse")
PALETTE.setdefault("tunic_trouser", "#5d5446")  # a rider’s legs, textured so they stay still
MOUNT_LIFT = 0.062        # how far a rider is raised onto the horse


# materials the game leaves untextured, which is what its walk shader swings as bare limbs
FLAT = ("skin", "leather", "bronze", "iron", "shield_red", "warpaint")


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
        mesh, marks = make_body(spec["macro"], spec.get("tris", BODY_TRIS), math.radians(spec.get("arm", ARM_ANGLE)))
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
        for z in (() if spec.get("barefoot") else (0.017, 0.022)):
            self._cut(Vector((0, 0, z)), up, [f for f in bm.faces if f[self.kind] == 2])
        for y in (() if spec.get("barefoot") else (-0.012, -0.019)):
            self._cut(Vector((0, y, 0)), Vector((0, 1, 0)),
                      [f for f in bm.faces if f[self.kind] == 2 and f.calc_center_median().z < 0.017])
        for f in bm.faces:
            if f[self.kind] != 2 or spec.get("barefoot"):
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
        self.shoulders = {}
        for sgn in (-1, 1):
            pts = [v.co for v in arm_verts if v.co.x * sgn > 0]
            cap = [p for p in pts if p.z > sleeve - 0.006]
            self.shoulders[sgn] = Vector((sum(p.x for p in cap) / len(cap), sum(p.y for p in cap) / len(cap), sleeve))
            low = min(p.z for p in pts)
            tip = [p for p in pts if p.z < low + 0.012]
            self.hands[sgn] = Vector((sum(p.x for p in tip) / len(tip), sum(p.y for p in tip) / len(tip), low))
        self.back_y = max(p.y for p in wrap if p.z > belt)
        self.front_y = min(p.y for p in wrap if p.z > belt)
        self.chest_z = (sleeve + belt) / 2 + 0.008
        self.accessories()
        if self.role.endswith("_horse"):
            self._mount()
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

    def panel(self, cols, z_top, z_bot, mats, extra=0.0022, steps=3):
        """Cloth lying on the skirt: the skirt columns `cols` (consecutive ring indices) between two heights.

        `mats` is cycled over the columns, so several names make vertical stripes.
        """
        n = len(self.skirt[2])
        dirs, cyc = self.skirt[2], self.skirt[3]
        zs = [z_top + (z_bot - z_top) * k / steps for k in range(steps + 1)]
        rows = [self._skirt_radius(z) for z in zs]
        for c, i in enumerate(cols[:-1]):
            j = cols[c + 1]
            verts = []
            for z, row in zip(zs, rows):
                for k in (i, j):
                    r = row[k % n] + extra
                    verts.append((r * dirs[k % n][0], cyc + r * dirs[k % n][1], z))
            faces = [(2 * s, 2 * s + 2, 2 * s + 3, 2 * s + 1) for s in range(steps)]
            self.add(verts, faces, mats[c % len(mats)], smooth=True, kind=4)

    def spin(self, p0, axis, profile, mat, n=6, smooth=True, sq=1.0):
        """Surface of revolution about any axis from p0: (distance along the axis, radius) pairs, capped."""
        p0, t = Vector(p0), Vector(axis).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0))
        u = t.cross(ref).normalized()
        v = t.cross(u)
        verts = []
        for d, r in profile:
            for i in range(n):
                a = i * 2 * math.pi / n
                verts.append(tuple(p0 + t * d + (u * math.cos(a) + v * math.sin(a) * sq) * max(r, 0.0004)))
        rings = len(profile) - 1
        faces = [tuple(reversed(range(n))), tuple(range(rings * n, (rings + 1) * n))]
        for k in range(rings):
            for i in range(n):
                j = (i + 1) % n
                faces.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
        out = self.add(verts, faces, mat, smooth=smooth)
        for f in out[:2]:
            f.smooth = False
        return out

    def tube(self, p0, p1, r, mat, n=6, smooth=True):
        d = Vector(p1) - Vector(p0)
        return self.spin(p0, d, [(0.0, r), (d.length, r)], mat, n=n, smooth=smooth)

    def _dome(self, rx, ry, rz, cz, mat="bronze", seg=10, rows=4):
        """Helmet bowl over the head: open half ellipsoid with its rim at cz."""
        hx, hy = self.head_x, self.head_y
        verts, faces = [], []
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
        self.add(verts, faces, mat, smooth=True)

    def _recolour(self, kind, sgn, z0, z1, mat):
        """Paint a band of one bare limb (kind 1 arm, 2 leg; sgn picks the side) between two heights."""
        bm = self.bm
        side = lambda f: f[self.kind] == kind and f.calc_center_median().x * sgn > 0
        for z in (z0, z1):
            self._cut(Vector((0, 0, z)), Vector((0, 0, 1)), [f for f in bm.faces if side(f)])
        mi = self.mat(mat)
        skin = self.mat("skin")
        for f in bm.faces:
            if side(f) and f.material_index == skin and z0 < f.calc_center_median().z < z1:
                f.material_index = mi

    def _beard(self, mat):
        """Jaw and chin of the face painted as hair and puffed out a little."""
        bm = self.bm
        skin = self.mat("skin")
        face = [f for f in bm.faces if f[self.kind] == 3 and f.material_index == skin]
        nose = min((v.co for f in face for v in f.verts), key=lambda p: p.y)
        co = Vector((0, nose.y, nose.z - 0.0085))
        no = Vector((0, -0.55, 1)).normalized()
        self._cut(co, no, face)
        bm.normal_update()
        mi = self.mat(mat)
        chosen = []
        for f in bm.faces:
            if f[self.kind] != 3 or f.material_index != skin:
                continue
            c = f.calc_center_median()
            if (c - co).dot(no) < 0 and c.y < self.head_y + self.head_ry * 0.15 and f.normal.z < 0.75 \
                    and (f.normal.y < 0.1 or c.z > nose.z - 0.02) and c.z > nose.z - 0.026:
                chosen.append(f)
        cs = set(chosen)
        for f in chosen:
            f.material_index = mi
        for v in {v for f in chosen for v in f.verts}:
            v.co += v.normal * (0.0028 if all(lf in cs for lf in v.link_faces) else 0.001)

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
            self._dome(rx, ry, rz, cz)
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
        elif role == "peasant":
            # broad straw hat against the sun, a hoe carried in the hand
            z = ht - 0.012
            m.lathe(hx, hy, [(z, 0.05), (z + 0.004, 0.048), (z + 0.008, 0.026), (z + 0.024, 0.02), (z + 0.03, 0.008)], "thatch", n=12)
            sx, sy_ = hand.x + 0.012, hand.y - 0.014
            m.plain_box(sx, sy_, 0.0, 0.006, 0.006, 0.24, "timber")
            m.plain_box(sx, sy_ - 0.014, 0.0, 0.03, 0.03, 0.005, "iron")
        elif role == "enslaved":
            pass  # plain cloth and nothing carried: they are told apart by what they wear
        elif role in NEW_ROLES:
            self.new_accessories(m)
        elif role in FIELD_ROLES:
            self.field_accessories(m)
        else:
            # basket carried on the head
            z = ht - 0.003
            m.lathe(hx, hy, [(z, 0.021), (z + 0.016, 0.034), (z + 0.024, 0.036)], "thatch", n=10)
            m.ball(hx, hy, z + 0.024, 0.031, "ochre" if role == "seller" else "linen", sz=0.5, seg=10, rings=5)
        round_mats = ("linen", "ochre", "thatch")
        for verts, faces, mat in m.parts:
            self.add(verts, faces, mat, smooth=mat in round_mats)

    def new_accessories(self, m):
        role = self.role
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        hand, other = self.hands[1], self.hands[-1]
        belt, chest = self.belt, self.chest_z
        front, back = (0, 1, 0), (0, -1, 0)   # overlay planes keeping the front / the back of the body
        above = lambda z: ((0, 0, z), (0, 0, -1))
        below = lambda z: ((0, 0, z), (0, 0, 1))
        right_of = lambda x: ((x, 0, 0), (-1, 0, 0))
        left_of = lambda x: ((x, 0, 0), (1, 0, 0))
        mid_y = (self.front_y + self.back_y) / 2

        def sash(mat, w=0.0075, flip=1.0, extra=0.002):
            c = Vector((0, 0, chest - 0.004))
            no = Vector((flip, 0, 1)).normalized()
            self.overlay(mat, extra, [(c + no * w, no), (c - no * w, -no), above(belt + 0.004),
                                      left_of(0.031), right_of(-0.031)])

        if role in ("homeless", "leaver"):
            # patches on chest and skirt, a sack hung over one shoulder down the back
            self.overlay("tunic_patch", 0.0012, [((0, mid_y, 0), front), right_of(0.002), left_of(0.017),
                                                 above(chest - 0.012), below(chest + 0.006)])
            self.overlay("tunic_brown", 0.0012, [((0, mid_y, 0), front), right_of(-0.019), left_of(-0.007),
                                                 above(belt + 0.006), below(belt + 0.02)])
            self.panel([10, 11, 12], self.hem + 0.034, self.hem + 0.008, ["tunic_patch"], extra=0.0014, steps=2)
            self.panel([5, 6, 7], self.hem + 0.036, self.hem + 0.012, ["tunic_brown"], extra=0.0014, steps=2)
            self.overlay("hide_dark", 0.003, [right_of(-0.027), left_of(-0.015), above(chest - 0.012)])
            sx, sy_, sz_ = -0.012, self.back_y + 0.02, chest - 0.012
            if role == "leaver":
                # a stick over the shoulder with a big pale bundle tied to its end, hanging behind the back
                m.beam((0.03, self.front_y + 0.01, chest - 0.02), (-0.05, self.back_y - 0.1, chest + 0.075),
                       0.005, 0.005, "leather")
                m.ball(-0.05, self.back_y - 0.1, chest + 0.045, 0.04, "linen", sz=0.9, seg=10, rings=6)
            else:
                m.ball(sx, sy_, sz_, 0.027, "hide", sz=1.25, seg=8, rings=6)
                self.spin((sx - 0.004, sy_ - 0.004, sz_ + 0.028), (-0.2, -0.25, 1),
                          [(0.0, 0.011), (0.008, 0.006), (0.012, 0.009)], "hide", n=6)
        elif role == "attendant":
            # folded towel over the shoulder, oil flask in one hand and strigil in the other
            self.overlay("white", 0.004, [right_of(0.011), left_of(0.027), above(chest - 0.016)])
            fz = hand.z + 0.011
            fy = hand.y - 0.013
            self.spin((hand.x, fy, fz - 0.009), (0, 0, 1),
                      [(0.0, 0.004), (0.003, 0.009), (0.009, 0.0095), (0.014, 0.004), (0.019, 0.003), (0.02, 0.005)],
                      "bronze", n=7)
            # strigil: a handle in the fist and a curved scraper blade ahead of it
            pts = [(0.0, 0.004, 0.006), (0.0, -0.016, 0.004), (0.0, -0.03, 0.008), (0.0, -0.038, 0.018), (0.0, -0.04, 0.03)]
            for a, b in zip(pts, pts[1:]):
                m.beam(tuple(other[i] + a[i] for i in range(3)), tuple(other[i] + b[i] for i in range(3)),
                       0.006, 0.003, "bronze")
        elif role == "doctor":
            # dark green cloak over the shoulders and down the back, medicine box in the hand
            self._beard("hair_grey")
            self.overlay("tunic_darkgreen", 0.0024, [((0, mid_y - 0.002, 0), back), above(belt - 0.004)])
            for s in (-1, 1):
                self.overlay("tunic_darkgreen", 0.0024, [((0, mid_y - 0.002, 0), front), above(belt + 0.004),
                                                         ((s * 0.0105, 0, 0), (-s, 0, 0))])
            self.panel([0, 1, 2, 3, 4, 5, 6, 7], belt + 0.005, self.hem + 0.03, ["tunic_darkgreen"], extra=0.004, steps=3)
            bx, by, bz = hand.x + 0.004, hand.y, hand.z - 0.03
            m.plain_box(bx, by, bz, 0.026, 0.036, 0.022, "timber_light")
            m.plain_box(bx, by, bz + 0.022, 0.028, 0.038, 0.004, "timber")
            m.plain_box(bx, by, bz + 0.026, 0.005, 0.016, 0.005, "dark")
        elif role == "teacher":
            # bundle of scrolls carried in one hand, wax tablet in the other
            x, y0, y1, z = hand.x + 0.003, hand.y - 0.034, hand.y + 0.026, hand.z - 0.009
            self.tube((x - 0.0062, y0, z), (x - 0.0062, y1, z), 0.006, "linen")
            self.tube((x + 0.0062, y0 + 0.004, z), (x + 0.0062, y1 + 0.004, z), 0.006, "linen")
            self.tube((x, y0 - 0.005, z - 0.0105), (x, y1 - 0.005, z - 0.0105), 0.006, "linen")
            m.plain_box(x, (y0 + y1) / 2, z - 0.018, 0.027, 0.006, 0.026, "tunic_red")
            tx = other.x - 0.006
            m.plain_box(tx, other.y - 0.004, other.z - 0.034, 0.006, 0.034, 0.03, "timber")
            m.plain_box(tx - 0.0034, other.y - 0.004, other.z - 0.031, 0.001, 0.028, 0.024, "dark")
        elif role == "actor":
            # yellow sash and hem, comedy mask pushed up on the head
            sash("tunic_yellow", w=0.008)
            n = len(self.skirt[2])
            self.panel(list(range(n + 1)), self.hem + 0.014, self.hem, ["tunic_yellow"], extra=0.0024, steps=1)
            mm = Model("mask")
            mm.ball(0, 0, 0, 0.0175, "white", seg=10, rings=6)
            for s in (-1, 1):
                mm.plain_box(s * 0.0065, -0.0145, 0.002, 0.006, 0.006, 0.0045, "dark")
            mm.plain_box(0, -0.0135, -0.0115, 0.011, 0.006, 0.005, "dark")
            mat = (Matrix.Translation((hx, hy - self.head_ry * 0.8, ht - 0.0065))
                   @ Matrix.Rotation(math.radians(-42), 4, "X") @ Matrix.Diagonal((1.0, 0.38, 1.22, 1.0)))
            for verts, faces, name in mm.parts:
                self.add([tuple(mat @ Vector(v)) for v in verts], faces, name, smooth=name == "white")
        elif role == "gladiator":
            # crested, broad-brimmed helmet, wide belt, arm guard and greave, round shield on the other arm
            rx, ry, rz = self.head_rx + 0.006, self.head_ry + 0.006, 0.0235
            cz = ht - 0.0205
            self._dome(rx, ry, rz, cz)
            m.lathe(hx, hy, [(cz - 0.0025, rx + 0.0055), (cz + 0.0005, rx + 0.005), (cz + 0.003, rx)], "bronze",
                    n=10, sy=(ry + 0.005) / (rx + 0.005))
            m.plain_box(hx, hy + 0.002, cz + rz - 0.005, 0.009, ry * 1.5, 0.014, "white")
            m.plain_box(hx, hy + ry * 0.8, cz + rz - 0.016, 0.007, ry * 0.6, 0.016, "white")
            dirs, cyc = self.skirt[2], self.skirt[3]
            bz = [belt - 0.008, belt + 0.008]
            brow = [r + 0.0032 for r in self._skirt_radius(belt)]
            self._rings(bz, [brow, brow], dirs, cyc, "hide_dark", smooth=False, kind=4)
            m.plain_box(0, cyc - brow[10] - 0.0005, belt - 0.006, 0.012, 0.004, 0.012, "ochre")
            self._recolour(1, -1, other.z + 0.02, self.sleeve - 0.012, "leather")
            self._recolour(2, 1, 0.03, 0.074, "bronze")
            sx, sz_ = hand.x - 0.001, hand.z + 0.036
            self.spin((sx, hand.y - 0.004, sz_), (1, 0, 0),
                      [(0.0, 0.03), (0.004, 0.03), (0.007, 0.022), (0.008, 0.009), (0.013, 0.004)],
                      "bronze", n=9)
        elif role == "librarian":
            # scroll case slung across the back on a strap, scroll in one hand and stylus in the other
            c = Vector((0, 0, chest - 0.004))
            no = Vector((-1, 0, 1)).normalized()
            self.overlay("hide_dark", 0.002, [(c + no * 0.0035, no), (c - no * 0.0035, -no), above(belt + 0.004),
                                              left_of(0.031), right_of(-0.031)])
            by = self.back_y + 0.012
            p0 = Vector((-0.024, by, belt - 0.012))
            ax = Vector((0.62, 0.0, 1.0)).normalized()
            self.spin(p0, ax, [(0.0, 0.0105), (0.006, 0.0105), (0.006, 0.009), (0.056, 0.009), (0.056, 0.0105),
                               (0.064, 0.0105)], "hide", n=7)
            self.spin(p0 + ax * 0.064, ax, [(0.0, 0.006), (0.003, 0.004)], "ochre", n=6)
            x, z = hand.x + 0.003, hand.z - 0.008
            self.tube((x, hand.y - 0.03, z), (x, hand.y + 0.024, z), 0.0068, "linen", n=7)
            for y in (hand.y - 0.03, hand.y + 0.021):
                self.tube((x, y - 0.003, z), (x, y + 0.006, z), 0.003, "timber")
            m.beam((other.x, other.y - 0.002, other.z + 0.005), (other.x, other.y - 0.034, other.z + 0.016),
                   0.004, 0.004, "bronze")
        elif role == "barber":
            # striped apron with a bib, bronze basin in one hand and a razor case in the other
            stripes = ["tunic_red", "linen"]
            self.panel([8, 9, 10, 11, 12, 13], belt + 0.004, self.hem + 0.012, stripes, extra=0.0026, steps=3)
            w = 0.0064
            for k in range(-2, 3):
                self.overlay(stripes[k % 2], 0.0016, [((0, mid_y - 0.004, 0), front), right_of((k - 0.5) * w),
                                                      left_of((k + 0.5) * w), above(belt + 0.003),
                                                      below(chest + 0.012)])
            self.overlay("linen", 0.0016, [right_of(0.0105), left_of(0.0155), above(chest + 0.012)])
            self.overlay("linen", 0.0016, [right_of(-0.0155), left_of(-0.0105), above(chest + 0.012)])
            self.spin((hand.x + 0.002, hand.y - 0.02, hand.z - 0.002), (0, 0, 1),
                      [(0.0, 0.007), (0.003, 0.013), (0.009, 0.018), (0.0095, 0.016), (0.004, 0.011)], "bronze", n=9)
            m.plain_box(other.x - 0.003, other.y, other.z - 0.022, 0.012, 0.03, 0.014, "timber")
            m.plain_box(other.x - 0.003, other.y, other.z - 0.008, 0.013, 0.008, 0.003, "ochre")

    def blob(self, c, radii, mat, seg=8, rings=5, rot=None, keep=None):
        """An ellipsoid at c with its own radius on each axis, optionally turned by a matrix about c."""
        mm = Model("blob")
        mm.ball(0, 0, 0, 1.0, mat, seg=seg, rings=rings)
        verts, faces, _ = mm.parts[0]
        out = []
        for v in verts:
            p = Vector((v[0] * radii[0], v[1] * radii[1], v[2] * radii[2]))
            if rot is not None:
                p = rot @ p
            out.append(tuple(Vector(c) + p))
        if keep is not None:
            faces = [f for f in faces if keep(sum((Vector(out[i]) for i in f), Vector()) / len(f))]
        self.add(out, faces, mat, smooth=True)

    def field_accessories(self, m):
        role = self.role
        hx, hy, ht = self.head_x, self.head_y, self.head_top
        left, right = self.hands[1], self.hands[-1]   # the figure faces -y, so its left hand is at +x
        belt, chest = self.belt, self.chest_z
        front, back = (0, 1, 0), (0, -1, 0)
        above = lambda z: ((0, 0, z), (0, 0, -1))
        below = lambda z: ((0, 0, z), (0, 0, 1))
        right_of = lambda x: ((x, 0, 0), (-1, 0, 0))
        left_of = lambda x: ((x, 0, 0), (1, 0, 0))
        mid_y = (self.front_y + self.back_y) / 2
        dirs, cyc = self.skirt[2], self.skirt[3]
        n = len(dirs)

        def wide_belt(mat, half=0.006, extra=0.0034, buckle=None):
            row = [r + extra for r in self._skirt_radius(belt)]
            self._rings([belt - half, belt + half], [row, row], dirs, cyc, mat, smooth=False, kind=4)
            if buckle:
                m.plain_box(0, cyc - row[10] - 0.0005, belt - 0.005, 0.01, 0.004, 0.01, buckle)

        if role == "charioteer":
            # leather straps wound round the ribs, leather cap, whip carried in the right hand
            for k in range(4):
                z = belt + 0.008 + k * 0.0085
                self.overlay("hide_dark", 0.0018, [above(z), below(z + 0.0045), left_of(0.031), right_of(-0.031)])
            wide_belt("hide_dark", half=0.005)
            rx, ry = self.head_rx + 0.0058, self.head_ry + 0.0058
            cz = ht - 0.021
            self._dome(rx, ry, 0.0225, cz, mat="leather")
            m.lathe(hx, hy, [(cz - 0.003, rx + 0.0012), (cz + 0.0015, rx + 0.0012)], "hide_dark", n=10, sy=ry / rx)
            for s in (-1, 1):   # cheek flaps
                m.plain_box(hx + s * (rx - 0.001), hy - 0.002, cz - 0.016, 0.003, 0.012, 0.015, "leather")
            self.panel(list(range(n + 1)), self.hem + 0.008, self.hem, ["tunic_white"], extra=0.0022, steps=1)
            g = Vector((right.x, right.y - 0.004, right.z + 0.008))
            pts = [g + Vector(d) for d in ((0, 0.012, -0.004), (0, -0.03, 0.012), (0, -0.05, 0.034), (-0.002, -0.062, 0.056),
                                           (-0.004, -0.082, 0.064), (-0.006, -0.1, 0.052))]
            self.tube(pts[0], pts[1], 0.0034, "leather", n=5)
            for a, b, r in zip(pts[1:], pts[2:], (0.0022, 0.0018, 0.0015, 0.0013)):
                self.tube(a, b, r, "leather", n=4)
        elif role == "engineer":
            # leather apron with a bib, surveyor's cross-staff (groma) in the left hand, mallet in the right,
            # a scroll of plans tucked in the belt
            self.panel([8, 9, 10, 11, 12, 13], belt + 0.004, self.hem + 0.006, ["hide_dark"], extra=0.0026, steps=3)
            self.overlay("hide_dark", 0.0018, [((0, mid_y - 0.004, 0), front), right_of(-0.015), left_of(0.015),
                                               above(belt + 0.003), below(chest + 0.012)])
            for s in (-1, 1):
                lo, hi = sorted((s * 0.0105, s * 0.0155))
                self.overlay("hide_dark", 0.0018, [right_of(lo), left_of(hi), above(chest + 0.012)])
            sx, sy_ = left.x + 0.013, left.y - 0.016
            top = 0.292
            m.plain_box(sx, sy_, 0.0, 0.007, 0.007, top, "timber")
            for a in (math.pi / 4, 3 * math.pi / 4):
                m.plain_box(sx, sy_, top, 0.074, 0.006, 0.005, "timber_light", rot=a)
                for s in (-1, 1):
                    px, py = sx + s * math.cos(a) * 0.034, sy_ + s * math.sin(a) * 0.034
                    m.plain_box(px, py, top - 0.03, 0.0016, 0.0016, 0.03, "dark")
                    self.spin((px, py, top - 0.04), (0, 0, 1), [(0.0, 0.0006), (0.008, 0.0042), (0.011, 0.002)], "bronze", n=5)
            m.plain_box(sx, sy_, top + 0.005, 0.01, 0.01, 0.004, "timber")
            # scroll through the belt on the right hip
            ang = 9
            r = self._skirt_radius(belt)[ang] + 0.0075
            c = Vector((r * dirs[ang][0], cyc + r * dirs[ang][1], belt + 0.002))
            ax = Vector((0.15, -0.1, 1.0)).normalized()
            self.tube(c - ax * 0.02, c + ax * 0.024, 0.0052, "linen", n=6)
            self.tube(c - ax * 0.003, c + ax * 0.003, 0.0058, "tunic_red", n=6)
            # mallet
            g = Vector((right.x, right.y - 0.002, right.z + 0.008))
            self.tube(g + Vector((0, 0.012, -0.002)), g + Vector((0, -0.036, 0.008)), 0.003, "leather", n=5)
            self.tube(g + Vector((0, -0.04, -0.004)), g + Vector((0, -0.04, 0.022)), 0.0085, "leather", n=6)
        elif role == "soldier":
            # mail shirt over the red tunic, plain bronze helmet with cheek pieces and a neck guard,
            # oval shield on the left arm, spear in the right hand
            self.overlay("tunic_mail", 0.0022, [above(belt - 0.004)])
            self.panel(list(range(n + 1)), belt + 0.004, self.hem + 0.03, ["tunic_mail"], extra=0.0024, steps=2)
            wide_belt("hide_dark", half=0.005, extra=0.0042, buckle="ochre")
            rx, ry, rz = self.head_rx + 0.006, self.head_ry + 0.006, 0.0235
            cz = ht - 0.0205
            self._dome(rx, ry, rz, cz)
            m.lathe(hx, hy, [(cz - 0.002, rx + 0.002), (cz + 0.001, rx + 0.002)], "bronze", n=10, sy=ry / rx)
            self.spin((hx, hy, cz + rz - 0.002), (0, 0, 1), [(0.0, 0.004), (0.004, 0.0025), (0.006, 0.0035)], "bronze", n=6)
            m.plain_box(hx, hy + ry + 0.001, cz - 0.004, rx * 1.7, 0.009, 0.003, "bronze")
            for s in (-1, 1):
                m.plain_box(hx + s * (rx - 0.0015), hy - 0.004, cz - 0.018, 0.003, 0.011, 0.017, "bronze")
            sx, sz_ = left.x + 0.004, left.z + 0.046
            c = (sx, left.y - 0.004, sz_)
            self.spin(c, (1, 0, 0), [(0.0, 0.031), (0.004, 0.031), (0.0045, 0.028)], "bronze", n=10, sq=1.42)
            self.spin((sx + 0.003, c[1], sz_), (1, 0, 0), [(0.0, 0.028), (0.0035, 0.0275), (0.0065, 0.02), (0.008, 0.008)],
                      "shield_red", n=10, sq=1.45)
            self.spin((sx + 0.009, c[1], sz_), (1, 0, 0), [(0.0, 0.0085), (0.003, 0.007), (0.0055, 0.003)], "bronze", n=7)
            px, py = right.x - 0.01, right.y - 0.015
            m.plain_box(px, py, 0.0, 0.006, 0.006, 0.296, "timber")
            self.spin((px, py, 0.294), (0, 0, 1), [(0.0, 0.004), (0.006, 0.0075), (0.014, 0.005), (0.034, 0.0006)], "iron",
                      n=4, smooth=False, sq=0.45)
        elif role == "porter":
            # rope belt; an amphora on the left shoulder, steadied by the left hand (that arm is rebuilt raised)
            wide_belt("thatch_dark", half=0.0032, extra=0.003)
            self.tube((0.012, cyc - self._skirt_radius(belt)[10] - 0.004, belt), (0.014, cyc - self._skirt_radius(belt - 0.03)[10] - 0.003,
                                                                             belt - 0.03), 0.0022, "thatch_dark", n=4)
            sh = self.shoulders[1]
            gone = [f for f in self.bm.faces if f[self.kind] == 1 and f.calc_center_median().x > 0]
            bmesh.ops.delete(self.bm, geom=gone, context="FACES")
            ax_ = sh.x + 0.002
            az = self.sleeve + 0.031
            p0 = Vector((ax_, sh.y + 0.062, az - 0.006))
            axis = Vector((0.0, -1.0, 0.1)).normalized()
            self.spin(p0, axis, [(0.0, 0.003), (0.01, 0.006), (0.03, 0.017), (0.05, 0.0215), (0.074, 0.021), (0.09, 0.013),
                                 (0.098, 0.0075), (0.114, 0.0075), (0.116, 0.0105), (0.12, 0.0105)], "terracotta", n=8)
            for s in (-1, 1):
                a = p0 + axis * 0.112 + Vector((s * 0.007, 0, 0))
                b = p0 + axis * 0.086 + Vector((s * 0.019, 0, 0))
                k = (a + b) / 2 + Vector((s * 0.008, 0, 0))
                m.beam(tuple(a), tuple(k), 0.004, 0.004, "terracotta")
                m.beam(tuple(k), tuple(b), 0.004, 0.004, "terracotta")
            cap = Model("arm")
            s0 = (sh.x + 0.003, sh.y, self.sleeve - 0.003)
            el = (sh.x + 0.031, sh.y - 0.02, self.sleeve + 0.012)
            hd = (sh.x + 0.021, sh.y - 0.016, az + 0.012)
            cap.capsule(s0, el, 0.0105, 0.0078, "skin", n=7)
            cap.capsule(el, hd, 0.0078, 0.0062, "skin", n=7)
            self.add_model(cap, smooth=True)
            self.blob((hd[0] - 0.003, hd[1], hd[2] + 0.004), (0.0075, 0.009, 0.0065), "skin", seg=6, rings=4)
        elif role == "caravan":
            # hooded travelling cloak, staff in the left hand, lead rope in the right; a laden donkey follows
            cloak = "tunic_teal"
            self.overlay(cloak, 0.0024, [((0, mid_y - 0.002, 0), back), above(belt - 0.004)])
            for s in (-1, 1):
                self.overlay(cloak, 0.0024, [((0, mid_y - 0.002, 0), front), above(belt + 0.004),
                                             ((s * 0.0105, 0, 0), (-s, 0, 0))])
            self.panel([0, 1, 2, 3, 4, 5, 6, 7], belt + 0.005, self.hem + 0.01, [cloak], extra=0.004, steps=3)
            rx, ry = self.head_rx + 0.0075, self.head_ry + 0.0075
            hc = Vector((hx, hy + 0.006, ht - 0.026))
            self.blob(hc, (rx, ry, 0.035), cloak, seg=10, rings=7,
                      keep=lambda p: not (p.y < hy - self.head_ry * 0.25 and p.z < ht - 0.004))
            m.plain_box(0, self.front_y - 0.004, chest + 0.016, 0.008, 0.004, 0.008, "bronze")
            m.plain_box(left.x + 0.012, left.y - 0.016, 0.0, 0.007, 0.007, 0.262, "timber")
            self._donkey(m, -0.022, 0.075, right)
        elif role.startswith("raider"):
            # long hair, beard and a red headband; hide mantle over one shoulder, wide belt, leather bracers,
            # small round shield (caetra) on the left arm and a falcata in the right hand
            self._beard("hair")
            self.blob((hx, hy + self.head_ry * 0.72, ht - 0.043), (0.0172, 0.0125, 0.03), "hair", seg=8, rings=6)
            hz = ht - 0.0185
            m.lathe(hx, hy, [(hz, self.head_rx + 0.0052), (hz + 0.005, self.head_rx + 0.0052)], "warpaint", n=10,
                    sy=(self.head_ry + 0.0052) / (self.head_rx + 0.0052))
            c = Vector((0, 0, chest - 0.002))
            no = Vector((-1, 0, 1)).normalized()
            self.overlay("hide", 0.0026, [(c - no * 0.004, -no), above(belt + 0.004)])
            wide_belt("hide_dark", half=0.0065, buckle="bronze")
            for s in (-1, 1):
                self._recolour(1, s, self.hands[s].z + 0.026, self.hands[s].z + 0.056, "leather")
            if role == "raider_bow":
                self._bow(left)
                return
            sx, sz_ = left.x + 0.004, left.z + 0.04
            cy_ = left.y - 0.004
            self.spin((sx, cy_, sz_), (1, 0, 0), [(0.0, 0.03), (0.004, 0.03), (0.0055, 0.027)], "leather", n=10)
            self.spin((sx + 0.0045, cy_, sz_), (1, 0, 0), [(0.0, 0.0215), (0.0025, 0.021), (0.0035, 0.014)], "warpaint", n=10)
            self.spin((sx + 0.007, cy_, sz_), (1, 0, 0), [(0.0, 0.0125), (0.004, 0.0095), (0.0075, 0.003)], "bronze", n=8)
            g = Vector((right.x, right.y - 0.004, right.z + 0.009))
            pts = [g + Vector(d) for d in ((0, -0.006, 0.0), (0, -0.03, 0.0005), (0, -0.054, 0.006), (0, -0.07, 0.016))]
            for (a, b), h in zip(zip(pts, pts[1:]), (0.0095, 0.0115, 0.008)):
                m.beam(tuple(a), tuple(b), 0.003, h, "iron")
            m.beam(tuple(g + Vector((0, 0.01, 0.001))), tuple(pts[0]), 0.005, 0.006, "bronze")
            m.beam(tuple(g + Vector((0, 0.012, -0.004))), tuple(g + Vector((0, 0.008, -0.004))), 0.005, 0.012, "bronze")

    def _bow(self, hand):
        """A bow held upright in the hand and a quiver of arrows on the back. Textured materials, so they stay whole."""
        x, y = hand.x + 0.006, hand.y - 0.012
        curve = ((0.022, -0.072), (-0.002, -0.052), (-0.015, -0.024), (-0.018, 0.008), (-0.015, 0.042), (-0.002, 0.074), (0.022, 0.1))
        pts = [Vector((x, y + dy, hand.z + dz + 0.004)) for dy, dz in curve]
        for a, b in zip(pts, pts[1:]):
            self.tube(a, b, 0.0028, "timber", n=5)
        self.tube(pts[0], pts[-1], 0.0006, "linen", n=3)
        by = self.back_y + 0.014
        q0 = Vector((-0.02, by, self.belt - 0.012))
        ax = Vector((0.4, 0.0, 1.0)).normalized()
        self.spin(q0, ax, [(0.0, 0.0085), (0.07, 0.0105), (0.074, 0.0115)], "hide_dark", n=7)
        for dx in (-0.005, 0.001, 0.007):
            a = q0 + ax * 0.064 + Vector((dx, 0, 0))
            self.tube(a, a + ax * 0.04, 0.0012, "timber_light", n=3)
            self.tube(a + ax * 0.028, a + ax * 0.042, 0.003, "linen", n=3)

    def _mount(self):
        """Lift the finished figure and set it astride a horse. Everything below the seat is in textured
        materials, which the walk shader leaves still (a flat one would swing as an arm up there)."""
        bm = self.bm
        legs = [f for f in bm.faces if f[self.kind] == 2]
        cloth, boot = self.mat("tunic_trouser"), self.mat("hide_dark")
        for f in legs:
            f.material_index = boot if f.calc_center_median().z < 0.022 else cloth
        for v in {v for f in legs for v in f.verts}:
            v.co.x += 0.022 if v.co.x > 0 else -0.022
        for v in bm.verts:
            v.co.z += MOUNT_LIFT
        coat, mane = "hide", "dark"
        yb = 0.012
        self.blob((0, yb, 0.122), (0.033, 0.078, 0.04), coat, seg=9, rings=7)
        for s in (-1, 1):
            for y, lean in ((yb - 0.055, 0.005), (yb + 0.056, -0.008)):
                self.spin((s * 0.02, y + lean, 0.008), (0, -lean * 4, 1), [(0.0, 0.0075), (0.034, 0.0065), (0.056, 0.0088), (0.1, 0.014)], coat, n=5)
                self.spin((s * 0.02, y + lean, 0.0), (0, 0, 1), [(0.0, 0.009), (0.01, 0.0078)], mane, n=5)
        nk0, nk1 = Vector((0, yb - 0.058, 0.135)), Vector((0, yb - 0.105, 0.2))
        self.spin(nk0, nk1 - nk0, [(-0.012, 0.014), (0.0, 0.026), ((nk1 - nk0).length, 0.015), ((nk1 - nk0).length + 0.008, 0.01)], coat, n=7, sq=0.75)
        tilt = Matrix.Rotation(math.radians(40), 3, "X")
        hc = Vector((0, yb - 0.122, 0.198))
        self.blob(hc, (0.0135, 0.032, 0.017), coat, seg=7, rings=5, rot=tilt)
        self.blob(hc + tilt @ Vector((0, -0.024, -0.001)), (0.0105, 0.013, 0.011), mane, seg=6, rings=4)
        for s in (-1, 1):
            self.spin(hc + Vector((s * 0.008, 0.014, 0.012)), (s * 0.25, 0.25, 1), [(0.0, 0.0038), (0.01, 0.0045), (0.022, 0.001)], coat, n=4, sq=0.55)
        crest = Vector((0, 0.012, 0.014))
        self.tube(nk0 + crest * 1.3, nk1 + crest, 0.0048, mane, n=5)
        t0 = Vector((0, yb + 0.074, 0.138))
        self.tube(t0, t0 + Vector((0, 0.018, -0.035)), 0.0055, mane, n=5)
        self.tube(t0 + Vector((0, 0.018, -0.035)), t0 + Vector((0, 0.02, -0.078)), 0.0075, mane, n=5)
        # saddle cloth and reins to the rider's hand
        self.blob((0, yb + 0.008, 0.138), (0.036, 0.042, 0.028), "tunic_red", seg=8, rings=5)
        hand = self.hands[-1]
        self.tube(hc + tilt @ Vector((0, -0.014, -0.006)), (hand.x * 0.6, hand.y, hand.z + MOUNT_LIFT), 0.0011, mane, n=3)

    def _donkey(self, m, dx, y0, rope_hand):
        """A pack donkey facing -y with its nose at about y0: panniers, a bale and a rolled rug on its back.

        Everything is in textured (non-swinging) materials: the walk shader would otherwise swing
        any untextured part below hip height about the person's own hip.
        """
        coat, pale, dark = "stone_dark", "linen", "dark"
        yb = y0 + 0.125          # middle of the barrel
        self.blob((dx, yb, 0.11), (0.033, 0.074, 0.035), coat, seg=8, rings=6)
        self.blob((dx, yb + 0.004, 0.096), (0.027, 0.06, 0.024), pale, seg=8, rings=4)
        for s in (-1, 1):
            for y, lean in ((yb - 0.05, 0.004), (yb + 0.052, -0.006)):
                x = dx + s * 0.019
                self.spin((x, y + lean, 0.008), (0, -lean * 4, 1), [(0.0, 0.0072), (0.03, 0.0062), (0.05, 0.0082), (0.088, 0.0125)],
                          coat, n=5)
                self.spin((x, y + lean, 0.0), (0, 0, 1), [(0.0, 0.0085), (0.009, 0.0074)], dark, n=5)
        # neck, head, muzzle, ears, mane, tail
        nk0, nk1 = Vector((dx, yb - 0.058, 0.122)), Vector((dx, yb - 0.098, 0.168))
        self.spin(nk0, nk1 - nk0, [(-0.012, 0.012), (0.0, 0.023), ((nk1 - nk0).length, 0.0155), ((nk1 - nk0).length + 0.008, 0.01)],
                  coat, n=7, sq=0.8)
        tilt = Matrix.Rotation(math.radians(38), 3, "X")
        hc = Vector((dx, yb - 0.112, 0.168))
        self.blob(hc, (0.0135, 0.027, 0.0155), coat, seg=7, rings=5, rot=tilt)
        self.blob(hc + tilt @ Vector((0, -0.02, -0.001)), (0.0105, 0.012, 0.0105), pale, seg=6, rings=4)
        for s in (-1, 1):
            self.spin(hc + Vector((s * 0.008, 0.014, 0.01)), (s * 0.28, 0.25, 1), [(0.0, 0.004), (0.012, 0.0058), (0.034, 0.0012)],
                      coat, n=4, sq=0.55)
            m.plain_box(dx + s * 0.0125, hc.y - 0.004, hc.z + 0.002, 0.002, 0.005, 0.005, dark)
        m.beam(tuple(nk0 + Vector((0, 0.004, 0.02))), tuple(nk1 + Vector((0, 0.01, 0.012))), 0.005, 0.006, dark)
        t0 = Vector((dx, yb + 0.07, 0.125))
        self.tube(t0, t0 + Vector((0, 0.014, -0.04)), 0.0035, coat, n=4)
        self.tube(t0 + Vector((0, 0.014, -0.04)), t0 + Vector((0, 0.016, -0.066)), 0.0052, dark, n=4)
        # pack: blanket, a basket each side, a bale and a rolled rug on top, girth ropes
        self.blob((dx, yb + 0.002, 0.118), (0.0365, 0.042, 0.031), "tunic_red", seg=8, rings=5)
        for s in (-1, 1):
            m.lathe(dx + s * 0.047, yb + 0.002, [(0.082, 0.014), (0.1, 0.0185), (0.126, 0.0205), (0.129, 0.0185)], "thatch",
                    n=8, sy=1.5)
            self.blob((dx + s * 0.047, yb + 0.002, 0.129), (0.0165, 0.025, 0.008), "tunic_sack" if s > 0 else "terracotta",
                      seg=7, rings=4)
            m.beam((dx + s * 0.03, yb + 0.002, 0.127), (dx, yb + 0.002, 0.15), 0.006, 0.003, "hide_dark")
        self.blob((dx, yb - 0.01, 0.16), (0.03, 0.03, 0.018), "linen", seg=8, rings=5)
        self.tube((dx - 0.04, yb + 0.03, 0.158), (dx + 0.04, yb + 0.03, 0.158), 0.0115, "tunic_blue", n=7)
        for x in (-0.024, 0.024):
            self.tube((dx + x - 0.002, yb + 0.03, 0.158), (dx + x + 0.002, yb + 0.03, 0.158), 0.0125, "tunic_yellow", n=7)
        # lead rope from the halter to where the leading hand hangs
        mz = hc + tilt @ Vector((0, -0.012, -0.006))
        m.beam(tuple(mz), (rope_hand.x + 0.002, rope_hand.y + 0.008, rope_hand.z + 0.004), 0.0028, 0.0028, "hide_dark")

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
        swing = {i for i, n in enumerate(self.mats) if n in FLAT or n.startswith("hair")}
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
