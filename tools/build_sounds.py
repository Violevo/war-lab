"""Build the private browser sound bank from the locally supplied package."""

import base64
import json
import struct
import zipfile
from pathlib import Path

WORK = Path(__file__).resolve().parents[1] / "work"
EFFECTS = {
    "button_click",
    "troop_ui_select_01",
    "spell_ui_select_01",
    "bad_move_06",
    "hero_ui_select_01",
    "select_balloon_bus",
    "ui_gen_popup_large_open",
    "ui_gen_popup_large_close",
    "ui_gen_popup_small_open",
    "ui_gen_popup_small_close",
    "sfx_ui_battleoptions_select",
    "sfx_ui_battleoptions_blocked",
    "sfx_ui_battleoptions_optionappear_01",
    "sfx_ui_cardcollects_tap_01",
    "sfx_ui_cardcollects_tap_02",
    "sfx_ui_cardcollects_tap_03",
    "sfx_ui_cardcollects_fly_01",
    "UI_GoldRush_ButtonTap",
    "ui_sp_progress_small",
    "ui_sp_reward_chosen",
    "wall_pickup_01",
    "wall_place_01",
    "build_pickup_05",
    "builder_hut_place_02",
    "building_destroyed_01",
    "clash_get_first_star_01",
    "clash_get_second_star_01",
    "clash_get_third_star_01",
    "battle_scene_change_sfx_01",
    "cannon_fire_01",
    "mortar_fire_02_with_fall",
    "bow_attack",
    "arrow_hit_07",
    "dragon_attack_01",
    "tesla_zap_01",
    "air_cannon_fire_04",
    "healer_attack_01",
    "wizard_hit_01",
    "explosion_02",
    "giant_attack_hit_01",
    "dragon_deploy_01",
    "dragon_rider_dep_01",
    "balloon_deploy_02",
    "babydragon_deploy_01",
    "electro_dragon_sfx_dep_01",
    "archer_queen_deploy_01",
    "dragonduke_default_deploy",
    "barbarian_king_deploy",
    "grand_warden_deploy_02",
    "MinionPrince_Default_Deploy",
    "barb_deploy_11",
    "archer_deploy_09",
    "giant_deploy_04",
    "goblin_deploy_14",
    "deploy_pekka_05",
    "healer_deploy_01",
    "witch_deploy_01",
    "headhunter_dep_01",
    "boarrider_deploy_01",
    "stone_golem_deploy_01",
    "tiny_deploy_05",
    "battle_ram_deploy_01",
    "bottle_rage_magic_07v2",
    "bottle_heal_magic_03",
    "bottle_jump_spell_01",
    "bottle_break_04_lightning_01",
    "freeze_spell_01",
    "invis_spell_01",
    "magic_bottle_fall_05",
    "hero_energized",
    "grand_warden_shield_01",
    "archer_invis_01v2",
    "dragonduke_default_enrage",
    "barb_king_rage_fist_01",
    "garg_deploy_02",
    "copy_spell_deploy_01",
    "vial_poison_hit_gound_01",
    "Vo_RoyalChampion_Angry",
}


def build(package):
    bank = {}
    with zipfile.ZipFile(package) as archive:
        for path in archive.namelist():
            if not path.endswith(".scattachment"):
                continue
            with archive.open(path) as stream:
                header = stream.read(200)
                offset, size = struct.unpack_from("<II", header, 4)
                name = header[12 : 12 + size].decode().split("/")[-1]
                key = name.removesuffix(".ogg")
                if key in EFFECTS and name.endswith(".ogg"):
                    data = (header + stream.read())[offset:]
                    if not data.startswith(b"OggS"):
                        raise ValueError(f"Invalid audio for {name}")
                    bank[key] = base64.b64encode(data).decode("ascii")
        for key in ("winwinwin", "battle_lost_02"):
            data = archive.read(f"assets/music/{key}.mp3")
            bank[key] = base64.b64encode(data).decode("ascii")
    if missing := EFFECTS.difference(bank):
        raise ValueError(f"Missing clips: {sorted(missing)}")
    return bank


if __name__ == "__main__":
    sounds = build(WORK / "Clash.apk")
    target = WORK / "sprites/sounds.json"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(sounds, sort_keys=True), encoding="ascii")
    print(f"Built {len(sounds)} clips ({target.stat().st_size:,} bytes)")
