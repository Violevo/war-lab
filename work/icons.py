import json

from armies import DATABASE
from artwork import Renderer, exports, load
from make import sheet

d = load("ui")
e = exports(d)
r = Renderer(d)
for t in ["troops", "heroes", "spells", "pets"]:
    for p in (DATABASE / t).glob("*.json"):
        if p.name.startswith("_"):
            continue
        a = json.loads(p.read_bytes())
        i = a["identity"]["global_id"]
        x = a["rows"][0]["raw_fields"]
        n = x.get("IconExportName", "")
        if n in e and i:
            try:
                sheet(r, e, n, "i" + str(i), 1, 105)
            except Exception as ex:
                print("err", n, repr(ex))
            if len(r.atlases) > 8:
                r.atlases.clear()
for i, n in {
    28000001: "hero_archerQueen",
    28000002: "hero_grandwarden",
    28000007: "hero_dragonDuke",
    28000004: "hero_warriorPrincess",
    28000000: "hero_barbarianKing",
    28000006: "hero_minionprince",
    26000002: "spell_rage",
    26000005: "spell_freeze",
    26000016: "spell_clone",
    4000052: "unit_siege_machine_balloon_train",
}.items():
    try:
        sheet(r, e, "icon_" + n, "i" + str(i), 1, 110)
    except Exception as ex:
        print("err", n, repr(ex))
