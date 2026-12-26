"""Native practice session and local HTTP adapter for the upstream viewer."""

import copy
import json
import mimetypes
import re
import secrets
import sys
import threading
import traceback
from urllib.parse import urlsplit

from setup import E, W, adb, boot, serial
from town_halls import (
    HALLS,
    HIDDEN,
    apply_levels,
    dragon_drill,
    keys,
    profile,
    starter_army,
)

sys.path.insert(0, str(W.parent / "outputs"))

import records
import serve
import toolkit
from attack_plan import merge_castle_spells
from backend import check, convert, read
from instance import URL, WEB, local_request
from live_battle import LiveOrders
from local_replay import build_replay
from native_service import settings
from prepare_game import DATA, DEFAULT_BUNDLE, matching_database, ready_bundle

D = W.parent / "outputs"
lock = threading.RLock()
default = read(D / "request.json")
reference = read(D / "defender.json")


def estimated(doc, seed):
    import random

    rng = random.Random(seed)
    sizes = {
        v["name"]: v["width"]
        for v in read(E / "village-viewer/preview-types.json").values()
    }
    hall = next(o for o in doc["boards"][0]["items"] if o["key"] == "Town Hall")
    counts, levels = profile(hall["level"])
    doc = copy.deepcopy(doc)
    items = doc["boards"][0]["items"]
    occupied = set()

    def space(x, y, n):
        return {(a, b) for a in range(x, x + n) for b in range(y, y + n)}

    for o in items:
        occupied.update(space(o["x"], o["y"], sizes[o["key"]]))
    for key in HIDDEN:
        n = sizes[key]
        total = counts.get(key, 0) - sum(o["key"] == key for o in items)
        if total <= 0:
            continue
        options = [
            (x, y)
            for x in range(3, 42 - n)
            for y in range(3, 42 - n)
            if space(x, y, n).isdisjoint(occupied)
        ]
        rng.shuffle(options)
        if key == "Tornado Trap":
            options.sort(
                key=lambda v: (
                    (v[0] - hall["x"] - 2) ** 2
                    + (v[1] - hall["y"] - 2) ** 2
                    + rng.random() * 64
                )
            )
        for x, y in options:
            tiles = space(x, y, n)
            if occupied.isdisjoint(tiles):
                items.append(dict(key=key, level=levels[key], x=x, y=y))
                occupied.update(tiles)
                total -= 1
                if total == 0:
                    break
    return doc


class World:
    """One prepared base and army, leasing a worker only during playback."""

    lease = None
    session = None

    def close(self):
        if self.lease:
            self.lease.__exit__(None, None, None)
            self.lease = None
            self.session = None

    def prepare(self, h, p):
        self.close()
        p = toolkit.configure(
            {k: v for k, v in p.items() if k not in ("id", "planId")},
            h.server.army_library,
        )
        author = p["attacker"]
        th = p.get("defenderTownHall", 15)
        _, caps = profile(th)
        self.notes = []
        req = dict(default, th=th)
        if p.get("layout"):
            # Legacy TH15 imports used the fixture estimates, including level-one traps.
            defaults = (
                reference
                if th == 15
                else dict(
                    th=th,
                    levels={
                        code: caps[name] for code, name in keys.items() if name in caps
                    },
                )
            )
            req["document"], self.notes = convert(Text(p["layout"]), defaults)
        else:
            req["document"] = copy.deepcopy(default["document"])
        apply_levels(req["document"]["boards"][0]["items"], th, caps, p["levels"])
        req["defenseSeed"] = p.get("seed", 101)
        if p.get("hidden"):
            req["document"] = estimated(req["document"], req["defenseSeed"])
        req["composition"] = merge_castle_spells(p["army"])
        if req["composition"].get("castle", {}).get("spells"):
            req["composition"]["castle"] = {
                "units": req["composition"]["castle"].get("units", [])
            }
        lib = h.server.army_library
        comp = lib.normalize(req["composition"])
        village, scene, defense = h.replay_scene(req)
        self.pool = h.server.replay
        self.lib = lib
        self.comp = comp
        self.orders = LiveOrders(comp, lib, castle=True)
        self.doc, _, _, self.placed = build_replay(
            village,
            scene,
            comp,
            defense=defense,
            library=lib,
            live_orders=self.orders,
            army_town_hall=author["townHall"],
        )
        settings(self.doc, author["townHall"], author["wardenMode"])
        self.id = secrets.token_hex(8)
        self.req = req
        self.author = author
        self.items = req["document"]["boards"][0]["items"]
        self.cards = self.orders.available()
        if not self.cards:
            raise ValueError(
                "Choose a Home Village army with playable troop or hero cards."
            )
        self.secret = {i for i, obj in enumerate(self.items) if obj["key"] in HIDDEN}
        self.results = []
        return dict(
            id=self.id,
            secret=list(self.secret),
            # Simulation coordinates already include the three-tile map border.
            blockers=[
                [obj["x"], obj["y"], obj["width"] or 1, obj["height"] or 1]
                for obj in scene["objects"]
                if obj["blocksDeployment"]
            ],
            items=self.items,
            cards=self.cards,
            composition=comp,
            seed=req["defenseSeed"],
            th=author["townHall"],
            defenderTownHall=th,
            maxLevels=caps,
        )

    def compile(self, plan):
        doc = copy.deepcopy(self.doc)
        inv = LiveOrders(self.comp, self.lib, castle=True)
        cmds = []
        for i, a in enumerate(plan):
            tick = a["tick"]
            for _ in range(a.get("count", 1)):
                try:
                    c, _ = inv.compile(a, tick)
                except ValueError as exc:
                    raise toolkit.OrderError("compile", [i], str(exc)) from exc
                cmds.append(c)
                inv.consume(a["kind"], a["source_id"])
        doc["cmd"] = cmds
        return doc

    def start(self):
        self.close()
        self.inv = LiveOrders(self.comp, self.lib, castle=True)
        lease = self.pool.session(self.doc)
        self.session = lease.__enter__()
        self.lease = lease
        self.tick = 0
        self.last = {}
        self.frozen = []
        self.log = []
        self.actor_ids = set()
        try:
            return self.step(0, [])
        except Exception:
            self.close()
            raise

    def step(self, target, actions):
        check(self.session is not None, "Battle closed")
        check(
            type(target) is int
            and self.tick <= target <= 11250
            and isinstance(actions, list)
            and len(actions) <= toolkit.MAX_PER_TICK,
            "Invalid step",
        )
        # Reserve cards in input order, including abilities unlocked on this
        # tick. Commit only after the worker accepts the commands.
        cmds = []
        if len(actions) > 1:
            trial = copy.copy(self.inv)
            trial.remaining = self.inv.remaining.copy()
            for a in actions:
                c, _ = trial.compile(a, self.tick)
                trial.consume(a["kind"], a["source_id"])
                cmds.append(c)
        elif actions:
            c, _ = self.inv.compile(actions[0], self.tick)
            cmds.append(c)
        target = max(target, self.tick + int(bool(actions)))
        r = self.session.live_step(
            target,
            cmds,
            actor_health=True,
            projectiles=True,
            spells=True,
            defenses=True,
            actor_visuals=True,
        )
        ok = r.get("commandApplied", [])
        check(len(ok) == len(actions), "Incomplete native command status")
        # The bridge tests an exact spawn coordinate. Fast heroes can move on that very tick.
        visuals = {v[0]: v for v in r["actorVisualFrame"][1]}
        for i, status in enumerate(ok):
            if status is False and actions[i]["kind"] == "hero":
                c = cmds[i]["c"]
                if any(
                    x[0] not in self.actor_ids
                    and x[1] == c["d"]
                    and visuals.get(x[0], [None, 1])[1] == 0
                    and abs(x[2] - c["x"]) <= 512
                    and abs(x[3] - c["y"]) <= 512
                    for x in r["actorFrame"][1]
                ):
                    ok[i] = True
                    status = True
            if status is not False:
                a = actions[i]
                self.inv.consume(a["kind"], a["source_id"])
                self.log.append(
                    dict(a, tick=self.tick, second=self.tick * 0.016, count=1)
                )
        self.actor_ids = {x[0] for x in r["actorFrame"][1]}
        hp = []
        for b in r["frame"]["buildings"]:
            k = b["id"]
            if k not in self.placed:
                continue
            j = self.placed[k][0]
            if self.last.get(j) != b["hp"]:
                hp.append([j, b["hp"], b["maxHp"]])
                self.last[j] = b["hp"]
        self.tick = r["finalTick"]

        def rows(k):
            return r[k][-1][1] if r.get(k) else []

        # A step can end between defense samples. Only an actual frame can
        # end a freeze. Use original layout indices, before browser depth sort.
        if r.get("defenseFrames"):
            self.frozen = [
                self.placed[identity][0]
                for identity, frozen, *_ in rows("defenseFrames")
                if frozen and identity in self.placed
            ]
        done = r["contextFinished"] or self.tick >= 11250
        out = dict(
            t=self.tick,
            stars=r["stars"],
            pct=r["destruction"],
            done=done,
            hp=hp,
            actors=r["actorFrame"][1],
            vis=r["actorVisualFrame"][1],
            shots=rows("projectileFrames"),
            beams=rows("beamFrames"),
            spells=rows("spellFrames"),
            frozen=self.frozen,
            ok=ok,
        )
        if done:
            self.close()
        return out


class Text:
    def __init__(self, s):
        self.s = s
        self.stem = "Custom layout"

    def read_text(self, *a):
        return self.s


world = World()


class PracticeViewer(serve.Viewer):
    def do_GET(self):
        if not local_request(self.headers):
            return self.send_error(403, "Use the local War Lab origin")
        path = urlsplit(self.path).path
        if path == "/starter-armies":
            return self.json(
                [
                    {
                        "townHall": th,
                        "name": f"TH{th} · Dragons",
                        "document": read(D / "army.json")
                        if th == 15
                        else starter_army(th, self.server.army_library),
                    }
                    for th in HALLS
                ]
            )
        if match := re.fullmatch(r"/example-orders/(9|1[0-9])", path):
            th = int(match[1])
            return self.json(
                read(D / "recommended.json") if th == 15 else dragon_drill(th)
            )
        files = {
            "/reference-levels": D / "reference-levels.json",
            "/lab": D / "war.html",
            "/lab.js": D / "lab.js",
            "/editor": D / "Editor.html",
            "/types": E / "village-viewer/preview-types.json",
            "/reference-army": D / "army.json",
            "/example-orders": D / "recommended.json",
            "/layout": D / "village.json",
        }
        if path in (
            "/ui/style.css",
            "/ui/review.js",
            "/ui/deployment-map.js",
            "/ui/deployment-map.css",
            "/ui/battlefield.js",
            "/ui/dialogs.js",
            "/ui/levels.js",
        ):
            files[path] = D / path[1:]
        if re.fullmatch("/art/[a-zA-Z0-9_]+[.](webp|png|json)", path):
            files[path] = W / "sprites" / path.split("/")[-1]
        if path == "/artlist":
            return self.json(
                [
                    int(f.stem)
                    for f in (W / "sprites").glob("*.webp")
                    if f.stem.isdigit()
                ]
            )
        if path not in files:
            return super().do_GET()
        f = files[path]
        if not f.exists():
            return self.send_error(404)
        self.reply(
            f.read_bytes(),
            {
                ".css": "text/css",
                ".js": "text/javascript",
                ".html": "text/html; charset=utf-8",
                ".json": "application/json",
            }.get(
                f.suffix, mimetypes.guess_type(f.name)[0] or "application/octet-stream"
            ),
        )

    def do_POST(self):
        if not local_request(self.headers):
            return self.send_error(403, "Use the local War Lab origin")
        global world
        if not self.path.startswith("/lab/"):
            return super().do_POST()
        try:
            check(
                self.headers.get_content_type() == "application/json", "JSON required"
            )
            size = int(self.headers.get("Content-Length", "0"))
            check(0 < size < 12000000, "Invalid length")
            p = json.loads(self.rfile.read(size))
            check(isinstance(p, dict), "Expected a JSON object")
            op = self.path[5:]
            if op == "agent":
                return self.json(toolkit.handle(self, p, World))
            with lock:
                if op == "prepare":
                    candidate = World()
                    out = candidate.prepare(self, p)
                    out["fingerprint"] = toolkit.practice(candidate)
                    out["plans"] = toolkit.library(out["fingerprint"])
                    out["game"] = toolkit.GAME["version"]
                    world.close()
                    world = candidate
                else:
                    check(
                        p.get("id") and p["id"] == getattr(world, "id", None),
                        "Another tab has loaded a base. Reload to reconnect.",
                    )
                    if op == "start":
                        out = world.start()
                    elif op == "step":
                        out = world.step(p["target"], p.get("actions", []))
                    elif op == "close":
                        world.close()
                        out = {}
                    else:
                        raise ValueError("Unknown command")
            self.json(out)
        except Exception as e:
            traceback.print_exc()
            self.json({"error": str(e)}, 400)


if __name__ == "__main__":
    check(
        ready_bundle(DEFAULT_BUNDLE) and matching_database(DATA), "Run Verify.cmd first"
    )
    records.backup(daily=True)
    toolkit.save("setup", toolkit.configure({}))
    boot()
    serve.Viewer = PracticeViewer
    sys.argv = [
        "serve",
        "--port",
        str(WEB),
        "--offline-layouts",
        "--android-serial",
        serial,
        "--replay-adb",
        str(adb),
        "--resident-workers",
        "2",
        "--resident-bundle",
        str(DEFAULT_BUNDLE),
    ]
    if "--browser" in sys.orig_argv:
        import webbrowser

        threading.Timer(4, lambda: webbrowser.open(URL)).start()
    serve.main()
