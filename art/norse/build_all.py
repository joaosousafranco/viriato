"""Build every Norse model into public/models/norse.

Buildings and marks only; the figures need Blender's MPFB extension and are built by art/norse/people.py.

Run: blender -b -P art/norse/build_all.py [-- house5 farm_crop2 ...]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import civic, crafts, defence, farms, harbour, houses, marks, ships, works  # noqa: E402
from kit import run  # noqa: E402

ALL = {}
for mod in (houses, farms, crafts, civic, defence, harbour, marks, ships, works):
    ALL.update(mod.BUILDERS)

if __name__ == "__main__":
    run(ALL)
