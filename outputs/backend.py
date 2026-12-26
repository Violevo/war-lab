"""War Lab numerical validation. Only accepts results from Clash Battle Engine."""

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
from instance import WEB

D = Path(__file__).resolve().parent
W = D.parent / "work"
E = W / "engine/tools"


def read(p):
    return json.loads(Path(p).read_text("utf-8-sig"))


def write(p, v):
    Path(p).write_text(json.dumps(v, indent=2, ensure_ascii=False), encoding="utf-8")


def check(b, reason):
    if not b:
        raise ValueError(reason)


keys = dict(
    TH="Town Hall",
    Inf="Inferno Tower",
    X="X-Bow",
    Mono="Monolith",
    EA="Eagle Artillery",
    CC="Clan Castle",
    Sc="Scattershot",
    Wiz="Wizard Tower",
    AT="Archer Tower",
    AD="Air Defense",
    BT="Bomb Tower",
    Can="Cannon",
    Sp="Spell Tower",
    Air="Air Sweeper",
    H="Builders Hut",
    Mo="Mortar",
    F="EmptyHeroFlag",
    GS="Gold Storage",
    ES="Elixir Storage",
    DE="Dark Elixir Storage",
    GM="Gold Mine",
    EC="Elixir Collector",
    Dr="Dark Elixir Drill",
    Camp="Army Camp",
    Lab="Laboratory",
    Pet="BOBs Hut",
    BS="Blacksmith",
    Bar="Barracks",
    DB="Dark Barracks",
    Hall="Hero Hall",
    Shop="Siege Workshop",
    SF="Spell Factory",
    DS="Dark Spell Factory",
    BH="Pet House",
    SB="Squad Barracks",
    Tesla="Hidden Tesla",
    Bomb="Bomb",
    Giant="Giant Bomb",
    Spring="Spring Trap",
    Mine="Seeking Air Mine",
    Ball="Air Bomb",
    Skel="Skeleton Trap",
    Tor="Tornado Trap",
    Wall="Wall",
)


def convert(path, profile):
    raw = path.read_text("utf-8-sig")
    match = re.search(r'<script type="application/json" id="seed">([^<]+)', raw, re.I)
    data = json.loads(match[1])["current"] if match else json.loads(raw)
    check(isinstance(data, list) and len(data) in (2, 3), "Expected editor layout")
    w, b = data[:2]
    check(
        isinstance(w, list) and isinstance(b, list), "Expected wall and building lists"
    )
    check(
        len(data) == 2 or (type(data[2]) is int and data[2] in (0, 1)),
        "Invalid layout edge",
    )
    check(
        all(
            isinstance(p, list) and len(p) == 2 and all(type(v) is int for v in p)
            for p in w
        ),
        "Walls require integer x and y",
    )
    check(
        all(
            isinstance(p, list)
            and len(p) == 4
            and isinstance(p[0], str)
            and all(type(v) is int for v in p[1:])
            and 1 <= p[1] <= 5
            for p in b
        ),
        "Buildings require a code, size (1–5) and integer x and y",
    )
    shift = int(
        len(data) == 2 and all(x > 0 for x, y in w) and all(x > 0 for _, _, x, y in b)
    )
    sizes = {
        v["name"]: (v["width"], v["height"])
        for v in read(E / "village-viewer/preview-types.json").values()
    }
    items = []
    cells = set()
    notes = []
    for k, n, x, y in b + [["Wall", 1, *p] for p in w]:
        check(k in keys, "Unmapped object " + str(k))
        key = keys[k]
        x -= shift
        dx, dy = sizes[key]
        if (dx, dy) != (n, n):
            notes.append(f"{key} at {x},{y}: {n}x{n} becomes {dx}x{dy} at same origin")
        check(0 <= x <= 44 - dx and 0 <= y <= 44 - dy, "Out of bounds " + key)
        area = {(x + i, y + j) for i in range(dx) for j in range(dy)}
        check(not cells.intersection(area), f"Overlap at {x},{y} for {key}")
        cells.update(area)
        level = profile.get("overrides", {}).get(
            f"{x},{y}", profile["levels"].get(k, 1)
        )
        check(type(level) is int and level >= 1, "Invalid level for " + key)
        items.append(dict(key=key, level=level, x=x, y=y))
    check(
        [i["level"] for i in items if i["key"] == "Town Hall"] == [profile["th"]],
        "Expected one matching Town Hall",
    )
    return dict(
        format="clash-playground-village",
        version=1,
        kind="home",
        name=path.stem,
        boards=[dict(id="home", items=items)],
    ), notes


def api(route, body=None):
    req = urllib.request.Request(
        f"http://127.0.0.1:{WEB}/api/" + route,
        None if body is None else json.dumps(body).encode(),
        {"Content-Type": "application/json", "Accept-Language": "en"},
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            return json.load(response)
    except urllib.error.HTTPError as e:
        raise RuntimeError(route + ": " + e.read().decode()[:900])


def exercise(req, folder):
    catalogue = api("army-catalogue")
    write(folder / "catalogue.json", catalogue)
    normalized = api("army", dict(composition=req["composition"]))["composition"]
    write(folder / "normalized.json", normalized)
    validated = api("inference", req)
    check("recording" in validated, "No recording")
    write(folder / "recording.json", validated["recording"])
    result = validated["result"]
    check(all(k in result for k in ("stars", "destruction")), "Missing native result")
    replay = api(
        "replay",
        dict(
            recording=validated["recording"],
            visualization=dict(layers=["destruction"], capture="final"),
        ),
    )
    check(replay.get("matchesRecording") is True, "Replay failed verification")
    live = api(
        "live",
        {k: v for k, v in req.items() if k not in ["orders", "recording", "snapshots"]},
    )
    step = "live/" + live["id"] + "/step"
    try:
        first = next(o for o in req["orders"] if o["kind"] in ("hero", "troop"))
        observed = api(
            step, {"action": {k: first[k] for k in ("kind", "source_id", "x", "y")}}
        )
        write(folder / "first-step.json", observed)
        check(
            any(
                e.get("status") == "applied"
                and e.get("source_id") == first["source_id"]
                for e in observed["events"]
            ),
            "Live deployment did not register",
        )
    finally:
        api(step, dict(control="close"))
    return dict(
        result=result,
        defense=validated.get("defense"),
        replayVerified=True,
        firstLiveEvents=observed["events"],
    )


def verify_pool(folder, adb, serial, bundle):
    from clash_sim import ReplayPool

    doc = read(folder / "recording.json")["document"]
    profile = read(folder / "attacker.json")
    avatar = doc["attacker"]
    check(
        avatar["town_hall_lvl"] == profile["townHall"] - 1,
        "Attacker Town Hall mismatch",
    )
    if 28000002 in avatar.get("home_village_hero_line_up", []):
        check(
            dict(id=28000002, cnt=int(profile["wardenMode"] == "air"))
            in avatar["hero_modes"],
            "Warden setting mismatch",
        )
    expected = read(folder / "recording.json")["result"]
    first = doc["cmd"][0]
    tick = first["c"]["base"]["t"]
    with ReplayPool(2, adb=adb, bundle=bundle, android_serial=serial) as pool:
        observed = pool.run(doc)
        check(
            all(observed[k] == v for k, v in expected.items()),
            "Direct ReplayPool replay mismatch",
        )
        with pool.session({**doc, "cmd": []}) as live:
            if tick:
                live.live_step(tick, buildings=False, actors=False)
            step = live.live_step(tick + 1, [first], actor_health=True)
            check(
                step.get("commandApplied") == [True],
                "Direct live_step did not confirm first command",
            )
            live.reset()
    return dict(replayMatched=True, firstCommandAccepted=True, firstCommandTick=tick)


def main():
    parser = argparse.ArgumentParser()
    for name, default in [
        ("layout", "Editor.html"),
        ("army", "army.json"),
        ("orders", "orders.json"),
        ("profile", "defender.json"),
        ("attacker", "attacker.json"),
    ]:
        parser.add_argument("--" + name, type=Path, default=D / default)
    parser.add_argument("--apk", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    attacker = read(args.attacker)
    profile = read(args.profile)
    village, notes = convert(args.layout, profile)
    army = read(args.army)
    orders = read(args.orders)
    check(army.get("format_version") == 2, "Expected an engine v2 composition")
    from attack_plan import merge_castle_spells

    # The pinned server compiles spell orders against the camp inventory only.
    composition = merge_castle_spells(army)
    if composition is not army:
        composition["castle"] = {"units": army["castle"].get("units", [])}
        notes.append(
            "Castle spells merged into camp cards per engine helper. Same-ID spells use the camp level."
        )
    req = dict(
        th=profile["th"],
        document=village,
        mode="maximum",
        defenseSeed=profile["defenseSeed"],
        composition=composition,
        orders=orders,
        recording=True,
        snapshots="none",
    )
    if "defense" in profile:
        req["defense"] = profile["defense"]

    print(
        len(village["boards"][0]["items"]),
        "placements,",
        len(orders),
        "scheduled order groups.",
    )
    print(*notes, sep="\n")
    if args.check:
        return
    apk = args.apk.resolve() if args.apk else W / "Clash.apk"
    from prepare_game import DATA, DEFAULT_BUNDLE, matching_database, ready_bundle
    from setup import adb, boot, ndk, serial

    cmd = [
        sys.executable,
        E / "clash-replay/verify_reference.py",
        "--android-serial",
        serial,
        "--adb",
        adb,
        "--check-variants",
    ]
    game = read(D.parent / "game.json")
    if apk.is_file():
        with apk.open("rb") as f:
            sha = hashlib.file_digest(f, "sha256").hexdigest()
        check(
            sha == game["sha256"],
            f"Unsupported input. Expected universal {game['version']} build {game['build']}.",
        )
        cmd += ["--apk", apk, "--ndk", ndk]
    elif not (ready_bundle(DEFAULT_BUNDLE) and matching_database(DATA)):
        raise SystemExit(
            f"BLOCKED: missing authorized {game['version']} game package or prepared runtime. No battle was run."
        )
    boot()
    import socket

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", WEB))
    folder = D / "runs" / time.strftime("%Y%m%d-%H%M%S")
    folder.mkdir(parents=True)
    write(folder / "village.json", village)
    write(folder / "request.json", req)
    write(folder / "attacker.json", attacker)
    report = subprocess.check_output(cmd, text=True, encoding="utf-8")
    (folder / "reference.txt").write_text(report, encoding="utf-8")
    with (folder / "server.log").open("w") as log:
        with subprocess.Popen(
            [
                sys.executable,
                W / "native_service.py",
                "--port",
                str(WEB),
                "--offline-layouts",
                "--android-serial",
                serial,
                "--resident-workers",
                "2",
                "--replay-adb",
                adb,
                "--resident-bundle",
                DEFAULT_BUNDLE,
            ],
            env={**os.environ, "WAR_LAB_ATTACKER": json.dumps(attacker)},
            stdout=log,
            stderr=subprocess.STDOUT,
        ) as server:
            try:
                for i in range(120):
                    check(
                        server.poll() is None,
                        "Server stopped. See " + str(folder / "server.log"),
                    )
                    try:
                        api("trial-engine")
                        break
                    except OSError:
                        time.sleep(0.5)
                else:
                    raise TimeoutError("Local engine was not ready")
                result = exercise(req, folder)

            finally:
                server.terminate()
    result["directPool"] = verify_pool(folder, adb, serial, DEFAULT_BUNDLE)
    write(folder / "verified.json", result)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
