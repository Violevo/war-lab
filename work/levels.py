import json

from artwork import Renderer, exports, load
from make import folder, sheet
from mapart import items, mapped

m = mapped()
catalog = {}
for f in ["buildings", "buildings2"]:
    d = load(f)
    r = Renderer(d)
    e = exports(d)
    for idx, (k, top) in enumerate(items):
        for level in range(1, top + 1):
            file, name, base = m[k, level]
            if file != f:
                continue
            key = f"lv{idx}_{level}"
            try:
                sheet(r, e, name, key, w=320)
                if k == "Wall":
                    for j in [1, 2, 3]:
                        sheet(r, e, name + "_" + str(j), key + "_" + str(j))
                catalog.setdefault(k, {})[level] = key
            except Exception as exc:
                print("FAIL", k, level, repr(exc))
    del d, r
(folder / "levels.json").write_text(json.dumps(catalog))
