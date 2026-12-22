"""Build private, level-specific motion sheets on the same grid as base_view."""

import csv
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from artwork import Renderer, exports, load, names
from battle_catalogue import DECODED, _groups, build_battle_catalogue, shot_sources
from hero import lookup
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
        # Retain the cardinal and diagonal bearings for nine-view machines.
        count = int(spec.get("DirectionCount") or 3)
        bearings = range(1, count + 1, 2 if count == 9 else 1)
        keys = (
            [name + "_" + str(i) for i in bearings]
            if spec.get("HasDirections") == "TRUE"
            else [name]
        )
        if not all(k in symbols for k in keys):
            print("Missing clip", key, action, name)
            continue
        if name not in seen:
            seen[name] = len(clips)
            directions = []
            pivots = []
            for export in keys:
                symbol = symbols[export]
                children = renderer.resource(symbol)["children"]
                placements = renderer.timeline(symbol)[0]["placements"]
                pivots.append(
                    next(
                        (
                            [round(m[4], 2), round(m[5], 2)]
                            for i, m, _ in placements
                            if children[i]["name"] == "attack_pivot"
                        ),
                        None,
                    )
                )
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
                    "pivots": pivots,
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
        if x + image.width + 2 > 4096:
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


def build_source(job):
    src, variants = job
    doc = load(Path(src).stem)
    renderer, symbols = Renderer(doc), exports(doc)
    result = {}
    for animation, (poses, key) in variants.items():
        result[animation] = sheet(renderer, symbols, poses, key)
    print(src, len(result), flush=True)
    return result


def build():
    catalogue = build_battle_catalogue()
    sets = animations()
    sheets, actors = {}, {}
    sources = shot_sources()
    roster = {int(p.stem) for p in OUT.glob("4*.webp") if p.stem.isdigit()}
    roster.update(sources["summons"].values())
    roster.add(4000148)  # Super Yeti's Electromites spawn on damage.
    jobs = {}
    scheduled = set()
    for group in _groups(DECODED, "characters"):
        actor = int(group[0].get("GlobalID") or 0)
        if actor not in roster:
            continue
        levels = []
        for row in group:
            animation = row["Animation"] or group[0]["Animation"]
            poses = sets.get(animation, {})
            src = poses.get("walk", poses.get("idle", {})).get("SWF")
            if src in names and animation not in scheduled:
                key = f"motion_{actor}_{len(levels) + 1}"
                jobs.setdefault(src, {})[animation] = (poses, key)
                scheduled.add(animation)
            levels.append(animation if animation in scheduled else None)
        if any(levels):
            actors[actor] = dict(
                catalogue["actors"][actor],
                levels=levels,
                mobileAttack=group[0].get("CanAttackWhileMoving") == "TRUE",
            )

    # A worker owns a whole source file. Reuse its decoded textures for
    # every level and keep peak atlas memory bounded on smaller machines.
    with ProcessPoolExecutor(max_workers=4) as pool:
        for result in pool.map(build_source, jobs.items()):
            sheets.update(result)
    for actor, info in catalogue["actors"].items():
        if info["kind"] in ("hero", "pet"):
            actors[actor] = info
    data = {
        "models": [
            actor for actor in lookup if (OUT / f"model_{actor}.webp").is_file()
        ],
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
