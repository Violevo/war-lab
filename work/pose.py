import math

import gl as g
import numpy as np
from hero import lookup
from models import mesh, render
from PIL import Image

offsets = {
    "archerqueen": {10: [7, 11, 4]},
    "grandwarden": {1: [10, 14, 2], 11: [-10, 8, 2]},
    "royalchampion": {2: [8, 12, 1], 3: [-6, 10, 3]},
    "barbking": {2: [9, 12, 2]},
    "princeminion": {3: [9, 12, 0]},
}


def bake(name, id):
    v, uv, img, idx, n, ids, bones = mesh(name)
    p, b = g.gl(name + "_default_geo")
    acc = [g.obj(k) for k in g.vec(g.rel(p[0]))]
    for j, loc in offsets.get(name, {}).items():
        a = acc[j]
        subset = np.unique(np.frombuffer(b, "<u2", g.u(a[3]), g.u(a[1]) if a[1] else 0))
        pts = v[subset]
        pts -= pts.mean(0)
        if name == "archerqueen":
            pts[:, [0, 1, 2]] = pts[:, [2, 0, 1]]
        v[subset] = pts + loc
    h = v[:, 1].max()
    frames = Image.new("RGBA", (144 * 12, 144))
    for frame in range(12):
        u = v.copy()
        x, y, z = u.T
        phase = frame * math.pi / 6
        cycle = np.sin(phase)
        foot = np.clip(0.4 - y / h, 0, 0.4)
        z += foot * np.sign(x) * cycle * 0.32 * h
        y += np.maximum(0, foot * np.sign(x) * np.cos(phase)) * 0.16 * h
        upper = np.clip((np.abs(x) / h - 0.13) * 3, 0, 1)
        if name in ["dragonduke", "electro_owl", "princeminion"]:
            y += upper * cycle * h * 0.16
        else:
            z -= np.sign(x) * upper * cycle * h * 0.11
        y += h * (
            0.035 * np.sin(phase)
            if name in ["grandwarden", "dragonduke", "electro_owl", "princeminion"]
            else 0.025 * np.cos(phase * 2)
        )
        im = render(u, uv, img, idx, n, 180, 0.7 + cycle * 0.09)
        frames.paste(im.resize((144, 144), Image.Resampling.LANCZOS), (frame * 144, 0))
    frames.save("work/sprites/" + str(id) + ".webp", quality=94)


for id, name in lookup.items():
    bake(name, id)
