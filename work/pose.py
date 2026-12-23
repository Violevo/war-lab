"""Bake procedural poses for the local 3D models, anchored at their feet."""

import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import gl as g
import numpy as np
from hero import lookup
from models import mesh, render
from PIL import Image

# Accessory submeshes are stored separately in the bind pose.
offsets = {
    "archerqueen": {10: [6.7, 11, 3], 13: [6.7, 12.6, 3]},
    "grandwarden": {1: [9.4, 14, 0], 11: [-9, 9, 1]},
    "royalchampion": {2: [6.7, 13, 1], 3: [-6, 11, 2]},
    "barbking": {2: [10, 13, 2]},
    "princeminion": {3: [10, 13, 0]},
}
OUT = Path("work/sprites")
VIEWS = tuple(math.pi * fraction for fraction in (0.94, 0.75, 0.5, 0.25, 0.06))
CELL = 144


def bake(item):
    actor, name = item
    v, uv, texture, idx, normals, ids, weights, bones = mesh(name)
    p, b = g.gl(name + "_default_geo")
    acc = [g.obj(k) for k in g.vec(g.rel(p[0]))]
    weapon = np.zeros(len(v), dtype=bool)
    for j, loc in offsets.get(name, {}).items():
        a = acc[j]
        subset = np.unique(np.frombuffer(b, "<u2", g.u(a[3]), g.u(a[1]) if a[1] else 0))
        pts = v[subset]
        pts -= pts.mean(0)
        if name == "archerqueen":
            pts = pts[:, [0, 2, 1]]
        v[subset] = pts + loc
        if loc[0] > 0:
            weapon[subset] = True

    def influence(*parts):
        mask = np.array([any(part in bone.lower() for part in parts) for bone in bones])
        return (mask[ids] * weights).sum(1).clip(0, 1)

    wings = influence("wing")
    cloak = influence("cape", "tail", "robe", "hair")
    arm = influence(
        "wrist", "elbow", "forearm", "thumb", "index", "middle", "pinky", "ring_"
    )
    arm[weapon] = 1
    h = v[:, 1].max()
    pet = actor >= 73000000
    flying = name in ("electro_owl", "dragonduke", "princeminion")
    frames = Image.new("RGBA", (CELL * 16, CELL * 3 * len(VIEWS)))
    for row, count in enumerate((12, 8, 16)):
        for frame in range(count):
            phase = frame * math.tau / count
            u = v.copy()
            x, y, z = u.T
            stride = math.sin(phase) if row == 0 and not flying else 0
            upper = np.clip(y / h * 1.8, 0, 1)
            leg = np.clip(1 - y / (h * 0.39), 0, 1) * (1 - cloak)
            side = np.sign(x) * (np.sign(z) if pet else 1)
            z += leg * side * stride * h * 0.145
            if stride or (row == 0 and not flying):
                y += leg * np.maximum(0, side * math.cos(phase)) * h * 0.085
                y += h * 0.023 * (1 - math.cos(phase * 2))
            else:
                y += upper * h * 0.013 * math.sin(phase)
            if flying:
                y += h * 0.044 * math.sin(phase)
                y += wings * np.abs(x) * 0.62 * math.sin(phase + 0.6)
            z -= cloak * h * (0.044 + 0.035 * math.sin(phase - 0.8))
            if not pet:
                z -= arm * side * stride * h * 0.11
            twist = stride * 0.12
            if row == 2:
                # Anticipation, release at frame six, then settle.
                swing = np.interp(frame, [0, 3, 6, 8, 15], [0, -0.5, 1, 0.74, 0])
                twist = swing * (0.32 if name in ("barbking", "royalchampion") else 0.16)
                z += upper * h * swing * (0.19 if pet else 0.10)
                y -= upper * h * swing * (0.12 if pet else 0.025)
                if not pet:
                    reach = arm * (x > 0)
                    if name in (
                        "barbking",
                        "royalchampion",
                        "grandwarden",
                        "princeminion",
                    ):
                        angle = swing * (1.65 if name == "barbking" else 1.17)
                        pivot = h * 0.41
                        dy = y[weapon] - pivot
                        dz = z[weapon].copy()
                        y[weapon] = pivot + dy * math.cos(angle) - dz * math.sin(angle)
                        z[weapon] = dy * math.sin(angle) + dz * math.cos(angle)
                    lift = max(0, swing) if name == "archerqueen" else -min(0, swing)
                    y += reach * lift * h * 0.17
                    z += reach * swing * h * 0.13
                    x -= reach * max(0, swing) * h * 0.09
            # Counter-rotate the shoulders over the planted hips. Keep loose
            # fabric behind the turn and rotate held weapons as rigid parts.
            if not pet:
                weight = np.clip((v[:, 1] / h - 0.32) * 3.3, 0, 1)
                weight[weapon] = 1
                angle = weight * twist * (1 - 0.45 * cloak)
                sin, cos = np.sin(angle), np.cos(angle)
                x[:], z[:] = cos * x + sin * z, cos * z - sin * x
                x += upper * h * 0.025 * stride
            for view, angle in enumerate(VIEWS):
                im = render(u, uv, texture, idx, normals, 180, angle, height=h)
                frames.paste(
                    im.resize((CELL, CELL), Image.Resampling.LANCZOS),
                    (frame * CELL, (row * len(VIEWS) + view) * CELL),
                )
    frames.save(OUT / f"model_{actor}.webp", lossless=True, method=2)
    frames.crop((0, 3 * CELL, 12 * CELL, 4 * CELL)).save(
        OUT / f"{actor}.webp", quality=94
    )


if __name__ == "__main__":
    with ProcessPoolExecutor(max_workers=3) as pool:
        list(pool.map(bake, lookup.items()))
