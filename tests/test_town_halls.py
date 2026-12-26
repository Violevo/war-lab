"""Town Hall contracts independent of the private game database."""

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
import toolkit
import town_halls as halls


class Profiles(unittest.TestCase):
    def test_counts_and_level_requirements_inherit_blank_cells(self):
        rows = [{} for _ in range(19)]
        rows[8] = {"Wall": "250"}
        rows[9] = {"Wall": "", "Tower": "2"}
        rows[11] = {"Wall": "300", "Tower": "0"}
        buildings = {
            "Wall": [{"TownHallLevel": "2"}, {"TownHallLevel": "10"}],
            "Tower": [{"TownHallLevel": "10"}, {"TownHallLevel": ""}],
            "Town Hall": [{}] * 19,
        }
        counts, levels = halls.limits(9, rows, buildings)
        self.assertEqual(counts["Wall"], 250)
        self.assertEqual(levels, {"Wall": 1, "Town Hall": 9})
        counts, levels = halls.limits(11, rows, buildings)
        self.assertEqual(counts["Wall"], 250)
        self.assertEqual(levels["Tower"], 2)
        counts, levels = halls.limits(19, rows, buildings)
        self.assertNotIn("Tower", counts)
        self.assertEqual(counts["Wall"], 300)
        self.assertEqual(levels["Town Hall"], 19)

    def test_strict_range(self):
        for bad in (8, 20, "15", None, True, 9.0):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                halls.check_hall(bad)


class DefenderSettings(unittest.TestCase):
    def setUp(self):
        self.layout = [[], [["TH", 4, 10, 10]], 1]

    def test_empty_import_does_not_load_a_starter(self):
        for layout in ([], "", False, {}):
            with self.subTest(layout=layout), self.assertRaises(ValueError):
                toolkit.configure({"defenderTownHall": 9, "layout": layout})

    def test_all_halls_round_trip_independently_of_attacker(self):
        for th in range(9, 20):
            attacker = dict(townHall=12, wardenMode="ground")
            setup = toolkit.configure(
                dict(
                    layout=[*self.layout, th],
                    attacker=attacker,
                    army={"format_version": 2},
                )
            )
            self.assertEqual(setup["defenderTownHall"], th)
            self.assertEqual(setup["attacker"], attacker)
            self.assertEqual(toolkit.configure(setup), setup)
            self.assertEqual(json.loads(setup["layout"])[3], th)
            self.assertEqual(setup["levels"], {})

    def test_explicit_hall_and_layout_must_agree(self):
        for th in (8, 20, True, 15.0, 14):
            with self.subTest(th=th), self.assertRaises(ValueError):
                toolkit.configure(dict(defenderTownHall=th, layout=[*self.layout, 15]))
        cfg = toolkit.configure(
            dict(defenderTownHall=9, layout=self.layout, army={"format_version": 2})
        )
        self.assertEqual(cfg["defenderTownHall"], 9)

    def test_overrides_cannot_change_hall_or_exceed_unlocks(self):
        caps = {"Town Hall": 9, "Wall": 10}
        items = [
            dict(key="Town Hall", level=9, x=0, y=0),
            dict(key="Wall", level=10, x=4, y=4),
        ]
        for override in ({"0,0": 8}, {"4,4": True}, {"4,4": 11}, {"1,1": 1}):
            with self.subTest(override=override), self.assertRaises(ValueError):
                halls.apply_levels(items, 9, caps, override)
        halls.apply_levels(items, 9, caps, {"4,4": 8})
        self.assertEqual(items[1]["level"], 8)
        with self.assertRaisesRegex(ValueError, "unavailable"):
            halls.apply_levels(
                [dict(key="Inferno Tower", x=1, y=1, level=1)], 9, caps, {}
            )


class Examples(unittest.TestCase):
    def test_drills_only_use_available_cards(self):
        for th in set(halls.HALLS) - {15}:
            orders = toolkit.normalize(halls.dragon_drill(th))
            cards = {order["source_id"] for order in orders}
            self.assertEqual("Grand Warden" in cards, th >= 11)
            self.assertEqual(4000052 in cards, th >= 12)
            self.assertEqual("Royal Champion" in cards, th >= 13)
            self.assertEqual(orders[-1]["second"], 27.008)
