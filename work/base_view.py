"""Recover the original registration of locally rendered village artwork."""

import json
import math
from pathlib import Path

from artwork import Renderer, exports
from mapart import mapped
from sc_studio.document import Document

FOLDER = Path("work/sprites")


def build():
    levels = json.loads((FOLDER / "levels.json").read_bytes())
    mapping = mapped()
    catalog = {}
    for source in ("buildings", "buildings2"):
        document = Document.load(Path("work") / f"{source}.sc")
        renderer = Renderer(document)
        symbols = exports(document)
        for kind, variants in levels.items():
            for level, key in variants.items():
                file, name, _ = mapping[kind, int(level)]
                if file != source:
                    continue
                masks = ("", "_1", "_2", "_3") if kind == "Wall" else ("",)
                for suffix in masks:
                    symbol = symbols[name + suffix]
                    rect = renderer.bounds(symbol)
                    # Preserve the symbol origin even if sheet() downsampled it.
                    catalog[key + suffix] = {
                        "x": round(rect.left(), 2),
                        "y": round(rect.top(), 2),
                        "w": math.ceil(rect.width()),
                        "h": math.ceil(rect.height()),
                    }
    (FOLDER / "base_view.json").write_text(json.dumps(catalog))


if __name__ == "__main__":
    build()
