"""Regression tests for the CLI, imported layouts and native batch accounting."""

import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "outputs"))
import agent
import backend
import check_release
import toolkit

ROOT = Path(__file__).resolve().parents[1]


class RequestTests(unittest.TestCase):
    def test_public_file_list_allows_only_reviewed_screenshots(self):
        for path in (
            "work/Clash.apk",
            "outputs/Editor.html",
            "outputs/runs/id/input.json",
            "docs/images/battle.png",
            "War-Lab-practice (2).json",
            "practice.sqlite-wal",
            "TH9-edited.html",
            "TH19-layout (1).json",
        ):
            with self.subTest(path=path):
                self.assertTrue(check_release.private(path))
        for path in (
            "outputs/editor.template.html",
            "work/lab.py",
            *check_release.SCREENSHOTS,
        ):
            with self.subTest(path=path):
                self.assertFalse(check_release.private(path))
                self.assertTrue((ROOT / path).is_file())

    def test_sweep_keeps_other_orders_and_drops_conflicting_time(self):
        original = [{"second": 1, "tick": 63}, {"tick": 200}]
        variants = agent.sweep([original], ["0", "tick", "62", "64"])
        self.assertEqual([v[0] for v in variants], [{"tick": 62}, {"tick": 64}])
        self.assertEqual(variants[1][1], original[1])
        self.assertEqual(original[0]["second"], 1)
        for values in (["-1", "tick", "2"], ["2", "x", "3"], ["0"]):
            with self.subTest(values=values), self.assertRaises(ValueError):
                agent.sweep([original], values)

    def test_invalid_settings(self):
        for changes in (
            {"attacker": {"townHall": 15.5, "wardenMode": "air"}},
            {"attacker": None},
            {"seed": True},
            {"hidden": "false"},
            {"levels": []},
            {"confirmed": "2,1"},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                toolkit.configure(changes)

    def test_layout_requires_integer_tiles_before_loading_game_data(self):
        for layout in ("[[[false,2]],[],1]", '[[],[["TH",4,0.2,4]],1]', "[[],[],2]"):
            with self.subTest(layout=layout), self.assertRaises(ValueError):
                backend.convert(Mock(read_text=Mock(return_value=layout)), {})

    def test_simultaneous_limit_counts_each_unit_at_the_normalized_tick(self):
        action = {"kind": "troop", "source_id": 1, "tick": 63, "count": 100}
        with self.assertRaises(toolkit.OrderError) as caught:
            toolkit.indexed_orders([action, dict(action, second=1, count=1)])
        self.assertEqual(caught.exception.indices, [1])
        self.assertEqual(len(toolkit.normalize([action, dict(action, tick=64)])), 2)


class BatchTests(unittest.TestCase):
    def setUp(self):
        self.world = Mock()
        self.world.log = []
        self.start = dict(t=0, done=False, pct=0, hp=[], actors=[], stars=0)
        self.world.start.return_value = self.start
        self.end = dict(self.start, t=10, done=True, pct=80, stars=2)

    def test_early_end_never_creates_a_later_checkpoint(self):
        self.world.step.return_value = self.end
        result = toolkit.simulate(self.world, [], [0, 50])
        self.assertEqual(list(result["frames"]), ["0"])
        self.assertEqual(result["tick"], 10)
        self.world.close.assert_called_once()

    def test_queued_commands_are_reported_as_a_subset(self):
        self.world.log = [{}, {}]
        self.world.step.side_effect = [dict(self.start, t=1, ok=[None, None]), self.end]
        result = toolkit.simulate(self.world, [{"tick": 0, "count": 2}], [])
        self.assertEqual(result["accepted"], 2)
        self.assertEqual(toolkit.summary("id", result)["unconfirmed"], 2)

    def test_unreached_orders_have_no_score_or_run_and_use_input_indices(self):
        self.world.step.side_effect = [dict(self.start, t=1, ok=[True]), self.end]
        self.world.log = [{}]
        action = dict(kind="troop", source_id=1, tick=20)
        request = dict(op="batch", setup="test", plans=[[action, dict(action, tick=0)]])
        with (
            patch.object(toolkit, "fetch", return_value=toolkit.configure({})),
            patch.object(toolkit, "save", return_value="test") as save,
            patch.object(toolkit, "practice", return_value="fingerprint"),
        ):
            (row,) = toolkit.handle(None, request, lambda: self.world)
        self.assertEqual(row["stage"], "native")
        self.assertEqual(row["inputOrders"], [0])
        self.assertEqual(row["sortedOrders"], [1])
        self.assertNotIn("pct", row)
        self.assertNotIn("run", row)
        self.assertEqual([c.args[0] for c in save.call_args_list], ["setup"])
        self.world.close.assert_called_once()
