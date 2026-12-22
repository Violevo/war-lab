import sqlite3
import sys
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
import records


class Storage(unittest.TestCase):
    def setUp(self):
        self.path = Path(self.enterContext(TemporaryDirectory())) / "test.sqlite"
        self.enterContext(patch.object(records, "DB", self.path))

    def test_upgrade_and_restore(self):
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("create table records(id text primary key,kind text,data text)")
            key = records.identity(["plan", {"key": "a"}])
            db.execute(
                "insert into records values(?,?,?)", (key, "plan", '{"key":"a"}')
            )
            db.commit()
        snapshot = records.backup(True)
        records.save("plan", {"key": "b"})
        self.assertEqual(records.backup(True), snapshot)
        self.assertEqual(records.listing("plan", "a"), [(key, {"key": "a"})])
        with patch.object(records, "DB", self.path.with_name("new.sqlite")):
            records.save("setup", {})
            self.assertEqual(records.restore(snapshot), 1)
            self.assertEqual(records.restore(snapshot), 0)
            self.assertEqual(len(records.listing("setup")), 1)
            self.assertEqual(records.fetch("plan", key), {"key": "a"})

    def test_corruption_rolls_back(self):
        records.save("setup", {})
        snapshot = records.backup()
        with closing(sqlite3.connect(snapshot)) as db:
            db.execute("insert into records values('bad','run','{}')")
            db.commit()
        with patch.object(records, "DB", self.path.with_name("new.sqlite")):
            with self.assertRaisesRegex(ValueError, "ID mismatch"):
                records.restore(snapshot)
            self.assertFalse(records.listing("setup"))
