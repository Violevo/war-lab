"""Home Village object codes and limits derived from the local game database."""

import json
from functools import cache

HALLS = range(9, 20)
HIDDEN = (
    "Hidden Tesla",
    "Tornado Trap",
    "Giant Bomb",
    "Seeking Air Mine",
    "Air Bomb",
    "Skeleton Trap",
    "Spring Trap",
    "Bomb",
    "Giga Bomb",
)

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
    Multi="Multi Archer Tower",
    Rico="Ricochet Cannon",
    Gear="Multi Gear Tower",
    Fire="Firespitter",
    Help="Helper Hut",
    Craft="Crafting Station",
    Revenge="Revenge Tower",
    SWiz="Super Wizard Tower",
    Guard="Guardian Building",
    Spike="Spiky Tower",
    Crack="Firecracker Tower",
    Giga="Giga Bomb",
    Wall="Wall",
)


def check_hall(th):
    if type(th) is not int or th not in HALLS:
        raise ValueError("Choose a defender Town Hall from 9 to 19")
    return th


def inherited(rows, field):
    """Blank cells inherit the previous row. Explicit zeroes reset it."""
    value = 0
    for row in rows:
        value = int(row.get(field) or value)
        yield value


@cache
def tables():
    from armies import DATABASE
    from village_editor import catalogue

    files = catalogue()[1]
    buildings = {
        name: [r["raw_fields"] for r in json.loads(files[name][1].read_bytes())["rows"]]
        for name in keys.values()
    }
    halls = []
    for level in range(1, max(HALLS) + 1):
        (path,) = (DATABASE / "townhall_levels").glob(f"{level}-*.json")
        halls.append(json.loads(path.read_bytes())["rows"][0]["raw_fields"])
    return halls, buildings


def limits(th, halls, buildings):
    check_hall(th)
    counts = {}
    levels = {}
    for name, rows in buildings.items():
        count = list(inherited(halls[:th], name))[-1]
        cap = sum(required <= th for required in inherited(rows, "TownHallLevel"))
        if name == "Town Hall":
            count, cap = 1, th
        elif name == "EmptyHeroFlag":
            count = 2 + (th >= 11) + (th >= 13)
        if count and cap:
            counts[name] = count
            levels[name] = cap
    return counts, levels


@cache
def profile(th):
    return limits(th, *tables())


def apply_levels(items, th, caps, overrides):
    remaining = set(overrides)
    for obj in items:
        tile = f"{obj['x']},{obj['y']}"
        name = obj["key"]
        if name not in caps:
            raise ValueError(f"{name} at {tile} is unavailable at TH{th}")
        level = overrides.get(tile, obj["level"])
        minimum = th if name == "Town Hall" else 1
        if type(level) is not int or not minimum <= level <= caps[name]:
            raise ValueError(
                f"Unsupported {name} level at {tile} for TH{th} (expected {minimum}–{caps[name]})"
            )
        obj["level"] = level
        remaining.discard(tile)
    if remaining:
        raise ValueError("Unknown level coordinates " + str(sorted(remaining)[:3]))
