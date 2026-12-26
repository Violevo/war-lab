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


def starter_layout(th, template):
    """Reuse Citadel's footprints, reserving space for merged and new defenses."""
    counts, caps = profile(th)
    buildings = tables()[1]
    remaining = {k: n for k, n in counts.items() if k not in HIDDEN}
    for name, count in counts.items():
        for row in buildings[name][: caps[name]]:
            for part in (row.get("MergeRequirement") or "").split(";"):
                if part:
                    remaining[part.split(":")[0]] -= count

    codes = {v: k for k, v in keys.items()}
    walls, placed, spare = [], [], []
    for obj in template:
        name, x, y = obj["key"], obj["x"], obj["y"]
        width = int(buildings[name][0]["Width"])
        if name == "Wall":
            walls.append([x, y])
        elif remaining.get(name, 0) > 0:
            placed.append([codes[name], width, x, y])
            remaining[name] -= 1
        elif width >= 3:
            spare.append((x, y))

    # Keep the inner compartments when a lower hall has fewer walls.
    if len(walls) > remaining["Wall"]:
        walls.sort(key=lambda p: (p[0] - 21.5) ** 2 + (p[1] - 21.5) ** 2)
        walls = walls[: remaining["Wall"]]
    for name, count in remaining.items():
        if name == "Wall":
            continue
        for _ in range(count):
            width = int(buildings[name][0]["Width"])
            if width != 3 or not spare:
                raise ValueError(f"No starter footprint for {name} at TH{th}")
            x, y = spare.pop(0)
            placed.append([codes[name], width, x, y])
    return [walls, placed, 1, th]


def starter_army(th, library):
    """Dragon and Balloon preset using the pinned army progression rules."""
    from troop_progression import apply_army_progression

    counts, caps = profile(th)
    camp = tables()[1]["Army Camp"][caps["Army Camp"] - 1]
    space = int(camp["HousingSpace"]) * counts["Army Camp"]
    dragons, spare = divmod(space - 30, 20)
    heroes = ["Archer Queen", "Barbarian King", "Grand Warden", "Royal Champion"]
    army = dict(
        format_version=2,
        units=[
            dict(id=4000008, level=1, count=dragons),
            dict(id=4000005, level=1, count=6 + spare // 5),
        ],
        heroes=[dict(id=name, level=1) for name in heroes[: counts["EmptyHeroFlag"]]],
        spells=[
            dict(id=26000002, level=1, count=3),
            dict(id=26000005, level=1, count=3 if th == 9 else 5),
        ],
    )
    if th >= 12:
        army["sieges"] = [dict(id=4000052, level=1, count=1)]
    if th >= 14:
        for hero, pet in zip(
            army["heroes"], ["Unicorn", "Mighty Yak", "Electro Owl", "LASSI"]
        ):
            hero["pet"] = dict(id=pet, level=10)
    army, _ = apply_army_progression(
        library.normalize(army),
        dict(townHall=th, method="uniform", percent=100),
        library,
    )
    if army["sieges"]:
        balloons = army["units"][1]
        army["sieges"][0]["garrison"] = [dict(balloons, count=6)]
    return army


def dragon_drill(th):
    """Hand-authored practice orders for the ten additional Citadel variants."""
    check_hall(th)
    orders = []

    def drop(second, kind, source, x, y, count=1):
        orders.append(
            dict(second=second, kind=kind, source_id=source, x=x, y=y, count=count)
        )

    drop(0, "hero", "Archer Queen", 1, 33)
    drop(1, "hero", "Barbarian King", 16, 48)
    drop(2, "hero_ability", "Archer Queen", 1, 33)
    drop(3, "troop", 4000005, 1, 38, 3)
    drop(3, "troop", 4000005, 11, 48, 3)
    if th < 18:
        drop(3, "troop", 4000005, 1, 46, 2)
    for y in (34, 39, 44):
        drop(4, "troop", 4000008, 1, y, 2)
    for x, unlock in ((4, 10), (9, 11), (14, 12)):
        drop(5, "troop", 4000008, x, 48, 2 if th >= unlock else 1)
    if th >= 13:
        drop(5, "troop", 4000008, 1, 31, 2 if th >= 16 else 1)
    if th >= 17:
        drop(5, "troop", 4000008, 18, 48, 2 if th >= 18 else 1)
    if th >= 11:
        drop(6, "hero", "Grand Warden", 1, 48)
    if th >= 12:
        drop(7, "siege", 4000052, 1, 48)
    if th >= 13:
        drop(8, "hero", "Royal Champion", 1, 30)
    drop(9, "spell", 26000002, 9, 37)
    drop(10, "hero_ability", "Barbarian King", 16, 48)
    drop(11, "spell", 26000002, 13, 42)
    drop(13, "spell", 26000005, 14, 39)
    if th >= 11:
        drop(15, "hero_ability", "Grand Warden", 1, 48)
    if th >= 13:
        drop(17, "hero_ability", "Royal Champion", 1, 30)
    if th >= 10:
        drop(18, "spell", 26000005, 22, 35)
    drop(19, "spell", 26000005, 15, 29)
    if th >= 10:
        drop(22, "spell", 26000005, 14, 24)
    drop(23, "spell", 26000002, 19, 33)
    drop(27, "spell", 26000005, 24, 26)
    return orders
