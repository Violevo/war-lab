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
        raise ValueError(e.read().decode()[:400]) from e
    except urllib.error.URLError as e:
        raise ValueError("Start War Lab with Launch.cmd first") from e


def load(file):
    return json.loads(Path(file).read_text("utf-8-sig"))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="op", required=True)
    s = sub.add_parser("setup")
    s.add_argument("--layout")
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
                plans.extend(data["plans"])
            else:
                plans.append(data)
        if a.sweep:
            j, field, *values = a.sweep
            if (
                len(plans) != 1
                or field not in ("second", "tick", "x", "y", "count")
                or not values
            ):
                raise ValueError("Sweep one plan and field at a time")
            original = plans[0]
            plans = []
            for v in values:
                plan = [dict(r) for r in original]
                if field in ("tick", "second"):
                    plan[int(j)].pop("tick" if field == "second" else "second", None)
                plan[int(j)][field] = int(v)
                plans.append(plan)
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
    except Exception as e:
        sys.exit(str(e))
