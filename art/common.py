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


class Model:
    def __init__(self, name):
        self.name = name
        self.parts = []

    def _add(self, verts, faces, mat):
        self.parts.append((verts, faces, mat))

    def box(self, cx, cy, z0, sx, sy, sz, mat, rot=0.0):
        """Box centred at (cx, cy), base at z0, rotated about Z by rot radians."""
        c, s = math.cos(rot), math.sin(rot)
        verts = []
        for z in (z0, z0 + sz):
            for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                x, y = dx * sx / 2, dy * sy / 2
                verts.append((cx + x * c - y * s, cy + x * s + y * c, z))
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        self._add(verts, faces, mat)

    def frustum(self, cx, cy, z0, r1, r2, h, mat, n=8, rot=0.0, sy=1.0):
        """Cylinder / cone section. sy squashes it along Y."""
        r2 = max(r2, 0.0005)
        verts = []
        for z, r in ((z0, r1), (z0 + h, r2)):
            for i in range(n):
                a = rot + i * 2 * math.pi / n
                verts.append((cx + math.cos(a) * r, cy + math.sin(a) * r * sy, z))
        faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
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

    def ball(self, cx, cy, cz, r, mat, sz=1.0, seg=6, rings=4):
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
        self.frustum(cx, cy, z0 + 0.02, r, r * 0.85, h - 0.045, mat, n=7)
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
            verts.extend(pv)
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
