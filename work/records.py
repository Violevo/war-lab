"""Immutable, content-addressed practice records. IDs must survive upgrades."""

import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "outputs"
DB = ROOT / "practice.sqlite"


def dump(x):
    return json.dumps(x, sort_keys=True, separators=(",", ":"), allow_nan=False)


def identity(obj):
    return hashlib.sha256(dump(obj).encode()).hexdigest()[:20]


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def save(kind, obj):
    key = identity([kind, obj])
    with closing(sqlite3.connect(DB)) as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,kind TEXT,data TEXT)"
        )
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


def listing(kind):
    with closing(sqlite3.connect(DB)) as db:
        return [
            (k, json.loads(v))
            for k, v in db.execute(
                "SELECT id,data FROM records WHERE kind=? ORDER BY rowid DESC", (kind,)
            )
        ]
