import json

from artwork import Renderer, exports, load
from make import folder, sheet
from mapart import mapped
from village_editor import _preview_levels

m = mapped()
levels = _preview_levels(15)
data = json.loads((folder / "b.json").read_text())
for f, name, k in [
    ("chr_lava_hound", "Stone_Gargoyle7_fly_2", 4000017),
    ("chr_super_witch", "super_necromancer_lvl1_run_2", 4000066),
]:
    d = load(f)
    sheet(Renderer(d), exports(d), name, k, 12, 132)
d = load("buildings")
r = Renderer(d)
e = exports(d)
for j, key in enumerate(
    [
        "Hidden Tesla",
        "Bomb",
        "Spring Trap",
        "Giant Bomb",
        "Air Bomb",
        "Seeking Air Mine",
        "Skeleton Trap",
        "Tornado Trap",
    ]
):
    f, n, _ = m[key, levels[key]]
    print(f, n)
    if n in e:
        sheet(r, e, n, "b" + str(36 + j))
        data[key] = 36 + j
(folder / "b.json").write_text(json.dumps(data))
