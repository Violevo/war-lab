"""Recover the original registration of locally rendered village artwork."""

import json
import math
from pathlib import Path

from artwork import Renderer, exports
from mapart import mapped
from sc_studio.document import Document
from sc_studio.rendering import pil_image

FOLDER = Path("work/sprites")


def still_frame(renderer, symbol, kind):
    # War scouting shows full stores regardless of simulated loot.
    if kind in {"Gold Storage", "Elixir Storage", "Dark Elixir Storage"}:
        for child in renderer.resource(symbol).get("children", []):
            if child.get("name") == "resource":
                return max(0, len(renderer.resource(child["id"]).get("frames", [])) - 1)
    # A fixed scouting pose for defenses and drills, independent of playback.
    return {"Cannon": 100, "Dark Elixir Drill": 160}.get(kind, 0)


def sprite(renderer, symbol, frame=0, output=None):
    if output:
        image, rect = renderer.render(symbol, frame)
        pil_image(image).save(FOLDER / f"{output}.webp", lossless=True)
    else:
        rect = renderer.bounds(symbol)
    # Preserve the symbol origin even if sheet() downsampled it.
    return {
        "x": round(rect.left(), 2),
        "y": round(rect.top(), 2),
        "w": math.ceil(rect.width()),
        "h": math.ceil(rect.height()),
        "image": output,
    }


def build():
    levels = json.loads((FOLDER / "levels.json").read_bytes())
    mapping = mapped()
    catalog = {}
    foundations = {}
    for source in ("buildings", "buildings2"):
        document = Document.load(Path("work") / f"{source}.sc")
        renderer = Renderer(document)
        symbols = exports(document)
        for kind, variants in levels.items():
            for level, key in variants.items():
                file, name, base = mapping[kind, int(level)]
                if file != source:
                    continue
                base = base or mapping[kind, 1][2]
                if f"war_{base}" in symbols:
                    base = f"war_{base}"
                if base in symbols and base not in foundations:
                    foundations[base] = sprite(
                        renderer, symbols[base], output=f"ground_{base}"
                    )
                masks = ("", "_1", "_2", "_3") if kind == "Wall" else ("",)
                for suffix in masks:
                    symbol = symbols[name + suffix]
                    frame = still_frame(renderer, symbol, kind)
                    entry = sprite(
                        renderer, symbol, frame, f"view_{key}" if frame else None
                    )
                    if base in foundations:
                        entry["ground"] = foundations[base]
                    catalog[key + suffix] = entry
    (FOLDER / "base_view.json").write_text(json.dumps(catalog))


if __name__ == "__main__":
    build()
