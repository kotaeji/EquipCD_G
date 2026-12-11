"""SQLite store for the Aurora Concept Designer server.

Ported from Software Genome `genome_web/db.py`. Only the tables this server uses are kept.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE, display_name TEXT, pw_hash TEXT, role TEXT DEFAULT 'user',
  created_at TEXT, last_login TEXT, disabled INTEGER DEFAULT 0, email TEXT, team TEXT, status TEXT DEFAULT 'active',
  lang TEXT, appearance TEXT);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER, created_at TEXT, expires_at TEXT, user_agent TEXT);
"""

DEFAULT_SETTINGS = {
    # approval: an admin approves each sign-up. open: active at once. closed: no sign-up.
    "signup": json.dumps({"mode": "approval", "domains": ""}, ensure_ascii=False),
}


def now() -> str:
    return datetime.now().isoformat(timespec="seconds")


class DB:
    def __init__(self, path: Path | str):
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self.conn = sqlite3.connect(self.path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        if self.path != ":memory:":
            self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.executescript(SCHEMA)
        for k, v in DEFAULT_SETTINGS.items():
            self.conn.execute("INSERT OR IGNORE INTO settings VALUES (?,?)", (k, v))
        self.conn.commit()

    def q(self, sql: str, args=()) -> list[dict]:
        with self._lock:
            return [dict(r) for r in self.conn.execute(sql, args).fetchall()]

    def one(self, sql: str, args=()) -> dict | None:
        rows = self.q(sql, args)
        return rows[0] if rows else None

    def x(self, sql: str, args=()) -> int:
        with self._lock:
            cur = self.conn.execute(sql, args)
            self.conn.commit()
            return cur.lastrowid

    def setting(self, key: str) -> str | None:
        row = self.one("SELECT value FROM settings WHERE key=?", (key,))
        return row["value"] if row else None

    def setting_json(self, key: str) -> dict:
        try:
            value = json.loads(self.setting(key) or "{}")
        except ValueError:
            value = {}
        return value if isinstance(value, dict) else {}

    def set_setting(self, key: str, value: str) -> None:
        self.x("INSERT OR REPLACE INTO settings VALUES (?,?)", (key, value))

    def close(self) -> None:
        with self._lock:
            self.conn.close()
