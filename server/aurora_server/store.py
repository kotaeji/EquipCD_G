"""Server storage for workspaces, projects and per-user settings.

The web app keeps everything in a key-value store (`ecd.v1.*` keys). In the browser that store is
localStorage. Signed in to this server, the same keys go through `/api/store`:

- `ecd.v1.workspaces` (the workspace registry) and `ecd.v1.project.<id>` (project bodies) are shared by
  every account. A workspace has an owner. As in Software Genome, an admin, the owner, or anyone when the
  workspace has no owner may change it; everybody else only reads.
- `ecd.v1.index` (the saved-project list) is built from the project rows.
- Every other key (view settings, drafts, templates, the write journal) belongs to the signed-in user.
"""
from __future__ import annotations

import json
import re

from fastapi import FastAPI, Request

from .db import DB, now

WS_KEY = "ecd.v1.workspaces"
INDEX_KEY = "ecd.v1.index"
PROJECT_PREFIX = "ecd.v1.project."
ACTIVE_KEY = "ecd.v1.activeWs"
KEY_RE = re.compile(r"^ecd\.v1\.[\w.\-:]{1,160}$")
ID_RE = re.compile(r"^[\w.\-:]{1,120}$")
DEFAULT_WS_ID = "ws-default"
DEFAULT_WS_NAME = "기본 Workspace"
MAX_VALUE = 8 * 1024 * 1024
MAX_OPS = 64

SCHEMA = """
CREATE TABLE IF NOT EXISTS store_workspaces (
  id TEXT PRIMARY KEY, name TEXT, owner_id INTEGER, created_at TEXT, updated_at TEXT, project_ids TEXT DEFAULT '[]', ord INTEGER);
CREATE TABLE IF NOT EXISTS store_projects (
  id TEXT PRIMARY KEY, body TEXT, name TEXT, revision INTEGER DEFAULT 0, saved_at TEXT, saved_by INTEGER, updated_at TEXT);
CREATE TABLE IF NOT EXISTS store_user_kv (
  user_id INTEGER, key TEXT, value TEXT, updated_at TEXT, PRIMARY KEY (user_id, key));
"""


def init_store(db: DB) -> None:
    with db._lock:
        db.conn.executescript(SCHEMA)
        if db.conn.execute("SELECT COUNT(*) FROM store_workspaces").fetchone()[0] == 0:
            t = now()
            db.conn.execute("INSERT INTO store_workspaces (id, name, owner_id, created_at, updated_at, project_ids, ord) VALUES (?,?,?,?,?,?,?)",
                            (DEFAULT_WS_ID, DEFAULT_WS_NAME, None, t, t, "[]", 0))
        db.conn.commit()


def ws_writable(user: dict, ws: dict) -> bool:
    """Admin, the owner, or anyone when the workspace has no owner."""
    return user.get("role") == "admin" or not ws.get("owner_id") or ws["owner_id"] == user.get("id")


def _ids(raw: str | None) -> list[str]:
    try:
        v = json.loads(raw or "[]")
    except ValueError:
        return []
    return [x for x in v if isinstance(x, str)] if isinstance(v, list) else []


class Store:
    def __init__(self, db: DB):
        self.db = db
        init_store(db)

    # ── read ──
    def workspaces(self) -> list[dict]:
        return self.db.q("SELECT w.*, u.username owner, u.display_name owner_name FROM store_workspaces w "
                         "LEFT JOIN users u ON u.id=w.owner_id ORDER BY w.ord, w.created_at, w.id")

    def access(self, user: dict) -> dict:
        return {w["id"]: {"owner": w.get("owner") or "", "ownerName": w.get("owner_name") or "", "writable": ws_writable(user, w)}
                for w in self.workspaces()}

    def snapshot(self, user: dict) -> dict:
        wss = self.workspaces()
        active = self.db.one("SELECT value FROM store_user_kv WHERE user_id=? AND key=?", (user["id"], ACTIVE_KEY))
        ids = {w["id"] for w in wss}
        active_id = active["value"] if active and active["value"] in ids else wss[0]["id"]
        registry = {"formatVersion": 1, "activeId": active_id,
                    "workspaces": [{"id": w["id"], "name": w["name"], "createdAt": w["created_at"], "updatedAt": w["updated_at"],
                                    "projectIds": _ids(w["project_ids"])} for w in wss]}
        rows = self.db.q("SELECT id, body, name, revision, saved_at FROM store_projects ORDER BY saved_at DESC, id")
        user_kv = {r["key"]: r["value"] for r in self.db.q("SELECT key, value FROM store_user_kv WHERE user_id=? AND key<>?", (user["id"], ACTIVE_KEY))}
        return {"ok": True, "registry": registry, "access": self.access(user),
                "index": [{"id": r["id"], "name": r["name"] or r["id"], "savedAt": r["saved_at"] or "", "revision": r["revision"] or 0} for r in rows],
                "projects": {r["id"]: r["body"] for r in rows}, "user": user_kv}

    # ── write ──
    def _project_ws(self, pid: str) -> dict | None:
        for w in self.db.q("SELECT * FROM store_workspaces"):
            if pid in _ids(w["project_ids"]):
                return w
        return None

    def _can_write_project(self, user: dict, pid: str) -> bool:
        ws = self._project_ws(pid)
        if ws:
            return ws_writable(user, ws)
        row = self.db.one("SELECT saved_by FROM store_projects WHERE id=?", (pid,))
        return not row or user.get("role") == "admin" or row["saved_by"] in (None, user["id"])

    def apply(self, user: dict, ops: list) -> list[dict]:
        """Apply the writes in order. Returns the refused ones as {key, code}."""
        refused: list[dict] = []
        for op in ops:
            key = op.get("key") if isinstance(op, dict) else None
            value = op.get("value") if isinstance(op, dict) else None
            if not isinstance(key, str) or not KEY_RE.match(key) or not (value is None or isinstance(value, str)):
                refused.append({"key": str(key), "code": "bad_op"})
                continue
            if value is not None and len(value) > MAX_VALUE:
                refused.append({"key": key, "code": "too_large"})
                continue
            if key == WS_KEY:
                known = op.get("known")
                refused += self._registry(user, value, [k for k in known if isinstance(k, str)] if isinstance(known, list) else None)
            elif key == INDEX_KEY:
                self._index(user, value)
            elif key.startswith(PROJECT_PREFIX):
                code = self._project(user, key[len(PROJECT_PREFIX):], value)
                if code:
                    refused.append({"key": key, "code": code})
            elif key == ACTIVE_KEY:
                refused.append({"key": key, "code": "bad_op"})
            elif value is None:
                self.db.x("DELETE FROM store_user_kv WHERE user_id=? AND key=?", (user["id"], key))
            else:
                self.db.x("INSERT OR REPLACE INTO store_user_kv VALUES (?,?,?,?)", (user["id"], key, value, now()))
        return refused

    def _project(self, user: dict, pid: str, value: str | None) -> str | None:
        if not ID_RE.match(pid):
            return "bad_op"
        if not self._can_write_project(user, pid):
            return "ws_readonly"
        if value is None:
            self.db.x("DELETE FROM store_projects WHERE id=?", (pid,))
            return None
        name, revision = None, 0
        try:
            doc = json.loads(value)
            if isinstance(doc, dict):
                name = doc.get("name") if isinstance(doc.get("name"), str) else None
                revision = doc.get("revision") if isinstance(doc.get("revision"), int) else 0
        except ValueError:
            pass
        t = now()
        if self.db.one("SELECT id FROM store_projects WHERE id=?", (pid,)):
            self.db.x("UPDATE store_projects SET body=?, name=COALESCE(?, name), revision=?, saved_at=?, saved_by=?, updated_at=? WHERE id=?",
                      (value, name, revision, t, user["id"], t, pid))
        else:
            self.db.x("INSERT INTO store_projects (id, body, name, revision, saved_at, saved_by, updated_at) VALUES (?,?,?,?,?,?,?)",
                      (pid, value, name, revision, t, user["id"], t))
        return None

    def _index(self, user: dict, value: str | None) -> None:
        """The list is built from project rows. A write only carries the name, revision and save time the app shows."""
        try:
            entries = json.loads(value or "[]")
        except ValueError:
            return
        if not isinstance(entries, list):
            return
        for e in entries:
            if not isinstance(e, dict) or not isinstance(e.get("id"), str) or not self._can_write_project(user, e["id"]):
                continue
            self.db.x("UPDATE store_projects SET name=COALESCE(?, name), revision=COALESCE(?, revision), saved_at=COALESCE(?, saved_at) WHERE id=?",
                      (e.get("name") if isinstance(e.get("name"), str) else None,
                       e.get("revision") if isinstance(e.get("revision"), int) else None,
                       e.get("savedAt") if isinstance(e.get("savedAt"), str) and e.get("savedAt") else None, e["id"]))

    def _registry(self, user: dict, value: str | None, known: list[str] | None = None) -> list[dict]:
        refused: list[dict] = []
        if value is None:
            return [{"key": WS_KEY, "code": "bad_op"}]
        try:
            reg = json.loads(value)
            payload = reg["workspaces"]
            assert isinstance(payload, list)
        except (ValueError, KeyError, TypeError, AssertionError):
            return [{"key": WS_KEY, "code": "bad_op"}]
        current = {w["id"]: w for w in self.db.q("SELECT * FROM store_workspaces")}
        seen: set[str] = set()
        t = now()
        for order, w in enumerate(payload):
            if not isinstance(w, dict) or not isinstance(w.get("id"), str) or not ID_RE.match(w["id"]) or not isinstance(w.get("name"), str):
                refused.append({"key": WS_KEY, "code": "bad_op"})
                continue
            wid, name = w["id"], w["name"].strip()[:80]
            ids = [x for x in (w.get("projectIds") or []) if isinstance(x, str) and ID_RE.match(x)]
            seen.add(wid)
            old = current.get(wid)
            if old is None:
                if user.get("role") != "admin":
                    refused.append({"key": WS_KEY, "code": "ws_admin_only", "workspace": wid})
                    continue
                self.db.x("INSERT INTO store_workspaces (id, name, owner_id, created_at, updated_at, project_ids, ord) VALUES (?,?,?,?,?,?,?)",
                          (wid, name or wid, user["id"], w.get("createdAt") if isinstance(w.get("createdAt"), str) else t, t, json.dumps(ids), order))
                continue
            if name == old["name"] and ids == _ids(old["project_ids"]):
                continue
            if not ws_writable(user, old):
                refused.append({"key": WS_KEY, "code": "ws_readonly", "workspace": wid})
                continue
            self.db.x("UPDATE store_workspaces SET name=?, project_ids=?, updated_at=? WHERE id=?", (name or old["name"], json.dumps(ids), t, wid))
        for wid, old in current.items():
            if wid in seen:
                continue
            # A workspace missing from the list is a delete only when the sender had it (`known`). A workspace made
            # elsewhere since the sender loaded (an approved request, another admin) is simply not in its list yet.
            if known is None or wid not in known:
                continue
            # Only an empty one, and only by someone who may change it.
            if not ws_writable(user, old) or wid == DEFAULT_WS_ID:
                refused.append({"key": WS_KEY, "code": "ws_readonly", "workspace": wid})
            elif _ids(old["project_ids"]):
                refused.append({"key": WS_KEY, "code": "ws_not_empty", "workspace": wid})
            else:
                self.db.x("DELETE FROM store_workspaces WHERE id=?", (wid,))
        active = reg.get("activeId")
        if isinstance(active, str) and self.db.one("SELECT id FROM store_workspaces WHERE id=?", (active,)):
            self.db.x("INSERT OR REPLACE INTO store_user_kv VALUES (?,?,?,?)", (user["id"], ACTIVE_KEY, active, t))
        return refused


def mount_store(app: FastAPI, db: DB, current, err) -> Store:
    store = Store(db)

    @app.get("/api/store")
    def store_read(request: Request):
        user = current(request)
        if not user:
            return err("auth", 401)
        return store.snapshot(user)

    @app.post("/api/store/ops")
    async def store_ops(request: Request):
        user = current(request)
        if not user:
            return err("auth", 401)
        try:
            data = await request.json()
        except Exception:
            data = {}
        ops = data.get("ops") if isinstance(data, dict) else None
        if not isinstance(ops, list) or len(ops) > MAX_OPS:
            return err("bad_op")
        refused = store.apply(user, ops)
        return {"ok": True, "refused": refused, "access": store.access(user)}

    return store
