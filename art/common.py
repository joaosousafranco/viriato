"""Tiny low-poly modelling kit for Viriato. Run inside Blender (bpy).

A Model collects solid parts as (verts, faces, material name). Units: 1 = one map tile.
Models are centred on their footprint, sit on z = 0, and face -Y (which becomes +Z in glTF).
"""
import math
import os

import bmesh
import bpy

PALETTE = {
    "plaster": "#efe3c8",
    "plaster_warm": "#e3cda0",
    "ochre": "#d9a441",
    "terracotta": "#c2613b",
    "terracotta_dark": "#9f4c2d",
    "timber": "#6e4a2c",
    "timber_light": "#9a7044",
    "stone": "#a8a091",
    "stone_dark": "#7f786c",
    "stone_light": "#c9c2b3",
    "marble": "#f2ede1",
    "thatch": "#c8a24e",
    "thatch_dark": "#a9853b",
    "linen": "#ece2c9",
    "hide": "#a67c52",
    "hide_dark": "#86603c",
    "red": "#a3322a",
    "blue": "#3d6a8f",
    "soil": "#7b5b39",
    "soil_light": "#96774d",
    "wheat": "#d9b84b",
    "green": "#5f8b36",
    "green_dark": "#3f6b2b",
    "water": "#3f86a6",
    "bronze": "#b48c3c",
    "dark": "#33251b",
    "char": "#2a2623",
    "skin": "#d9a37c",
    "white": "#f4f1ea",
    "purple": "#6d3f73",
    "paving": "#b9b09c",
}


def _linear(hex_color):
    h = hex_color.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb] + [1.0]


# How far (in tiles) surfaces of each material are pushed about to look hand-built.
WOBBLE = {
    "marble": 0.0015, "bronze": 0.001, "water": 0.0, "paving": 0.004, "dark": 0.002,
    "plaster": 0.006, "plaster_warm": 0.007, "ochre": 0.005, "red": 0.005,
    "stone": 0.008, "stone_dark": 0.009, "stone_light": 0.005,
    "timber": 0.004, "timber_light": 0.004, "char": 0.008,
    "thatch": 0.016, "thatch_dark": 0.016, "hide": 0.012, "hide_dark": 0.012,
    "linen": 0.008, "soil": 0.006, "soil_light": 0.006, "wheat": 0.012,
    "terracotta": 0.004, "terracotta_dark": 0.004, "green": 0.012, "green_dark": 0.012,
}


def _wobble(v, amp):
    """Smooth pseudo-noise displacement. Depends only on position, so touching parts stay joined."""
    x, y, z = v
    if amp <= 0:
        return v
    dx = math.sin(x * 23.1 + y * 11.7 + z * 17.3) + 0.6 * math.sin(x * 51.3 - z * 43.9 + y * 29.0)
    dy = math.sin(y * 21.7 - x * 13.1 + z * 19.9) + 0.6 * math.sin(y * 47.1 + x * 37.7 - z * 31.0)
    dz = math.sin(z * 25.3 + x * 15.7 - y * 12.9) + 0.6 * math.sin(z * 55.7 - y * 41.3 + x * 33.1)
    # keep anything resting on the ground on the ground
    ground = min(1.0, max(0.0, z / 0.03))
    return (x + dx * amp, y + dy * amp, z + dz * amp * ground)


def _lattice(h, b, step=0.13):
    """Coordinates across one box axis: edge, bevel line, evenly spaced interior, bevel line, edge."""
    inner = h - b
    n = max(1, int(round(2 * inner / step)))
    mid = [-inner + 2 * inner * i / n for i in range(n + 1)]
    return [-h] + mid + [h]


class Model:
    def __init__(self, name):
        self.name = name
        self.parts = []

    def _add(self, verts, faces, mat):
        self.parts.append((verts, faces, mat))

    def plain_box(self, cx, cy, z0, sx, sy, sz, mat, rot=0.0):
        c, s = math.cos(rot), math.sin(rot)
        verts = []
        for z in (z0, z0 + sz):
            for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                x, y = dx * sx / 2, dy * sy / 2
                verts.append((cx + x * c - y * s, cy + x * s + y * c, z))
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self._add(verts, faces, mat)

    def box(self, cx, cy, z0, sx, sy, sz, mat, rot=0.0, bevel=0.012):
        """Box centred at (cx, cy), base at z0, rotated about Z by rot radians.

        Edges are chamfered and big faces are divided into a grid, so the surface can be
        made slightly uneven and shades with rounded corners instead of razor edges.
        """
        small = min(sx, sy, sz)
        if small < 0.035:
            return self.plain_box(cx, cy, z0, sx, sy, sz, mat, rot)
        b = min(bevel, small * 0.28)
        half = (sx / 2, sy / 2, sz / 2)
        lat = [_lattice(h, b) for h in half]
        c, s = math.cos(rot), math.sin(rot)

        def place(p):
            q = [min(max(p[i], -(half[i] - b)), half[i] - b) for i in range(3)]
            d = [p[i] - q[i] for i in range(3)]
            n = math.sqrt(sum(k * k for k in d))
            if n > 1e-9:
                p = [q[i] + d[i] / n * b for i in range(3)]
            return (cx + p[0] * c - p[1] * s, cy + p[0] * s + p[1] * c, z0 + half[2] + p[2])

        verts, faces = [], []
        for axis in range(3):
            u, v = [i for i in range(3) if i != axis]
            for sign in (-1, 1):
                base = len(verts)
                nu, nv = len(lat[u]), len(lat[v])
                for a in lat[u]:
                    for bb in lat[v]:
                        p = [0.0, 0.0, 0.0]
                        p[axis] = sign * half[axis]
                        p[u] = a
                        p[v] = bb
                        verts.append(place(p))
                for i in range(nu - 1):
                    for j in range(nv - 1):
                        k = base + i * nv + j
                        faces.append((k, k + nv, k + nv + 1, k + 1))
        self._add(verts, faces, mat)

    def beam(self, p0, p1, w, h, mat):
        """A plain bar from p0 to p1 with cross-section w (sideways) by h (upwards from the line)."""
        d = [p1[i] - p0[i] for i in range(3)]
        side = (d[1], -d[0], 0.0)
        n = math.hypot(side[0], side[1])
        side = (1.0, 0.0, 0.0) if n < 1e-9 else (side[0] / n, side[1] / n, 0.0)
        up = (side[1] * d[2] - side[2] * d[1], side[2] * d[0] - side[0] * d[2], side[0] * d[1] - side[1] * d[0])
        n = math.sqrt(sum(k * k for k in up))
        up = tuple(k / n for k in up)
        if up[2] < 0:
            up = tuple(-k for k in up)
        verts = []
        for p in (p0, p1):
            for a, bb in ((-0.5, 0.0), (0.5, 0.0), (0.32, 1.0), (-0.32, 1.0)):
                verts.append(tuple(p[i] + side[i] * w * a + up[i] * h * bb for i in range(3)))
        faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        self._add(verts, faces, mat)

    def ribs(self, tl, tr, bl, br, mat, spacing=0.072):
        """Raised tile ridges running from the top edge of a roof slope down to its eave."""
        length = math.sqrt(sum((br[i] - bl[i]) ** 2 for i in range(3)))
        n = max(2, int(round(length / spacing)))
        for k in range(n + 1):
            t = k / n
            top = tuple(tl[i] + (tr[i] - tl[i]) * t for i in range(3))
            bot = tuple(bl[i] + (br[i] - bl[i]) * t for i in range(3))
            # let the tiles overhang the eave a little
            bot = tuple(bot[i] + (bot[i] - top[i]) * 0.04 for i in range(3))
            self.beam(top, bot, 0.03, 0.02, "terracotta_dark" if k % 3 == 1 else mat)

    def frustum(self, cx, cy, z0, r1, r2, h, mat, n=8, rot=0.0, sy=1.0):
        """Cylinder / cone section. sy squashes it along Y. Round in section, ringed up its height."""
        r2 = max(r2, 0.0005)
        n = max(n, 10) if max(r1, r2) > 0.05 else n
        rings = max(1, int(round(h / 0.11)))
        verts = []
        for k in range(rings + 1):
            f = k / rings
            for i in range(n):
                a = rot + i * 2 * math.pi / n
                r = r1 + (r2 - r1) * f
                verts.append((cx + math.cos(a) * r, cy + math.sin(a) * r * sy, z0 + h * f))
        faces = [tuple(reversed(range(n))), tuple(range(rings * n, (rings + 1) * n))]
        for k in range(rings):
            for i in range(n):
                j = (i + 1) % n
                faces.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
        self._add(verts, faces, mat)

    def gable(self, cx, cy, z0, sx, sy, h, mat, axis="x", thickness=0.0):
        """Triangular prism roof. The ridge runs along `axis`."""
        if axis == "x":
            length, half = sx, sy / 2
            pt = lambda u, v, w: (cx + u, cy + v, z0 + w)
        else:
            length, half = sy, sx / 2
            pt = lambda u, v, w: (cx + v, cy + u, z0 + w)
        l = length / 2
        verts = [pt(-l, -half, 0), pt(-l, half, 0), pt(-l, 0, h), pt(l, -half, 0), pt(l, half, 0), pt(l, 0, h)]
        faces = [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)]
        self._add(verts, faces, mat)
        if mat.startswith("terracotta") and h > 0.05 and min(sx, sy) > 0.15:
            # verts: 0/3 one eave, 1/4 the other, 2/5 the ridge
            self.ribs(verts[2], verts[5], verts[0], verts[3], mat)
            self.ribs(verts[2], verts[5], verts[1], verts[4], mat)
            self.beam(verts[2], verts[5], 0.055, 0.03, "terracotta_dark")
        if thickness:
            self.box(cx, cy, z0 - thickness, sx, sy, thickness, mat)

    def hip(self, cx, cy, z0, sx, sy, h, mat, ridge=0.0, axis="x"):
        """Hipped roof; ridge = 0 gives a pyramid."""
        hx, hy = sx / 2, sy / 2
        r = ridge / 2
        if axis == "x":
            top = [(cx - r, cy, z0 + h), (cx + r, cy, z0 + h)]
        else:
            top = [(cx, cy - r, z0 + h), (cx, cy + r, z0 + h)]
        verts = [(cx - hx, cy - hy, z0), (cx + hx, cy - hy, z0), (cx + hx, cy + hy, z0), (cx - hx, cy + hy, z0)] + top
        if axis == "x":
            faces = [(0, 3, 2, 1), (0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)]
        else:
            faces = [(0, 3, 2, 1), (1, 2, 5, 4), (3, 0, 4, 5), (0, 1, 4), (2, 3, 5)]
        self._add(verts, faces, mat)
        if mat.startswith("terracotta"):
            v = verts
            if axis == "x":
                slopes = [(v[4], v[5], v[0], v[1]), (v[5], v[4], v[2], v[3]), (v[5], v[5], v[1], v[2]), (v[4], v[4], v[3], v[0])]
            else:
                slopes = [(v[4], v[5], v[1], v[2]), (v[5], v[4], v[3], v[0]), (v[4], v[4], v[0], v[1]), (v[5], v[5], v[2], v[3])]
            for tl, tr, bl, br in slopes:
                self.ribs(tl, tr, bl, br, mat)
            if ridge > 0:
                self.beam(v[4], v[5], 0.055, 0.03, "terracotta_dark")
            for corner in v[:4]:
                top = v[4] if sum((corner[i] - v[4][i]) ** 2 for i in range(3)) < sum((corner[i] - v[5][i]) ** 2 for i in range(3)) else v[5]
                self.beam(top, corner, 0.045, 0.026, "terracotta_dark")

    def ball(self, cx, cy, cz, r, mat, sz=1.0, seg=8, rings=5):
        verts = [(cx, cy, cz - r * sz)]
        for j in range(1, rings):
            phi = math.pi * j / rings
            for i in range(seg):
                a = i * 2 * math.pi / seg
                verts.append((cx + math.sin(phi) * math.cos(a) * r, cy + math.sin(phi) * math.sin(a) * r, cz - math.cos(phi) * r * sz))
        verts.append((cx, cy, cz + r * sz))
        top = len(verts) - 1
        faces = []
        for i in range(seg):
            j = (i + 1) % seg
            faces.append((0, 1 + j, 1 + i))
            faces.append((top, top - seg + i, top - seg + j))
        for k in range(rings - 2):
            a0 = 1 + k * seg
            for i in range(seg):
                j = (i + 1) % seg
                faces.append((a0 + i, a0 + j, a0 + seg + j, a0 + seg + i))
        self._add(verts, faces, mat)

    def column(self, cx, cy, z0, h, mat="marble", r=0.035):
        self.box(cx, cy, z0, r * 2.8, r * 2.8, 0.02, mat)
        self.frustum(cx, cy, z0 + 0.02, r, r * 0.85, h - 0.045, mat, n=10)
        self.box(cx, cy, z0 + h - 0.025, r * 2.8, r * 2.8, 0.025, mat)

    def export(self, out_dir):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        mesh = bpy.data.meshes.new(self.name)
        verts, faces, face_mats = [], [], []
        names = []
        for pv, pf, mat in self.parts:
            if mat not in names:
                names.append(mat)
            base = len(verts)
            amp = WOBBLE.get(mat, 0.004)
            verts.extend(_wobble(v, amp) for v in pv)
            for f in pf:
                faces.append(tuple(base + i for i in f))
                face_mats.append(names.index(mat))
        mesh.from_pydata(verts, [], faces)
        for n in names:
            m = bpy.data.materials.new(n)
            m.use_nodes = True
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Base Color"].default_value = _linear(PALETTE[n])
            bsdf.inputs["Roughness"].default_value = 0.9
            m.diffuse_color = _linear(PALETTE[n])
            mesh.materials.append(m)
        for poly, mi in zip(mesh.polygons, face_mats):
            poly.material_index = mi
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        scene = bpy.context.scene or bpy.data.scenes.new("Scene")
        scene.collection.objects.link(obj)
        path = os.path.join(out_dir, self.name + ".glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True)
        return path
