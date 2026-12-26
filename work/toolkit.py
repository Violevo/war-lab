"""Local, explicit agent requests. No plan generation or ranking."""

import json
import math
import re
from collections import defaultdict
from threading import Lock

from records import ROOT, dump, fetch, identity, listing, require, save
from town_halls import HALLS, check_hall, starter_army, starter_layout

batch_lock = Lock()
GAME = json.loads((ROOT.parent / "game.json").read_text())
MAX_BATTLES = 256
MAX_CHECKPOINTS = 32
MAX_PER_TICK = 100


class OrderError(ValueError):
    def __init__(self, stage, indices, message):
        self.stage = stage
        self.indices = indices
        super().__init__(message)


def normalize_order(a):
    require(
        isinstance(a, dict)
        and set(a) <= set("kind source_id second tick x y count".split()),
        "Invalid order fields",
    )
    s = a.get("second", 0)
    require(type(s) in (int, float) and 0 <= s < 180, "Invalid second")
    t = a.get("tick", math.ceil(s * 1000 / 16 - 1e-9))
    require(
        type(t) is int
        and 0 <= t < 11250
        and ("second" not in a or math.ceil(s * 1000 / 16 - 1e-9) == t),
        "Invalid or conflicting time",
    )
    require("tick" in a or "second" in a, "Missing order time")
    n = a.get("count", 1)
    require(type(n) is int and 1 <= n <= 100, "Invalid count")
    require("kind" in a and "source_id" in a, "Missing kind or source_id")
    if a["kind"] in ("hero_ability", "siege_release"):
        a = {"x": 0, "y": 0, **a}
    return dict(a, count=n, tick=t, second=t * 16 / 1000)


def indexed_orders(plan):
    require(isinstance(plan, list) and 0 < len(plan) <= 1000, "Provide 1–1000 orders")
    out = []
    for i, action in enumerate(plan):
        try:
            out.append((i, normalize_order(action)))
        except ValueError as exc:
            raise OrderError("input", [i], str(exc)) from exc
    out.sort(key=lambda pair: pair[1]["tick"])
    require(sum(a["count"] for _, a in out) <= 1000, "Too many commands")
    counts = defaultdict(int)
    for index, order in out:
        counts[order["tick"]] += order["count"]
        if counts[order["tick"]] > MAX_PER_TICK:
            raise OrderError(
                "input", [index], f"Use at most {MAX_PER_TICK} commands per tick"
            )
    return out


def normalize(plan):
    return [order for _, order in indexed_orders(plan)]


def validate_settings(cfg):
    attacker = cfg.get("attacker")
    require(
        isinstance(attacker, dict)
        and attacker.get("wardenMode") in ("air", "ground")
        and type(attacker.get("townHall")) is int
        and 4 <= attacker["townHall"] <= 19,
        "Choose an attacker Town Hall from 4 to 19 and an air or ground Warden",
    )
    seed = cfg.get("seed", 101)
    require(
        type(seed) is int
        and 0 <= seed <= 99999
        and type(cfg.get("hidden", False)) is bool,
        "Use an integer seed from 0 to 99999 and a boolean hidden flag",
    )
    require(isinstance(cfg.get("levels", {}), dict), "Levels must be a coordinate map")
    confirmed = cfg.get("confirmed", [])
    require(
        isinstance(confirmed, list) and all(isinstance(k, str) for k in confirmed),
        "Confirmed coordinates must be a list of strings",
    )


def configure(p, library=None):
    require(
        isinstance(p, dict)
        and set(p)
        <= set(
            "layout army attacker seed hidden title armyName levels confirmed defenderTownHall".split()
        ),
        "Unexpected setup field",
    )
    cfg = dict(seed=101, hidden=False)
    cfg.update(p)
    if cfg.get("layout") is not None:
        a = cfg["layout"]
        if isinstance(a, str):
            m = re.search(r'<script type="application/json" id="seed">([^<]+)', a, re.I)
            a = json.loads(m[1])["current"] if m else json.loads(a)
        require(isinstance(a, list) and len(a) in (2, 3, 4), "Expected editor layout")
        if len(a) == 4:
            th = check_hall(a[3])
            require(
                cfg.setdefault("defenderTownHall", th) == th,
                "Layout and defender Town Halls differ",
            )
        cfg["layout"] = dump(a)
    th = check_hall(cfg.get("defenderTownHall", 15))
    cfg.setdefault("title", f"TH{th} · Citadel")
    cfg.setdefault("attacker", {"townHall": th, "wardenMode": "air"})
    validate_settings(cfg)
    if not cfg.get("layout") and th != 15:
        template = json.loads((ROOT / "village.json").read_text())["boards"][0]["items"]
        cfg["layout"] = dump(starter_layout(th, template))
    if "levels" not in cfg:
        cfg["levels"] = (
            {}
            if cfg.get("layout")
            else json.loads((ROOT / "reference-levels.json").read_text())
        )
    if not cfg.get("army"):
        attack_th = cfg["attacker"]["townHall"]
        if "defenderTownHall" in cfg and attack_th in HALLS and attack_th != 15:
            cfg["army"] = starter_army(attack_th, library)
            cfg.setdefault("armyName", f"TH{attack_th} · Dragons")
        else:
            cfg["army"] = json.loads((ROOT / "army.json").read_text())
    return cfg


def practice(w):
    return identity(
        [
            w.items,
            w.comp,
            w.author,
            w.req["defenseSeed"],
            w.req.get("defense"),
            json.loads((ROOT / "defender.json").read_text()),
            GAME["version"],
        ]
    )


def library(key):
    return [dict(id=k, **v) for k, v in listing("plan", key)]


def simulate(w, orders, points):
    w.compile(orders)
    groups = defaultdict(list)
    for i, a in enumerate(orders):
        groups[a["tick"]].extend([(i, a)] * a["count"])
    snapshots = {}
    rejected = []
    unconfirmed = 0
    health = {}
    try:
        state = w.start()

        def collect():
            for j, hp, mx in state["hp"]:
                health[j] = [hp, mx]

        collect()
        times = sorted(set(groups) | set(points) | {11250})
        for t in times:
            if state["done"] or state["pct"] == 100:
                break
            if state["t"] < t:
                state = w.step(t, [])
            collect()
            if t in points and state["t"] == t:
                snapshots[str(t)] = {
                    "pct": state["pct"],
                    "stars": state["stars"],
                    "actors": state["actors"],
                    "buildings": [[j, *v] for j, v in health.items() if v[0] < v[1]],
                }
            if t in groups and not state["done"] and state["pct"] < 100:
                rows = groups[t]
                state = w.step(t + 1, [a for _, a in rows])
                collect()
                require(
                    len(state["ok"]) == len(rows), "Incomplete native command status"
                )
                # The pinned worker can queue a whole wave without per-unit receipts.
                unconfirmed += state["ok"].count(None)
                rejected.extend(
                    j for (j, _), ok in zip(rows, state["ok"]) if ok is False
                )
                if rejected:
                    break
        # A battle may finish before the last scheduled input. Do not attach
        # the score of a shorter plan to the submitted one.
        if not rejected and len(w.log) < sum(a["count"] for a in orders):
            remaining = len(w.log)
            skipped = []
            for index, order in enumerate(orders):
                remaining -= order["count"]
                if remaining < 0:
                    skipped.append(index)
            raise OrderError("native", skipped, "Battle ended before all orders ran")
        return dict(
            stars=state["stars"],
            pct=state["pct"],
            tick=state["t"],
            rejected=rejected,
            accepted=len(w.log),
            unconfirmed=unconfirmed,
            frames=snapshots,
        )
    finally:
        w.close()


def summary(k, v):
    return dict(
        run=k,
        **{
            f: v[f]
            for f in ("stars", "pct", "tick", "accepted", "unconfirmed", "rejected")
        },
        progress={t: f["pct"] for t, f in v["frames"].items()},
    )


def handle(h, p, World):
    op = p["op"]
    if op == "info":
        from instance import URL

        return dict(
            api=1,
            defenderTownHalls=list(HALLS),
            game=GAME["version"],
            build=GAME["build"],
            enginePin=GAME["engine"],
            maxBattles=MAX_BATTLES,
            maxCheckpoints=MAX_CHECKPOINTS,
            maxCommandsPerTick=MAX_PER_TICK,
            catalogue=URL.removesuffix("/lab") + "/api/army-catalogue",
            artworkLevels=URL.removesuffix("/lab") + "/art/levels.json",
        )
    if op == "list":
        return [
            dict(id=k, name=v["name"], setup=v["setup"], stars=v["stars"], pct=v["pct"])
            for k, v in listing("plan")
        ]
    if op == "get":
        v = fetch(p["kind"], p["id"])
        if p["kind"] == "setup":
            v.setdefault("levels", {})
        return v
    if op == "publish":
        r = fetch("run", p["run"])
        require(
            not r["rejected"] and r["accepted"] == sum(a["count"] for a in r["plan"]),
            "Only complete plans without rejected orders can be published",
        )
        require(
            isinstance(p["name"], str) and 0 < len(p["name"].strip()) <= 80,
            "Give the plan a short name",
        )
        v = {k: r[k] for k in ("setup", "plan", "stars", "pct", "key")}
        return dict(
            id=save(
                "plan",
                dict(
                    v, name=p["name"], run=p["run"], note=str(p.get("note", ""))[:800]
                ),
            )
        )
    if op == "setup":
        cfg = configure(p.get("config", {}), h.server.army_library)
        w = World()
        w.prepare(h, cfg)
        return dict(
            setup=save("setup", cfg),
            objects=len(w.items),
            defenderTownHall=cfg.get("defenderTownHall", 15),
            cards=w.cards,
            notes=w.notes,
            **({"items": w.items} if p.get("items") else {}),
        )
    require(op == "batch", "Unknown agent operation")
    plans = p["plans"]
    require(
        isinstance(plans, list) and 1 <= len(plans) <= MAX_BATTLES, "Use 1–256 plans"
    )
    base = fetch("setup", p["setup"])
    base.setdefault("levels", {})
    seeds = p.get("seeds", [base["seed"]])
    require(
        isinstance(seeds, list)
        and 1 <= len(seeds)
        and all(type(s) is int and 0 <= s <= 99999 for s in seeds)
        and len(seeds) * len(plans) <= MAX_BATTLES,
        "Use 1–256 battles and integer seeds from 0 to 99999",
    )
    points = p.get("ticks", [3750, 5625, 7500, 9375])
    require(
        isinstance(points, list)
        and len(points) <= MAX_CHECKPOINTS
        and all(type(t) is int and 0 <= t <= 11250 for t in points),
        "Invalid checkpoint ticks",
    )
    result = []
    with batch_lock:
        for seed in seeds:
            cfg = configure(
                dict(base, seed=seed, hidden=p.get("hidden", base["hidden"]))
            )
            sid = save("setup", cfg)
            w = World()
            w.prepare(h, cfg)
            key = practice(w)
            for i, plan in enumerate(plans):
                row = dict(index=i, seed=seed, setup=sid)
                try:
                    indexed = indexed_orders(plan)
                    orders = [order for _, order in indexed]
                    data = dict(
                        setup=sid,
                        key=key,
                        plan=orders,
                        game=GAME["version"],
                        build=GAME["build"],
                        enginePin=GAME["engine"],
                        **simulate(w, orders, points),
                    )
                    if data["rejected"]:
                        raise OrderError("native", data["rejected"], "Native rejection")
                    row.update(summary(save("run", data), data))
                except OrderError as exc:
                    indices = exc.indices
                    if exc.stage != "input":
                        row["sortedOrders"] = indices
                        indices = [indexed[j][0] for j in indices]
                    row.update(error=str(exc), stage=exc.stage, inputOrders=indices)
                except Exception as e:
                    row["error"] = str(e) or type(e).__name__
                result.append(row)
    return result
