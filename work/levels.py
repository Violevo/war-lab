import json

from artwork import Renderer, exports, load
from make import folder, sheet
from mapart import items, mapped
from town_halls import HALLS, keys, profile

m = mapped()
# Preserve the original sprite IDs (including wall masks) across upgrades.
kinds = list(dict.fromkeys([k for k, _ in items] + list(keys.values())))
caps = profile(max(HALLS))[1]
catalog = {}
for f in ["buildings", "buildings2"]:
    d = load(f)
    r = Renderer(d)
    e = exports(d)
    for idx, k in enumerate(kinds):
        for level in range(1, caps[k] + 1):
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
                raise RuntimeError(f"Missing artwork for {k} level {level}") from exc
    del d, r
for kind, cap in caps.items():
    if len(catalog.get(kind, {})) != cap:
        raise RuntimeError(f"Incomplete building artwork for {kind}")
(folder / "levels.json").write_text(json.dumps(catalog))
