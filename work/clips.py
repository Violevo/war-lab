from artwork import Renderer, exports, load
from make import sheet
from sc_studio.rendering import pil_image

spec = {
    4000008: ("dragon", "dragon10_fly1_2"),
    4000005: ("balloon", "balloon_lvl10_idle1"),
    4000065: ("dragon_rider", "Skeleton_Plane3_fly1_2"),
    4000023: ("baby_dragon", "baby_dragon_lvl9_fly1_2"),
    4000010: ("minion", "Gargoyle9_Fly_2"),
    4000052: ("battle_blimp", "Siege_Machine_Balloon5_fly1_3"),
    4000147: ("super_yeti", "super_yeti_walk1_2"),
    4000007: ("healer", "healer7_run1_2"),
    4000001: ("archer", "archer11_run1_2"),
    4000000: ("barbarian", "barbarian11_run1_2"),
    4000088: ("super_minion", "fly"),
    4000004: ("wall_breaker", "run"),
    4000006: ("wizard", "run"),
}
for key, (f, name) in spec.items():
    try:
        d = load("chr_" + f)
        e = exports(d)
        r = Renderer(d)
        if name not in e:
            name = next(
                (
                    x
                    for x in e
                    if "2" == x[-1]
                    and any(a in x.lower() for a in ("fly", "run", "walk"))
                ),
                list(e)[0],
            )
        sheet(r, e, name, key, 12, 136)
    except Exception as exc:
        print(f, repr(exc))

d = load("background_war")
r = Renderer(d)
image, _ = r.render(exports(d)["Player_war_bg"], scale=0.68)


pil_image(image).save("work/sprites/terrain.webp", quality=92)
