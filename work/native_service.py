"""Apply the chosen attacker TH and Warden setting to both scheduled and live input documents."""

import json
import os

import serve
from local_replay import build_replay


def settings(document, th, mode):
    if type(th) is not int or not 4 <= th <= 19:
        raise ValueError("Invalid attacker TH")
    avatar = document["attacker"]
    avatar["town_hall_lvl"] = th - 1
    if mode not in ("air", "ground"):
        raise ValueError("Invalid Warden mode")
    if 28000002 in avatar.get("home_village_hero_line_up", []):
        other = [m for m in avatar.get("hero_modes", []) if m["id"] != 28000002]
        avatar["hero_modes"] = other + [dict(id=28000002, cnt=int(mode == "air"))]


def authored(*args, **kwargs):
    profile = json.loads(os.environ["WAR_LAB_ATTACKER"])
    kwargs["army_town_hall"] = profile["townHall"]
    result = build_replay(*args, **kwargs)
    settings(result[0], profile["townHall"], profile["wardenMode"])
    return result


if __name__ == "__main__":
    serve.build_replay = authored
    serve.main()
