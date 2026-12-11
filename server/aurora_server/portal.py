"""Workspace requests, workspace owners, mail settings and the status numbers.

Follows Software Genome `genome_web/portal.py`: a user asks for a workspace, an admin approves it and the
requester becomes its owner. Admins are told by mail and under the bell.
"""
from __future__ import annotations

import json
import secrets

from fastapi import FastAPI, Request

from .db import DB, now
from .mailer import DEFAULTS as MAIL_DEFAULTS
from .mailer import SECURITY, Mailer
from .store import ID_RE

SCHEMA = """
CREATE TABLE IF NOT EXISTS workspace_requests (
  id INTEGER PRIMARY KEY, name TEXT, purpose TEXT, user_id INTEGER, status TEXT DEFAULT 'pending', note TEXT,
  workspace_id TEXT, created_at TEXT, decided_at TEXT, decided_by INTEGER);
"""
MASK = "********"


def mount_portal(app: FastAPI, db: DB, current, err, mailer: Mailer) -> None:
    with db._lock:
        db.conn.executescript(SCHEMA)
        db.conn.commit()

    async def body(request: Request) -> dict:
        try:
            data = await request.json()
        except Exception:  # noqa: BLE001
            return {}
        return data if isinstance(data, dict) else {}

    def admin(request: Request) -> dict | None:
        u = current(request)
        return u if u and u.get("role") == "admin" else None

    def request_row(r: dict) -> dict:
        return {"id": r["id"], "name": r["name"], "purpose": r["purpose"] or "", "status": r["status"], "note": r["note"] or "",
                "workspaceId": r["workspace_id"] or "", "createdAt": r["created_at"] or "", "decidedAt": r["decided_at"] or "",
                "user": r.get("username") or "", "userName": r.get("display_name") or r.get("username") or ""}

    def ws_name_taken(name: str) -> bool:
        return db.one("SELECT id FROM store_workspaces WHERE name=? COLLATE NOCASE", (name,)) is not None

    # ── workspace requests ──
    @app.get("/api/workspaces/requests")
    def requests_list(request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        sql = ("SELECT r.*, u.username, u.display_name FROM workspace_requests r LEFT JOIN users u ON u.id=r.user_id "
               + ("" if u.get("role") == "admin" else "WHERE r.user_id=? ") + "ORDER BY (r.status='pending') DESC, r.id DESC LIMIT 100")
        rows = db.q(sql, () if u.get("role") == "admin" else (u["id"],))
        return {"ok": True, "requests": [request_row(r) for r in rows]}

    @app.post("/api/workspaces/requests")
    async def requests_create(request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        d = await body(request)
        name = " ".join(str(d.get("name") or "").split())[:80]
        purpose = str(d.get("purpose") or "").strip()[:500]
        if not name:
            return err("bad_name")
        if ws_name_taken(name):
            return err("name_taken", 409)
        if db.one("SELECT id FROM workspace_requests WHERE user_id=? AND status='pending' AND name=? COLLATE NOCASE", (u["id"], name)):
            return err("already_requested", 409)
        rid = db.x("INSERT INTO workspace_requests (name, purpose, user_id, created_at) VALUES (?,?,?,?)", (name, purpose, u["id"], now()))
        mailer.enqueue(mailer.admin_addrs(), f"Workspace 요청 — {name}",
                       f"{u.get('display_name') or u['username']} ({u['username']}) 님이 Workspace 「{name}」을(를) 요청했습니다.\n\n"
                       f"용도: {purpose or '(적지 않음)'}\n\n승인 · 거절: {mailer.link('/')} → 관리자 설정 → Workspace 요청")
        row = db.one("SELECT r.*, u.username, u.display_name FROM workspace_requests r LEFT JOIN users u ON u.id=r.user_id WHERE r.id=?", (rid,))
        return {"ok": True, "request": request_row(row)}

    @app.post("/api/admin/workspaces/requests/{rid}")
    async def requests_decide(rid: int, request: Request):
        me = admin(request)
        if not me:
            return err("admin", 403)
        r = db.one("SELECT r.*, u.username, u.display_name, u.email FROM workspace_requests r LEFT JOIN users u ON u.id=r.user_id WHERE r.id=?", (rid,))
        if not r:
            return err("not_found", 404)
        if r["status"] != "pending":
            return err("already_decided", 409)
        d = await body(request)
        decision = d.get("decision")
        note = str(d.get("note") or "").strip()[:500]
        if decision not in ("approve", "reject"):
            return err("bad_decision")
        ws_id = None
        if decision == "approve":
            name = " ".join(str(d.get("name") or r["name"]).split())[:80]
            if not name:
                return err("bad_name")
            if ws_name_taken(name):
                return err("name_taken", 409)
            ws_id = f"ws-{secrets.token_hex(6)}"
            order = db.one("SELECT COALESCE(MAX(ord), 0) + 1 n FROM store_workspaces")["n"]
            t = now()
            db.x("INSERT INTO store_workspaces (id, name, owner_id, created_at, updated_at, project_ids, ord) VALUES (?,?,?,?,?,?,?)",
                 (ws_id, name, r["user_id"], t, t, "[]", order))
            db.x("UPDATE workspace_requests SET name=? WHERE id=?", (name, rid))
        db.x("UPDATE workspace_requests SET status=?, note=?, workspace_id=?, decided_at=?, decided_by=? WHERE id=?",
             ("approved" if decision == "approve" else "rejected", note, ws_id, now(), me["id"], rid))
        if r.get("email"):
            word = "승인되었습니다" if decision == "approve" else "승인되지 않았습니다"
            mailer.enqueue(r["email"], f"Workspace 요청 결과 — {r['name']}",
                           f"요청하신 Workspace 「{r['name']}」이(가) {word}.\n" + (f"\n관리자 메모: {note}\n" if note else "")
                           + (f"\n다시 로그인하면 사이드바의 Workspace 메뉴에 나옵니다: {mailer.link('/')}" if decision == "approve" else ""))
        row = db.one("SELECT r.*, u.username, u.display_name FROM workspace_requests r LEFT JOIN users u ON u.id=r.user_id WHERE r.id=?", (rid,))
        return {"ok": True, "request": request_row(row)}

    @app.post("/api/admin/workspaces/{wid}/owner")
    async def owner_change(wid: str, request: Request):
        if not admin(request):
            return err("admin", 403)
        if not ID_RE.match(wid) or not db.one("SELECT id FROM store_workspaces WHERE id=?", (wid,)):
            return err("not_found", 404)
        d = await body(request)
        username = str(d.get("username") or "").strip()
        owner_id = None
        if username:
            owner = db.one("SELECT id FROM users WHERE username=? AND disabled=0 AND COALESCE(status,'active')='active'", (username,))
            if not owner:
                return err("no_user", 404)
            owner_id = owner["id"]
        db.x("UPDATE store_workspaces SET owner_id=?, updated_at=? WHERE id=?", (owner_id, now(), wid))
        return {"ok": True, "owner": username}

    # ── mail ──
    def mail_public() -> dict:
        c = mailer.config()
        return {"host": c["host"], "port": int(c["port"] or 25), "security": c["security"], "user": c["user"],
                "password": MASK if c.get("password") and not str(c["password"]).startswith("env:") else (c.get("password") or ""),
                "sender": c["sender"], "admins": c["admins"], "baseUrl": c["base_url"]}

    def mail_rows() -> list[dict]:
        return [{"id": m["id"], "to": m["to_addr"], "subject": m["subject"], "status": m["status"], "tries": m["tries"],
                 "error": m["error"] or "", "createdAt": m["created_at"] or "", "sentAt": m["sent_at"] or ""} for m in mailer.recent()]

    @app.get("/api/admin/mail")
    def mail_read(request: Request):
        if not admin(request):
            return err("admin", 403)
        return {"ok": True, "mail": mail_public(), "recent": mail_rows(), "admins": mailer.admin_addrs()}

    @app.post("/api/admin/mail")
    async def mail_save(request: Request):
        if not admin(request):
            return err("admin", 403)
        d = await body(request)
        old = mailer.config()
        try:
            port = int(d.get("port") or 25)
        except (TypeError, ValueError):
            return err("bad_port")
        if not 1 <= port <= 65535:
            return err("bad_port")
        security = d.get("security") if d.get("security") in SECURITY else "none"
        password = str(d.get("password") or "")
        mailer.save_config({
            "host": str(d.get("host") or "").strip()[:200], "port": port, "security": security,
            "user": str(d.get("user") or "").strip()[:200],
            # The form shows a mask in place of a stored password. The mask coming back means "keep it".
            "password": old.get("password", "") if password == MASK else password[:200],
            "sender": str(d.get("sender") or "").strip()[:200] or MAIL_DEFAULTS["sender"],
            "admins": str(d.get("admins") or "").strip()[:500], "base_url": str(d.get("baseUrl") or "").strip()[:300]})
        return {"ok": True, "mail": mail_public()}

    @app.post("/api/admin/mail/test")
    async def mail_test(request: Request):
        me = admin(request)
        if not me:
            return err("admin", 403)
        d = await body(request)
        to = str(d.get("to") or me.get("email") or "").strip()
        if "@" not in to:
            return err("bad_email")
        try:
            mailer.send_now(to, "테스트 메일", "Aurora Concept Designer 메일 설정 시험입니다. 이 메일이 보이면 설정이 맞습니다.")
        except Exception as e:  # noqa: BLE001 — the admin needs the reason, whatever it is
            return err("mail_failed", 502, detail=f"{type(e).__name__}: {e}"[:300])
        return {"ok": True, "to": to}

    # ── status ──
    @app.get("/api/status")
    def status(request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        n = lambda sql: db.one(sql)["n"]  # noqa: E731
        out = {"ok": True, "workspaces": n("SELECT COUNT(*) n FROM store_workspaces"), "projects": n("SELECT COUNT(*) n FROM store_projects"),
               "users": n("SELECT COUNT(*) n FROM users WHERE disabled=0 AND COALESCE(status,'active')='active'"),
               "recent": [{"id": r["id"], "name": r["name"] or r["id"], "savedAt": r["saved_at"] or "", "by": r["username"] or ""}
                          for r in db.q("SELECT p.id, p.name, p.saved_at, u.username FROM store_projects p LEFT JOIN users u ON u.id=p.saved_by "
                                        "ORDER BY p.saved_at DESC, p.id LIMIT 8")],
               "byWorkspace": [{"id": w["id"], "name": w["name"], "owner": w["owner"] or "", "projects": len(json.loads(w["project_ids"] or "[]"))}
                               for w in db.q("SELECT w.id, w.name, w.project_ids, u.username owner FROM store_workspaces w "
                                             "LEFT JOIN users u ON u.id=w.owner_id ORDER BY w.ord, w.created_at, w.id")]}
        if u.get("role") == "admin":
            out["pendingSignups"] = n("SELECT COUNT(*) n FROM users WHERE status='pending' AND disabled=0")
            out["pendingRequests"] = n("SELECT COUNT(*) n FROM workspace_requests WHERE status='pending'")
        return out
