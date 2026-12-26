import json
from pathlib import Path

from armies import DATABASE


def mapped():
    entries = {}
    for table in ["buildings", "hero_flags", "traps"]:
        for p in (DATABASE / table).glob("*.json"):
            if p.name.startswith("_"):
                continue
            a = json.loads(p.read_bytes())
            rows = a["rows"]
            first = rows[0]["raw_fields"]
            for i, row in enumerate(rows):
                raw = row["raw_fields"]
                key = a["identity"]["name"]
                entries[key, i + 1] = (
                    Path(raw.get("SWF") or first.get("SWF", "")).stem,
                    raw.get("ExportName")
                    or raw.get("ExportNameDefault")
                    or first.get("ExportName"),
                    raw.get("ExportNameBase"),
                )
    return entries


items = list(
    dict.fromkeys(
        (i["key"], i["level"])
        for i in json.loads(Path("outputs/village.json").read_bytes())["boards"][0][
            "items"
        ]
    )
)
