"""Cold-start a stopped profile and rehearse a fixture in a temporary database."""

import json
import runpy
import subprocess
import sys
import tempfile
import urllib.request
from itertools import groupby
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "outputs"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
import agent
import launch
import records

ROOT = Path(__file__).resolve().parents[1]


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
    layout = (ROOT / "outputs/editor.template.html").read_text(encoding="utf8")
    imported = agent.call("setup", config={"layout": layout})
    stored = agent.call("get", kind="setup", id=imported["setup"])
    if agent.call("setup", config=stored)["setup"] != imported["setup"]:
        raise RuntimeError("Editor geometry failed round trip")
    orders = agent.load(ROOT / "outputs/recommended.json")
    bad = dict(orders[0], x=-1)
    run, invalid = agent.call(
        "batch", setup=setup["setup"], plans=[orders, [dict(orders[0], second=1), bad]]
    )
    if (
        invalid.get("inputOrders") != [1]
        or invalid.get("sortedOrders") != [0]
        or "run" not in run
    ):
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
    if session["fingerprint"] != record["key"] or session["game"] != info["game"]:
        raise RuntimeError("Practice and run have different provenance")
    saved = next(v for v in session["plans"] if v["id"] == plan["id"])
    wall = next(v for v in session["items"] if v["key"] == "Wall")
    tile = f"{wall['x']},{wall['y']}"
    levels = json.loads((ROOT / "work/sprites/levels.json").read_text())
    other = next(int(n) for n in levels["Wall"] if int(n) != wall["level"])
    for changes in (
        {tile: other},
        {f"{v['x']},{v['y']}": other for v in session["items"] if v["key"] == "Wall"},
    ):
        changed = post("prepare", **dict(cfg, levels={**cfg["levels"], **changes}))
        if changed["plans"]:
            raise RuntimeError("Stale plan after level change")
    session = post("prepare", **cfg, id=changed["id"], planId=plan["id"])
    sid = session["id"]
    post("start", id=sid)
    single = post("step", id=sid, target=1, actions=[orders[0]])
    if len(single["ok"]) != 1 or single["ok"][0] is False:
        raise RuntimeError("Single practice input rejected")
    post("close", id=sid)
    replay(sid, saved, run)


def exercise_halls():
    art = agent.load(ROOT / "work/sprites/levels.json")
    seen = set()
    for th in range(9, 20):
        setup = json.loads(
            subprocess.check_output(
                [
                    sys.executable,
                    ROOT / "outputs/agent.py",
                    "setup",
                    "--defender-th",
                    str(th),
                ]
            )
        )
        cfg = agent.call("get", kind="setup", id=setup["setup"])
        if agent.call("setup", config=cfg)["setup"] != setup["setup"]:
            raise RuntimeError(f"TH{th} setup changed on round trip")
        session = post("prepare", **cfg)
        (hall,) = [i for i in session["items"] if i["key"] == "Town Hall"]
        if (hall["level"], session["defenderTownHall"], session["th"]) != (th, th, th):
            raise RuntimeError(f"TH{th} profile mismatch")
        if session["fingerprint"] in seen:
            raise RuntimeError(f"TH{th} reused another setup")
        seen.add(session["fingerprint"])
        estimated = post("prepare", **dict(cfg, hidden=True))
        hidden = [estimated["items"][i] for i in estimated["secret"]]
        if any(i["key"] == "Giga Bomb" for i in hidden) != (th >= 17) or any(
            i["key"] == "Tornado Trap" for i in hidden
        ) != (th >= 11):
            raise RuntimeError(f"TH{th} traps do not match unlocks")
        for item in estimated["items"]:
            if str(item["level"]) not in art[item["key"]]:
                raise RuntimeError(f"TH{th} missing artwork for {item}")
        with urllib.request.urlopen(
            f"{launch.URL[:-4]}/example-orders/{th}"
        ) as response:
            orders = json.load(response)
        visible_id = None
        for with_hidden in (False, True):
            (run,) = agent.call(
                "batch", setup=setup["setup"], plans=[orders], hidden=with_hidden
            )
            if not run.get("run"):
                raise RuntimeError((th, with_hidden, run))
            plan = agent.call("publish", run=run["run"], name=f"TH{th} rehearsal")
            session = post("prepare", **dict(cfg, hidden=with_hidden))
            saved = next(v for v in session["plans"] if v["id"] == plan["id"])
            if any(row["key"] != session["fingerprint"] for row in session["plans"]):
                raise RuntimeError(f"TH{th} stale plan match")
            if with_hidden and any(row["id"] == visible_id for row in session["plans"]):
                raise RuntimeError(f"TH{th} hidden setup retained a visible plan")
            if not with_hidden:
                visible_id = plan["id"]
            print(
                f"TH{th} · {len(session['secret'])} hidden estimates · ",
                end="",
                flush=True,
            )
            replay(session["id"], saved, run)


def replay(sid, saved, run):
    state = post("start", id=sid)
    accepted = unconfirmed = 0
    for tick, group in groupby(saved["plan"], key=lambda a: a["tick"]):
        if state["t"] < tick:
            state = post("step", id=sid, target=tick)
        actions = [dict(a, count=1) for a in group for _ in range(a["count"])]
        state = post("step", id=sid, target=tick + 1, actions=actions)
        if len(state["ok"]) != len(actions) or False in state["ok"]:
            raise RuntimeError(f"Rejected at {tick}")
        accepted += len(actions)
        unconfirmed += state["ok"].count(None)
    if not state["done"]:
        state = post("step", id=sid, target=11250)
    post("close", id=sid)
    if (
        accepted != run["accepted"]
        or unconfirmed != run["unconfirmed"]
        or any(state[k] != run[k] for k in ("stars", "pct"))
    ):
        raise RuntimeError("Playback differs from batch")
    print(
        f"Batch and interactive replay matched {accepted} inputs ({unconfirmed} without individual receipts), {state['stars']} stars, {state['pct']}%"
    )


def check_controls(page):
    """Check the sample army at common phone, tablet and desktop sizes."""
    page.evaluate("document.fonts.ready")
    for width, height in [(390, 844), (844, 390), (768, 1024), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        overflow = page.locator(
            "body, header, main, #deck, aside, #action"
        ).evaluate_all(
            """els => els.filter(e => e.scrollWidth > e.clientWidth + 1)
                          .map(e => e.id || e.tagName)"""
        )
        field = page.locator("#field").bounding_box()
        if overflow or not field or min(field["width"], field["height"]) < 250:
            raise RuntimeError((width, height, overflow, field))

    field_width = page.locator("#field").bounding_box()["width"]
    page.get_by_role("button", name="Hide attack plan").click()
    page.locator("#planner").wait_for(state="hidden")
    if page.locator("#field").bounding_box()["width"] <= field_width:
        raise RuntimeError("Hiding the plan did not expand the battlefield")
    page.locator("#reopen").click()
    page.locator("#planner").wait_for()
    scenery = page.locator("#scenery")
    if scenery.is_visible():
        for state in ("false", "true"):
            scenery.click()
            page.locator(f'#scenery[aria-pressed="{state}"]').wait_for()
    grid = page.get_by_role("button", name="Grid", exact=True)
    grid.click()
    page.get_by_role("button", name="View base").click()
    page.locator('#scout #range[aria-pressed="false"]').wait_for()
    page.get_by_role("button", name="Exit view").click()
    page.locator('section #range[aria-pressed="true"]').wait_for()
    grid.click()
    page.get_by_role("button", name="Army", exact=True).click()
    page.locator("#details .squad img").first.wait_for()
    page.locator(".heroCard .equipment").first.focus()
    if page.locator(".equipment:focus .itemName").bounding_box()["width"] <= 1:
        raise RuntimeError("Equipment name unavailable on focus")
    page.get_by_text("Clan Castle spells", exact=True).click()
    count = page.locator(".reinforcement").count()
    page.locator("#extra").click()
    if page.locator(".reinforcement").count() != count + 1:
        raise RuntimeError("Reinforcements did not reflect the added spell")
    page.get_by_role("button", name="Close", exact=True).click()
    page.get_by_role("button", name="Levels", exact=True).click()
    page.get_by_role("button", name="All of type").click()
    if page.locator('#lvList [aria-pressed="true"]').count() < 2:
        raise RuntimeError("Bulk wall selection missing")
    page.get_by_role("button", name="Cancel", exact=True).click()


def check_card_motion(page):
    """Sample synchronously so a slow test host cannot miss a short pulse."""
    for preference in ("no-preference", "reduce"):
        page.emulate_media(reduced_motion=preference)
        # Let Chrome deliver the media change before sampling a new click.
        page.evaluate("() => new Promise(resolve => requestAnimationFrame(resolve))")
        stable, animated = page.locator("#deck button.hero").first.evaluate(
            """card => {
                card.click();
                const animations = card.getAnimations({subtree: true});
                return [card.isConnected && card.ariaPressed === "true",
                        animations.some(a => a.id === "interaction")];
            }"""
        )
        if not stable or animated != (preference == "no-preference"):
            raise RuntimeError(
                ("Unexpected selection feedback", preference, stable, animated)
            )
        page.locator("#deck button.troop").first.click()
    page.emulate_media(reduced_motion="no-preference")


def check_example(page):
    page.get_by_role("button", name="Plans", exact=True).first.click()
    page.get_by_role("button", name="Run and open example").click()
    page.locator("#result").get_by_text("Dragons · Left entry").wait_for()
    page.get_by_role("button", name="Plans", exact=True).first.click()
    page.get_by_role("button", name="Deployment map").click()
    page.get_by_text("41 inputs", exact=True).wait_for()
    for width, height in [(390, 844), (844, 390), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        if page.locator("#deploymentMap").evaluate(
            "el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1"
        ):
            raise RuntimeError(("Map overflow", width, height))
    page.keyboard.press("ArrowDown")
    page.locator("#mapTarget").wait_for(state="hidden")
    page.keyboard.press("ArrowDown")
    page.locator("#mapTarget").wait_for()
    page.locator("#mapSelection").filter(has_text="Dragon Duke").wait_for()
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")


def check_hall_controls(page):
    for th in range(9, 20):
        page.get_by_role("button", name="Bases", exact=True).click()
        page.locator(f'[data-th="{th}"]').click()
        if th == 9:
            page.set_viewport_size({"width": 390, "height": 844})
            if page.locator("#modal").evaluate(
                "e => e.scrollWidth > e.clientWidth + 1"
            ):
                raise RuntimeError("Base picker overflow")
            page.set_viewport_size({"width": 1440, "height": 900})
        page.locator("#starter").click()
        page.wait_for_function(
            f"!busy && session.defenderTownHall === {th} && !modal.open"
        )
        page.get_by_role("button", name="Levels", exact=True).click()
        if page.locator("#lvNumber option").first.get_attribute("value") != str(th + 1):
            raise RuntimeError(f"TH{th} wall cap")
        page.locator("#cancelLv").click()
        fingerprint = page.evaluate("session.fingerprint")
        page.get_by_role("button", name="Base editor").click()
        page.locator("#use:enabled").wait_for()
        frame = page.frame_locator("#ed")
        hall = frame.locator("#townHall")
        if hall.input_value() != str(th):
            raise RuntimeError(f"TH{th} editor lost Town Hall")
        if frame.locator('option[value="Crack"]').is_disabled() != (th < 19):
            raise RuntimeError("Firecracker unlock mismatch")
        if th in (9, 19):
            hall.select_option("15")
            frame.locator("#undo").click()
            if hall.input_value() != str(th):
                raise RuntimeError("Editor undo lost Town Hall")
            with page.expect_download() as download:
                frame.locator("#data").click()
            if json.loads(download.value.path().read_bytes())[3] != th:
                raise RuntimeError("Editor export lost Town Hall")
        page.locator("#use").click()
        page.wait_for_function("!busy && !modal.open && cfg.title === 'Edited base'")
        if page.evaluate("session.fingerprint") != fingerprint:
            raise RuntimeError(f"TH{th} editor changed the battle")
    page.get_by_role("button", name="Plans", exact=True).first.click()
    page.locator("#example").click()
    page.locator("#result").get_by_text("TH19 · Dragon drill").wait_for()
    page.get_by_role("button", name="Guided", exact=True).click()
    page.get_by_role("button", name="Watch", exact=True).click()
    for attacker in (9, 15, 19):
        page.get_by_role("button", name="Army", exact=True).click()
        page.locator("#modal[open] #army").select_option(
            label=f"TH{attacker} · Dragons"
        )
        page.locator("#apply").click()
        page.wait_for_function(
            f"!busy && session.th === {attacker} && session.defenderTownHall === 19"
        )
        if (page.evaluate("session.fingerprint") == fingerprint) != (attacker == 19):
            raise RuntimeError("Attacker change kept or lost the wrong plans")
    # Legacy layouts shift one column on import. Keep edits at the migrated origin.
    page.get_by_role("button", name="Bases", exact=True).click()
    page.locator('[data-th="9"]').click()
    page.locator("#file").set_input_files(
        {
            "name": "legacy.json",
            "mimeType": "application/json",
            "buffer": b'[[[5,4]],[["TH",4,1,0]]]',
        }
    )
    page.wait_for_function(
        "!busy && session.th === 19 && session.defenderTownHall === 9"
    )
    page.get_by_role("button", name="Levels", exact=True).click()
    page.locator("#lvNumber").select_option("8")
    page.locator("#confirmLv").check()
    page.locator("#setLv").click()
    page.locator("#saveLv").click()
    page.wait_for_function("!busy && cfg.levels['4,4'] === 8")
    page.get_by_role("button", name="Base editor").click()
    page.locator("#use:enabled").click()
    page.wait_for_function("!busy && cfg.title === 'Edited base'")
    if not page.evaluate("cfg.levels['4,4'] === 8 && cfg.confirmed.includes('4,4')"):
        raise RuntimeError("Editor lost a confirmed wall on legacy import")
    print("TH9–19 browser starters, level caps, editor and TH19 example passed")


def browser_check():
    """Optional development test in a fresh, disposable browser context."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.set_default_timeout(15000)
        page.goto(launch.URL)
        page.get_by_text("Temporary rehearsal", exact=True).first.wait_for()
        check_controls(page)
        check_example(page)
        page.get_by_role("button", name="Solo", exact=True).click()
        check_card_motion(page)
        keys = page.locator("#deck kbd").all_text_contents()
        if "".join(keys) != "12345ZQWERASDF":
            raise RuntimeError(("Unexpected reference army shortcuts", keys))
        for key in keys:
            page.keyboard.press(key.lower())
            if page.locator("#deck button.on kbd").inner_text() != key:
                raise RuntimeError(f"Deployment shortcut {key} selected the wrong card")
        page.keyboard.press("q")
        field = page.locator("#field")
        # The translucent card tray overlaps the bottom of the canvas.
        box = page.locator("section").bounding_box()
        scale = min(box["width"] / 1450, box["height"] / 1090)
        # The fixture's Town Hall covers the center. A rejected drop must
        # leave the Queen ready for the first valid placement.
        center = {"x": box["width"] / 2, "y": box["height"] / 2}
        field.hover(position=center)
        if page.evaluate("deploymentArea.opacity !== 0"):
            raise RuntimeError("Hover revealed the deployment boundary")
        field.click(position=center)
        page.get_by_text("Deploy outside the red line", exact=True).wait_for()
        page.wait_for_function("deploymentArea.opacity === 1")
        page.wait_for_function("deploymentArea.opacity === 0 && !live")
        field.click(position=center)
        page.wait_for_function("deploymentArea.opacity === 1 && !live")
        field.click(
            position={"x": box["width"] / 2 - 47 * 14 * scale, "y": box["height"] / 2}
        )
        page.locator("#steps .step").first.wait_for()
        page.locator('#deck .hero_ability[aria-keyshortcuts="Q"]').wait_for()
        page.keyboard.press("q")
        page.locator("#steps .step").filter(has_text="Queen ability").first.wait_for()
        page.get_by_text("End attack", exact=True).click()
        page.get_by_role("button", name="Deployment map").click()
        page.get_by_text("2 inputs", exact=True).wait_for()
        page.keyboard.press("Escape")
        page.get_by_text("Compare deployment logs").click()
        page.locator("td:nth-child(3)").filter(has_text="Queen").first.wait_for()
        page.locator("#modal button").first.click()
        page.get_by_text("History", exact=True).click()
        with page.expect_download() as download:
            page.get_by_text("Export setup and attempts").click()
        data = json.loads(download.value.path().read_bytes())
        if (
            not data["attempts"][0]["log"]
            or data["fingerprint"] != data["attempts"][0]["fingerprint"]
        ):
            raise RuntimeError("Missing practice evidence")
        page.get_by_text("Replay", exact=True).first.click()
        page.get_by_text("Compare deployment logs").wait_for()
        if "--halls" in sys.argv:
            page.keyboard.press("Escape")
            check_hall_controls(page)
        if errors:
            raise RuntimeError(errors)
        browser.close()
        print("Browser deployment, review, export and replay passed")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--server":
        records.DB = Path(sys.argv[2]) / "practice.sqlite"
        runpy.run_path(str(ROOT / "work/lab.py"), run_name="__main__")
    else:
        with (
            tempfile.TemporaryDirectory() as folder,
            launch.running(__file__, "--server", folder),
        ):
            exercise()
            if "--browser" in sys.argv:
                browser_check()
            if "--halls" in sys.argv:
                exercise_halls()
