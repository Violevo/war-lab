import math
import struct
import zipfile
from pathlib import Path

import texture2ddecoder
import zstandard
from PIL import Image
from PyQt6.QtWidgets import QApplication
from sc_studio.document import Document
from sc_studio.rendering import Renderer, qt_image

z = zipfile.ZipFile("work/Clash.apk")
names = {}
for n in z.namelist():
    if n.endswith(".scattachment"):
        with z.open(n) as stream:
            a = stream.read(200)
        off, length = struct.unpack_from("<II", a, 4)
        name = a[12 : 12 + length].decode("utf8", "replace")
        names[name.split(":/")[-1]] = (n, off)


def get(name):
    n, off = names[name]
    return z.read(n)[off:]


def load(name):
    p = Path("work") / (name + ".sc")
    p.write_bytes(get("sc/" + p.name))
    return Document.load(p)


app = QApplication([])


def atlas(self, index):
    if index not in self.atlases:
        info = self.doc.tables["Textures"]["textures"][index]["highres"]
        w, h = info["width"], info["height"]
        a = info["data"] or get("sc/" + info["external_texture"])
        p = a.find(bytes.fromhex("28b52ffd"))
        if p == -1:
            fmt = struct.unpack_from("<I", a, 8 + struct.unpack_from("<I", a, 4)[0])[0]
            bs = {204: 4, 208: 6}.get(fmt, 6)
            data = a[-(math.ceil(w / bs) * math.ceil(h / bs) * 16) :]
        else:
            data = zstandard.ZstdDecompressor().decompress(
                a[p:], max_output_size=80000000
            )
        s = next(
            i
            for i in (6, 4, 8, 5, 10, 12)
            if math.ceil(w / i) * math.ceil(h / i) * 16 == len(data)
        )
        rgba = texture2ddecoder.decode_astc(data, w, h, s, s)
        self.atlases[index] = qt_image(
            Image.frombytes("RGBA", (w, h), rgba, "raw", "BGRA")
        )
    return self.atlases[index]


Renderer.atlas = atlas


def exports(d):
    return {n: i for i, ns in d.names.items() for n in ns}
