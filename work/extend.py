import re

from artwork import Renderer, exports, load
from make import sheet

mapping = "2 goblin 3 giant 9 pekka 11 hog_rider 12 valkyrie 13 golem 14 golem 15 witch 16 skeleton 17 lava_hound 18 lava_hound 19 skeleton 21 air_skeleton 22 bowler 24 miner 26 elite_barbarian 27 super_archer 28 super_wallbreaker 29 elite_giant 51 siege_machine_ram 53 yeti 55 sneaky_goblin 56 super_miner 57 hasty_balloon 58 ice_golem 59 electro_dragon 62 stone_slammer 63 super_baby_dragon 64 super_valkyrie 66 super_witch 68 bat 73 skeleton 74 skeleton 75 siege_machine_command_tower 76 ice_hound 80 super_bowler 81 super_dragon 82 headhunter 83 super_wizard 84 super_minion 87 siege_machine_log_launcher 88 worker 91 siege_machine_catapult 92 siege_machine_drill 95 electro_titan 97 apprentice_warden 98 super_hog_rider 109 ruin_witch 110 root_rider 132 thrower 135 siege_machine_clan_carrier 150 furnace 188 air_troop_launcher".split()
for k, file in zip(mapping[::2], mapping[1::2]):
    try:
        d = load("chr_" + file)
        e = exports(d)
        r = Renderer(d)

        def score(s, key=k):
            label = s.lower()
            return (
                5 * bool(re.search("walk|run|fly|move", label))
                + 2 * ("idle" in label)
                + label.endswith("_2")
                - 6
                * bool(
                    re.search("shadow|die|death|attack|projectile|halloween|vfx", label)
                )
                + 2 * bool(("mite" in label or "pup" in label) == (key in ["14", "18"]))
            )

        name = max(e, key=score)
        if k == "88":
            name = "worker_battle_walk1_2"
        sheet(r, e, name, 4000000 + int(k), 12, 125)
    except Exception as exc:
        print("ERROR", k, file, repr(exc))
d = load("buildings")
r = Renderer(d)
e = exports(d)
for i in [1, 2, 3]:
    sheet(r, e, "defense_wall_lvl16_" + str(i), "wall" + str(i))
for n in [n for n in e if n.startswith("destroyedBuilding_3")][:1]:
    sheet(r, e, n, "ruins")
