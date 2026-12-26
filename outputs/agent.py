"""War Lab command line. All paths are relative to the calling directory."""

import argparse
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
from instance import URL


def call(op, **data):
    req = urllib.request.Request(
        URL + "/agent",
        json.dumps(dict(op=op, **data)).encode(),
        {"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=1800) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")
        try:
            message = json.loads(body)["error"]
        except (ValueError, KeyError, TypeError):
            message = body[:400]
        raise ValueError(message) from e
    except urllib.error.URLError as e:
        raise ValueError("Start War Lab with Launch.cmd first") from e


def load(file):
    return json.loads(Path(file).read_text("utf-8-sig"))


def sweep(plans, values):
    if len(plans) != 1 or len(values) < 3:
        raise ValueError("Use --sweep INDEX FIELD VALUE [VALUE ...] with one plan")
    original = plans[0]
    index, field, *changes = values
    index = int(index)
    if not isinstance(original, list) or not 0 <= index < len(original):
        raise ValueError("Sweep index must identify an order, starting at zero")
    if field not in ("second", "tick", "x", "y", "count"):
        raise ValueError("Sweep second, tick, x, y or count")
    if len(changes) > 256:
        raise ValueError("Use at most 256 sweep values")
    variants = []
    for value in changes:
        plan = original.copy()
        order = plan[index] = dict(original[index])
        if field in ("tick", "second"):
            order.pop("tick" if field == "second" else "second", None)
        order[field] = int(value)
        variants.append(plan)
    return variants


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="op", required=True)
    s = sub.add_parser("setup")
    s.add_argument("--layout")
    s.add_argument("--defender-th", type=int, choices=range(9, 20), metavar="9–19")
    s.add_argument("--army")
    s.add_argument("--config")
    s.add_argument("--items", action="store_true")
    b = sub.add_parser("batch")
    b.add_argument("setup")
    b.add_argument("files", nargs="+")
    b.add_argument("--seeds", type=int, nargs="+")
    b.add_argument("--hidden", action="store_true", default=None)
    b.add_argument("--ticks", type=int, nargs="+")
    b.add_argument(
        "--sweep",
        nargs="+",
        metavar="VALUE",
        help="zero-based order index, field, then integer values",
    )
    g = sub.add_parser("get")
    g.add_argument("kind", choices=["setup", "run", "plan"])
    g.add_argument("id")
    g.add_argument("--field")
    u = sub.add_parser("publish")
    u.add_argument("run")
    u.add_argument("name")
    u.add_argument("--note", default="")
    sub.add_parser("list")
    sub.add_parser("info", help="Show the running API, game pin and catalogue URLs")
    export = sub.add_parser("export", help="Bundle exact run records with their setups")
    export.add_argument("runs", nargs="+")
    a = p.parse_args()
    if a.op == "export":
        runs = {key: call("get", kind="run", id=key) for key in dict.fromkeys(a.runs)}
        setups = {r["setup"]: None for r in runs.values()}
        for key in setups:
            setups[key] = call("get", kind="setup", id=key)
        return dict(schema=1, runs=runs, setups=setups)
    if a.op == "setup":
        cfg = load(a.config) if a.config else {}
        if a.defender_th is not None:
            cfg["defenderTownHall"] = a.defender_th
        if a.layout:
            cfg.update(
                layout=Path(a.layout).read_text("utf-8-sig"), title=Path(a.layout).stem
            )
        if a.army:
            cfg.update(army=load(a.army), armyName=Path(a.army).stem)
        return call("setup", config=cfg, items=a.items)
    if a.op == "batch":
        plans = []
        for f in a.files:
            data = load(f)
            if isinstance(data, dict):
                if not isinstance(data.get("plans"), list):
                    raise ValueError(f"{f} must contain an order array or a plans list")
                plans.extend(data["plans"])
            else:
                plans.append(data)
        if a.sweep:
            plans = sweep(plans, a.sweep)
        return call(
            "batch",
            setup=a.setup,
            plans=plans,
            **{
                k: v
                for k, v in vars(a).items()
                if v is not None and k in ("seeds", "hidden", "ticks")
            },
        )
    if a.op == "get":
        r = call("get", kind=a.kind, id=a.id)
        if a.field:
            for k in a.field.split("."):
                r = r[int(k)] if isinstance(r, list) else r[k]
        return r
    return call(**vars(a))


if __name__ == "__main__":
    try:
        print(json.dumps(main(), separators=(",", ":")))
    except (ValueError, OSError, KeyError, IndexError, TypeError) as e:
        sys.exit(str(e))
