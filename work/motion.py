"""Build private, level-specific motion sheets on the same grid as base_view."""

import csv
import json
from pathlib import Path

from artwork import Renderer, exports, load, names
from battle_catalogue import DECODED, _groups, build_battle_catalogue, shot_sources
from PIL import Image
from sc_studio.rendering import pil_image

OUT = Path("work/sprites")


def animations():
    # Blocks have different column layouts, even within one troop family.
    sets = {}
    with (DECODED / "client/animations.csv.decoded").open(encoding="utf-8-sig") as f:
        for row in csv.reader(f):
            if not row:
                continue
            if row[0]:
                poses = sets.setdefault(row[0], {})
            elif row[1] == "Name":
                columns = row
            elif row[1] in ("walk", "idle", "attack"):
                poses.setdefault(row[1], dict(zip(columns, row)))
    return sets


def duration(doc, symbol):
    # Many flight clips have a static wrapper around a looping child.
    kind, clip = doc.index[symbol]
    if kind != "movieclips":
        return 1
    if clip["frames_count"] > 1:
        return clip["frames_count"]
    return max((duration(doc, child) for child in clip["children_ids"]), default=1)


def sheet(renderer, symbols, poses, key):
    clips, seen, cells = [], {}, []
    result = {"image": key, "clips": clips}
    for action, spec in poses.items():
        name = spec["ExportName"]
        keys = (
            [name + "_" + str(i) for i in (1, 2, 3)]
            if spec.get("HasDirections") == "TRUE"
            else [name]
        )
        if not all(k in symbols for k in keys):
            print("Missing clip", key, action, name)
            continue
        if name not in seen:
            seen[name] = len(clips)
            directions = []
            for export in keys:
                symbol = symbols[export]
                frames = []
                for index in range(duration(renderer.doc, symbol)):
                    image, rect = renderer.render(symbol, index)
                    # Keep the original origin, including negative offsets and
                    # the built-in ground shadow, through every change of pose.
                    cell = [
                        0,
                        0,
                        image.width(),
                        image.height(),
                        round(rect.left(), 2),
                        round(rect.top(), 2),
                    ]
                    frames.append(cell)
                    cells.append((cell, pil_image(image)))
                directions.append(frames)
            clips.append(
                {
                    "directions": directions,
                    "fps": renderer.doc.index[symbol][1]["framerate"],
                    "scale": int(spec.get("Scale") or 100) / 100,
                }
            )
        result[action] = seen[name]
        if action == "attack":
            result["contact"] = int(spec.get("ActionFrame") or 0)
    if not cells:
        return None

    # Pack by height with transparent gutters for bilinear sampling at low zoom.
    x = y = 2
    width = bottom = 0
    cells.sort(key=lambda item: -item[0][3])
    for cell, image in cells:
        if x + image.width + 2 > 2048:
            x, y = 2, bottom + 2
        cell[:2] = x, y
        x += image.width + 4
        width = max(width, x)
        bottom = max(bottom, y + image.height + 2)
    atlas = Image.new("RGBA", (width, bottom))
    for cell, image in cells:
        atlas.paste(image, tuple(cell[:2]))
    atlas.save(OUT / (key + ".webp"), lossless=True, method=2)
    return result


def build():
    catalogue = build_battle_catalogue()
    sets = animations()
    sheets, actors = {}, {}
    sources = shot_sources()
    roster = {int(p.stem) for p in OUT.glob("4*.webp") if p.stem.isdigit()}
    roster.update(sources["summons"].values())
    previous = None
    for group in _groups(DECODED, "characters"):
        actor = int(group[0].get("GlobalID") or 0)
        if actor not in roster:
            continue
        levels = []
        for row in group:
            animation = row["Animation"]
            poses = sets.get(animation, {})
            src = poses.get("walk", poses.get("idle", {})).get("SWF")
            if src in names and animation not in sheets:
                if src != previous:
                    doc = load(Path(src).stem)
                    renderer, symbols = Renderer(doc), exports(doc)
                    previous = src
                key = f"motion_{actor}_{len(levels) + 1}"
                sheets[animation] = sheet(renderer, symbols, poses, key)
            levels.append(animation if sheets.get(animation) else None)
        if any(levels):
            actors[actor] = dict(catalogue["actors"][actor], levels=levels)
        print(actor, sum(bool(v) for v in levels), "of", len(levels), flush=True)
    for actor, info in catalogue["actors"].items():
        if info["kind"] in ("hero", "pet"):
            actors[actor] = info
    data = {
        "actors": actors,
        "sheets": sheets,
        "projectiles": catalogue["projectiles"],
        "sources": sources["sources"],
    }
    tmp = OUT / "motion.tmp"
    tmp.write_text(json.dumps(data, separators=(",", ":")))
    tmp.replace(OUT / "motion.json")


if __name__ == "__main__":
    build()
