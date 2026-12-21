import math
import struct

import gl as g
import numpy as np
import texture2ddecoder
import zstandard
from flatbuffers.flexbuffers import Loads
from PIL import Image


def mesh(name):
    p, b = g.gl(name + "_default_geo")
    f = g.rel(p[6])
    q = Loads(g.a[f + 4 : f + 4 + g.u(f)])["SC_odin_format"]
    tex = q["materials"][0]["variables"]["textures"]["diffuseTex2D"]
    a = g.z.read("assets/sc3d/" + tex)
    p0 = 4 + struct.unpack_from("<I", a, 4)[0]
    base = p0 - struct.unpack_from("<i", a, p0)[0]

    def field(i):
        return p0 + struct.unpack_from("<H", a, base + 4 + i * 2)[0]

    w = struct.unpack_from("<H", a, field(2))[0]
    h = struct.unpack_from("<H", a, field(3))[0]
    bs = {194: 8, 208: 6, 204: 4, 206: 5}.get(a[field(1)], 6)
    j = a.find(bytes.fromhex("28b52ffd"))
    data = (
        zstandard.ZstdDecompressor().decompress(a[j:], max_output_size=80000000)
        if j > 0
        else a[struct.unpack_from("<I", a, 0)[0] + 4 :]
    )
    if len(data) < math.ceil(w / bs) * math.ceil(h / bs) * 16:
        bs = 8
    print(name, tex, w, h, len(data), bs, flush=True)
    img = np.frombuffer(texture2ddecoder.decode_astc(data, w, h, bs, bs), "u1").reshape(
        h, w, 4
    )[:, :, [2, 1, 0, 3]]
    t, m = q["meshDataInfos"][0]["vertexDescriptors"]
    n = (m["offset"] - t["offset"]) // t["stride"]
    v = np.ndarray((n, 3), "<f4", b, t["offset"], (t["stride"], 4)).copy()
    uv = (
        np.ndarray((n, 2), "<u2", b, m["offset"] + m["stride"] - 4, (m["stride"], 2))
        / 32767
    )
    normal = np.ndarray((n, 3), "i1", b, m["offset"], (m["stride"], 1)) / 127
    ids = np.ndarray((n, 4), "u1", b, t["offset"] + 12, (20, 1))
    bones = [
        g.a[g.rel(k[6]) + 4 : g.rel(k[6]) + 4 + g.u(g.rel(k[6]))].decode()
        for k in map(g.obj, g.vec(g.rel(p[13])))
    ]
    idx = np.concatenate(
        [
            np.frombuffer(b, "<u2", g.u(o[3]), g.u(o[1]) if o[1] else 0)
            for o in map(g.obj, g.vec(g.rel(p[0]))[:-1])
        ]
    ).reshape(-1, 3)
    return v, uv, img, idx, normal, ids[:, 0], bones[-(int(ids.max()) + 1) :]


def render(v, uv, img, idx, normal, size=200, angle=0.68, flip=False):
    px, py, pz = v.T
    x = px * math.cos(angle) + pz * math.sin(angle)
    z = pz * math.cos(angle) - px * math.sin(angle)
    y = -py * 0.9 + z * 0.436
    depth = z * 0.9 + py * 0.436
    k = size * 0.7 / (py.max() - py.min())
    x = x * k + size / 2
    y = y * k + size * 0.82
    pt = np.stack([x, y, depth], 1)[idx]
    low = pt[:, :, :2].min(1).astype(int).clip(0, size - 1)
    hi = pt[:, :, :2].max(1).astype(int).clip(0, size - 1)
    w, h = (hi - low + 1).T
    face = np.repeat(np.arange(len(idx)), w * h)
    u = np.arange(len(face)) - np.repeat(np.cumsum(w * h) - w * h, w * h)
    ix = low[face, 0] + u % w[face]
    iy = low[face, 1] + u // w[face]
    a, b, c = pt.transpose(1, 0, 2)
    d = b - a
    e = c - a
    det = (d[:, 0] * e[:, 1] - e[:, 0] * d[:, 1])[face]
    dx = ix + 0.5 - a[face, 0]
    dy = iy + 0.5 - a[face, 1]
    with np.errstate(all="ignore"):
        r = (dx * e[face, 1] - dy * e[face, 0]) / det
        s = (dy * d[face, 0] - dx * d[face, 1]) / det
    yes = (r >= 0) & (s >= 0) & (r + s <= 1)
    f = face[yes]
    ix = ix[yes]
    iy = iy[yes]
    r = r[yes]
    s = s[yes]
    order = np.argsort(a[f, 2] + r * d[f, 2] + s * e[f, 2])
    bary = np.stack((1 - r - s, r, s), 1)
    uu, vv = np.einsum("ij,ijk->ik", bary, uv[idx[f]]).T
    if flip:
        vv = 1 - vv
    col = img[
        (vv * len(img)).astype(int) % len(img),
        (uu * img.shape[1]).astype(int) % img.shape[1],
    ].copy()
    light = np.einsum("ij,ijk->ik", bary, normal[idx[f]]) @ np.array([-0.4, 0.65, 0.5])
    col[:, :3] = np.clip(
        col[:, :3].astype(float) * (0.87 + 0.57 * light[:, None]), 0, 255
    )
    col[:, 3] = 255
    out = np.zeros((size, size, 4), "uint8")
    out[iy[order], ix[order]] = col[order]
    return Image.fromarray(out)
