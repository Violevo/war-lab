"""Cold-start a stopped profile and rehearse a fixture in a temporary database."""

import json
import runpy
import sys
import subprocess
import tempfile
import urllib.request
from itertools import groupby
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "work"), str(ROOT / "outputs")]
import agent
import launch
import records


def post(op, **payload):
    req = urllib.request.Request(
        launch.URL + "/" + op,
        json.dumps(payload).encode(),
        {"Content-Type": "application/json", "Origin": launch.URL[:-4]},
    )
    with urllib.request.urlopen(req, timeout=90) as response:
        return json.load(response)


def exercise():
    setup = agent.call("setup", items=True)
    orders = agent.load(ROOT / "outputs/recommended.json")
    bad = dict(orders[0], x=-1)
    run, invalid = agent.call("batch", setup=setup["setup"], plans=[orders, [bad]])
    if "error" not in invalid or "run" not in run:
        raise RuntimeError((run, invalid))
    cli = [sys.executable, ROOT / "outputs/agent.py"]
    info = json.loads(subprocess.check_output([*cli, "info"]))
    evidence = json.loads(subprocess.check_output([*cli, "export", run["run"]]))
    record = evidence["runs"][run["run"]]
    if record["build"] != info["build"] or run["setup"] not in evidence["setups"]:
        raise RuntimeError("Missing provenance")
    plan = agent.call("publish", run=run["run"], name="Temporary rehearsal")
    cfg = agent.call("get", kind="setup", id=setup["setup"])
    session = post("prepare", **cfg)
    saved = next(v for v in session["plans"] if v["id"] == plan["id"])
    wall = next(v for v in session["items"] if v["key"] == "Wall")
    tile = f"{wall['x']},{wall['y']}"
    levels = json.loads((ROOT / "work/sprites/levels.json").read_text())
    other = next(int(n) for n in levels["Wall"] if int(n) != wall["level"])
    for changes in ({tile: other}, {
        f"{v['x']},{v['y']}": other for v in session["items"] if v["key"] == "Wall"
    }):
        changed = post("prepare", **dict(cfg, levels={**cfg["levels"], **changes}))
        if changed["plans"]:
            raise RuntimeError("Stale plan after level change")
    session = post("prepare", **cfg)
    sid = session["id"]
    state = post("start", id=sid)
    accepted = 0
    for tick, group in groupby(saved["plan"], key=lambda a: a["tick"]):
        if state["t"] < tick:
            state = post("step", id=sid, target=tick)
        actions = [dict(a, count=1) for a in group for _ in range(a["count"])]
        state = post("step", id=sid, target=tick + 1, actions=actions)
        if len(state["ok"]) != len(actions) or False in state["ok"]:
            raise RuntimeError(f"Rejected at {tick}")
        accepted += len(actions)
    if not state["done"]:
        state = post("step", id=sid, target=11250)
    post("close", id=sid)
    if accepted != run["accepted"] or any(state[k] != run[k] for k in ("stars", "pct")):
        raise RuntimeError("Playback differs from batch")
    print("Batch and interactive replay matched", accepted, state["stars"], state["pct"])


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--server":
        records.DB = Path(sys.argv[2]) / "practice.sqlite"
        runpy.run_path(str(ROOT / "work/lab.py"), run_name="__main__")
    else:
        with tempfile.TemporaryDirectory() as folder, launch.running(__file__, "--server", folder):
            exercise()
