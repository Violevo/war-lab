"""Town Hall contracts independent of the private game database."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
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
