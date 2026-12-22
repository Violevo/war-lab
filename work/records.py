"""Immutable, content-addressed practice records. IDs must survive upgrades."""

import argparse
import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent.parent / "outputs"
DB = ROOT / "practice.sqlite"


def dump(x):
    return json.dumps(x, sort_keys=True, separators=(",", ":"), allow_nan=False)


def identity(obj):
    return hashlib.sha256(dump(obj).encode()).hexdigest()[:20]


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def initialize(db):
    version = db.execute("PRAGMA user_version").fetchone()[0]
    require(version <= 1, "A newer War Lab version is required")
    if version == 0:
        db.execute(
            "CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,kind TEXT,data TEXT)"
        )
        db.execute(
            """CREATE INDEX IF NOT EXISTS plan_setup
            ON records(json_extract(data, '$.key')) WHERE kind='plan'"""
        )
        db.execute("PRAGMA user_version=1")


def save(kind, obj):
    key = identity([kind, obj])
    with closing(sqlite3.connect(DB)) as db:
        initialize(db)
        db.execute(
            "INSERT OR IGNORE INTO records VALUES(?,?,?)", (key, kind, dump(obj))
        )
        db.commit()
    return key


def fetch(kind, key):
    with closing(sqlite3.connect(DB)) as db:
        row = db.execute(
            "SELECT data FROM records WHERE kind=? AND id=?", (kind, key)
        ).fetchone()
    require(row, "Unknown " + kind + " ID")
    return json.loads(row[0])


def listing(kind, setup_key=None):
    with closing(sqlite3.connect(DB)) as db:
        query = "SELECT id,data FROM records WHERE kind=?"
        args = [kind]
        if setup_key is not None:
            query += " AND json_extract(data, '$.key')=?"
            args.append(setup_key)
        return [
            (k, json.loads(v))
            for k, v in db.execute(query + " ORDER BY rowid DESC", args)
        ]


def backup(daily=False):
    if not DB.exists():
        return None
    folder = DB.parent / "backups"
    folder.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%d" if daily else "%Y-%m-%d-%H%M%S-%f")
    target = folder / f"practice-{stamp}.sqlite"
    if target.exists():
        return target
    with TemporaryDirectory(dir=folder) as tmp:
        path = Path(tmp) / target.name
        with (
            closing(sqlite3.connect(DB.as_uri() + "?mode=ro", uri=True)) as source,
            closing(sqlite3.connect(path)) as dest,
        ):
            source.backup(dest)
            require(
                dest.execute("PRAGMA quick_check").fetchone() == ("ok",), "Bad copy"
            )
        path.rename(target)
    return target


def restore(path):
    """Merge immutable records in one transaction. Never discard newer work."""
    with (
        closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as src,
        closing(sqlite3.connect(DB)) as dest,
        dest,
    ):
        require(src.execute("PRAGMA quick_check").fetchone() == ("ok",), "Bad backup")
        require(src.execute("PRAGMA user_version").fetchone()[0] <= 1, "Newer backup")
        initialize(dest)
        for key, kind, data in src.execute(
            "SELECT id,kind,data FROM records ORDER BY rowid"
        ):
            require(kind in ("setup", "run", "plan"), "Unknown record type")
            require(identity([kind, json.loads(data)]) == key, "Record ID mismatch")
            dest.execute(
                "INSERT OR IGNORE INTO records VALUES(?,?,?)", (key, kind, data)
            )
        return dest.total_changes


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("backup")
    commands.add_parser("restore").add_argument("file", type=Path)
    args = parser.parse_args()
    if args.command == "backup":
        print(backup() or "No practice database yet")
    else:
        print("Added", restore(args.file), "records")
