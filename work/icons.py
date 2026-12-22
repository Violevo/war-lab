import json
import sys
from pathlib import Path

from armies import DATABASE
from artwork import Renderer, exports, load
from make import sheet

d = load("ui")
e = exports(d)
r = Renderer(d)


def loadout_icons():
    # Pet and equipment rows use names in saved armies, not numeric global IDs.
    icons = {}
    for table in ("pets", "character_items"):
        for path in (DATABASE / table).glob("*.json"):
            if path.name.startswith("_"):
                continue
            record = json.loads(path.read_bytes())
            symbol = record["rows"][0]["raw_fields"].get("IconExportName")
            if symbol in e and not record["identity"]["name"].startswith("UNUSED"):
                icons[record["identity"]["name"]] = symbol
    icons.update(
        {
            "Archer Queen": "hero_art_aq_large",
            "Barbarian King": "hero_art_bk_large",
            "Minion Prince": "hero_art_mp_large",
            "Grand Warden": "hero_art_gw_small",
            "Royal Champion": "hero_art_rc_small",
            "Dragon Duke": "icon_hero_dragonDuke",
        }
    )
    available = {}
    for name, symbol in icons.items():
        if symbol not in e:
            continue
        try:
            sheet(
                r, e, symbol, symbol, 1, 220 if symbol.startswith("hero_art") else 120
            )
        except (KeyError, ValueError, OSError, RuntimeError, IndexError) as exc:
            print("Skipping optional portrait", name, exc)
            continue
        available[name] = symbol
        if len(r.atlases) > 8:
            r.atlases.clear()
    Path("work/sprites/loadout.json").write_text(json.dumps(available), encoding="utf8")


loadout_icons()
if "--loadout-only" not in sys.argv:
    for t in ["troops", "heroes", "spells"]:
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
                except (KeyError, ValueError, OSError, RuntimeError, IndexError) as ex:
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
        except (KeyError, ValueError, OSError, RuntimeError, IndexError) as ex:
            print("err", n, repr(ex))
