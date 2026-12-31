import os
import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path

DATA_DIR = Path(os.environ.get("DATA_DIR", "data"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS person(id INTEGER PRIMARY KEY, name TEXT NOT NULL, color INTEGER NOT NULL,
  last_seen TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS product(id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '', amount REAL, unit TEXT NOT NULL DEFAULT '',
  mark TEXT, mark_at TEXT, deleted INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS product_key ON product(key) WHERE deleted=0;
CREATE TABLE IF NOT EXISTS plate(id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL,
  servings INTEGER NOT NULL DEFAULT 4, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS entry(product_id INTEGER PRIMARY KEY REFERENCES product(id), qty INTEGER NOT NULL,
  person_id INTEGER, added_at TEXT NOT NULL, plate_id INTEGER, plate_day TEXT);
CREATE TABLE IF NOT EXISTS purchase(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES product(id),
  qty INTEGER NOT NULL, person_id INTEGER, at TEXT NOT NULL,
  added_by INTEGER, added_at TEXT, plate_id INTEGER, plate_day TEXT);
CREATE TABLE IF NOT EXISTS ingredient(plate_id INTEGER NOT NULL REFERENCES plate(id),
  product_id INTEGER NOT NULL REFERENCES product(id), per_serving REAL, unit TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(plate_id, product_id));
CREATE TABLE IF NOT EXISTS slot(day TEXT NOT NULL, meal TEXT NOT NULL, plate_id INTEGER, special TEXT,
  PRIMARY KEY(day, meal));
CREATE TABLE IF NOT EXISTS distinct_pair(a INTEGER NOT NULL, b INTEGER NOT NULL, PRIMARY KEY(a, b));
CREATE TABLE IF NOT EXISTS meta(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL);
INSERT OR IGNORE INTO meta VALUES(1, 0);
"""

# Un solo proceso: el cerrojo serializa las escrituras y evita «database is locked».
_lock = threading.RLock()


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(DATA_DIR / "compra.db", isolation_level=None, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    return con


def init() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    con = connect()
    con.execute("PRAGMA journal_mode=WAL")
    con.executescript(SCHEMA)
    con.close()


@contextmanager
def tx(write: bool = True):
    """Transacción. Las de escritura suben la versión que sondean los móviles."""
    with _lock:
        con = connect()
        try:
            con.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield con
            if write:
                con.execute("UPDATE meta SET version=version+1")
            con.execute("COMMIT")
        except BaseException:
            con.execute("ROLLBACK")
            raise
        finally:
            con.close()


def backup(day: str, keep: int = 14) -> None:
    folder = Path(os.environ.get("BACKUP_DIR", DATA_DIR / "copias"))
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"compra-{day}.db"
    if target.exists():
        return
    partial = target.with_suffix(".parcial")
    src, dst = connect(), sqlite3.connect(partial)
    with dst:
        src.backup(dst)
    src.close()
    dst.close()
    partial.rename(target)
    for old in sorted(folder.glob("compra-*.db"))[:-keep]:
        old.unlink()
