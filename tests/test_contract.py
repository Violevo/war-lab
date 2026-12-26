"""Portable tests. No Android runtime, local art or network access required."""

import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
import records
import toolkit

ROOT = Path(__file__).resolve().parents[1]


class Orders(unittest.TestCase):
    order = dict(kind="troop", source_id=4000008, x=1, y=48, second=1)

    def test_normalized_orders_round_trip(self):
        for t in range(0, 11250, 7):
            order = dict(self.order, second=t * 16 / 1000, tick=t)
            normalized = toolkit.normalize([order])
            self.assertEqual(toolkit.normalize(normalized), normalized)

    def test_simultaneous_commands_keep_order(self):
        orders = toolkit.normalize(
            [dict(self.order, x=4), self.order, dict(self.order, x=7, second=0)]
        )
        self.assertEqual(
            [(r["tick"], r["x"]) for r in orders], [(0, 7), (63, 4), (63, 1)]
        )

    def test_invalid_commands(self):
        for invalid in [
            dict(count=-1),
            dict(count=True),
            dict(second=180),
            dict(tick=8),
            dict(second=float("nan")),
            dict(extra=1),
        ]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                toolkit.normalize([dict(self.order, **invalid)])

    def test_reference_inventory(self):
        plan = json.loads((ROOT / "outputs/recommended.json").read_text())
        self.assertEqual(sum(a["count"] for a in toolkit.normalize(plan)), 41)


class Setups(unittest.TestCase):
    def test_editor_import_isolated_from_reference_levels(self):
        template = (ROOT / "outputs/editor.template.html").read_text(encoding="utf8")
        self.assertNotIn("data:image/png;base64,", template)
        setup = toolkit.configure({"layout": template})
        self.assertEqual(setup["levels"], {})
        self.assertEqual(toolkit.configure(setup), setup)
        walls, buildings, *_ = json.loads(setup["layout"])
        self.assertEqual((len(walls), len(buildings)), (318, 98))

    def test_default_level_coordinates(self):
        items = json.loads((ROOT / "outputs/village.json").read_text())["boards"][0][
            "items"
        ]
        levels = toolkit.configure({})["levels"]
        self.assertEqual(set(levels), {f"{a['x']},{a['y']}" for a in items})
        self.assertEqual(toolkit.configure({"levels": {}})["levels"], {})

    def test_missing_and_duplicate_records(self):
        with (
            TemporaryDirectory() as d,
            patch.object(records, "DB", Path(d) / "tmp.sqlite"),
        ):
            key = records.save("setup", {"x": 1, "y": 2})
            self.assertEqual(key, records.save("setup", {"y": 2, "x": 1}))
            self.assertEqual(len(records.listing("setup")), 1)
            with self.assertRaises(ValueError):
                records.fetch("run", key)

    def test_incomplete_run_cannot_be_published(self):
        with (
            TemporaryDirectory() as d,
            patch.object(records, "DB", Path(d) / "tmp.sqlite"),
        ):
            key = records.save(
                "run", dict(rejected=[], accepted=0, plan=[dict(count=1)])
            )
            with self.assertRaises(ValueError):
                toolkit.handle(None, dict(op="publish", run=key, name="invalid"), None)
            self.assertEqual(records.listing("plan"), [])

    def test_order_errors_keep_the_original_position(self):
        a = Orders.order
        with self.assertRaises(toolkit.OrderError) as caught:
            toolkit.indexed_orders([a, dict(a, count=0)])
        self.assertEqual(caught.exception.indices, [1])
        indexed = toolkit.indexed_orders([a, dict(a, second=0), a])
        self.assertEqual([i for i, _ in indexed], [1, 0, 2])
        self.assertEqual(
            [v for _, v in indexed], toolkit.normalize([a, dict(a, second=0), a])
        )
