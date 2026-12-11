"""Feedback board: questions, requests and bugs, with hearts, a status an admin sets, and replies.

Follows Software Genome `genome_web/portal.py` (WEB-013). One heart per account per post. Admins get a mail for
a new post; the author gets one for a reply or a status change made by someone else.
"""
from __future__ import annotations

from fastapi import FastAPI, Request

from .db import DB, now
from .mailer import Mailer

STATUS = ["open", "review", "progress", "done", "hold", "rejected"]
STATUS_KO = {"open": "접수", "review": "검토 중", "progress": "진행 중", "done": "완료", "hold": "보류", "rejected": "반려"}
KIND_KO = {"question": "질문", "request": "요청", "bug": "버그"}
SORT = {"hearts": "f.hearts DESC, f.id DESC", "new": "f.id DESC", "comments": "f.comments DESC, f.id DESC"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS feedback_posts (
  id INTEGER PRIMARY KEY, kind TEXT DEFAULT 'request', title TEXT, body TEXT, user_id INTEGER, status TEXT DEFAULT 'open',
  hearts INTEGER DEFAULT 0, comments INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS feedback_hearts (post_id INTEGER, user_id INTEGER, created_at TEXT, PRIMARY KEY (post_id, user_id));
CREATE TABLE IF NOT EXISTS feedback_comments (
  id INTEGER PRIMARY KEY, post_id INTEGER, user_id INTEGER, body TEXT, kind TEXT DEFAULT 'comment', is_admin INTEGER DEFAULT 0, created_at TEXT);
"""


def mount_feedback(app: FastAPI, db: DB, current, err, mailer: Mailer) -> None:
    with db._lock:
        db.conn.executescript(SCHEMA)
        db.conn.commit()

    async def body(request: Request) -> dict:
        try:
            data = await request.json()
        except Exception:  # noqa: BLE001
            return {}
        return data if isinstance(data, dict) else {}

    def post_row(f: dict, uid: int) -> dict:
        return {"id": f["id"], "kind": f["kind"], "title": f["title"], "body": f["body"] or "", "status": f["status"],
                "hearts": f["hearts"] or 0, "comments": f["comments"] or 0, "createdAt": f["created_at"] or "", "updatedAt": f["updated_at"] or "",
                "user": f.get("username") or "", "userName": f.get("display_name") or f.get("username") or "",
                "mine": f["user_id"] == uid, "hearted": bool(f.get("hearted"))}

    def one(fid: int, uid: int) -> dict | None:
        return db.one("SELECT f.*, u.username, u.display_name, u.email, "
                      "EXISTS(SELECT 1 FROM feedback_hearts h WHERE h.post_id=f.id AND h.user_id=?) hearted "
                      "FROM feedback_posts f LEFT JOIN users u ON u.id=f.user_id WHERE f.id=?", (uid, fid))

    def recount(fid: int) -> None:
        db.x("UPDATE feedback_posts SET comments=(SELECT COUNT(*) FROM feedback_comments WHERE post_id=? AND kind='comment'), updated_at=? WHERE id=?",
             (fid, now(), fid))

    def notify_author(f: dict, actor: dict, subject: str, text: str) -> None:
        if f.get("email") and f["user_id"] != actor["id"]:
            mailer.enqueue(f["email"], subject, text + f"\n\n{mailer.link('/')} → 의견")

    @app.get("/api/feedback")
    def fb_list(request: Request, sort: str = "hearts", status: str = "", kind: str = "", mine: int = 0, q: str = ""):
        u = current(request)
        if not u:
            return err("auth", 401)
        where, args = [], [u["id"]]
        if status in STATUS:
            where.append("f.status=?"); args.append(status)
        if kind in KIND_KO:
            where.append("f.kind=?"); args.append(kind)
        if mine:
            where.append("f.user_id=?"); args.append(u["id"])
        if q.strip():
            where.append("(f.title LIKE ? OR f.body LIKE ?)"); args += [f"%{q.strip()}%"] * 2
        rows = db.q("SELECT f.*, u.username, u.display_name, "
                    "EXISTS(SELECT 1 FROM feedback_hearts h WHERE h.post_id=f.id AND h.user_id=?) hearted "
                    "FROM feedback_posts f LEFT JOIN users u ON u.id=f.user_id "
                    + ("WHERE " + " AND ".join(where) + " " if where else "") + "ORDER BY " + SORT.get(sort, SORT["hearts"]) + " LIMIT 300", tuple(args))
        counts = {r["status"]: r["n"] for r in db.q("SELECT status, COUNT(*) n FROM feedback_posts GROUP BY status")}
        return {"ok": True, "posts": [post_row(r, u["id"]) for r in rows], "counts": {s: counts.get(s, 0) for s in STATUS}}

    @app.post("/api/feedback")
    async def fb_new(request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        d = await body(request)
        title = " ".join(str(d.get("title") or "").split())[:200]
        text = str(d.get("body") or "").strip()[:8000]
        if not title:
            return err("bad_title")
        kind = d.get("kind") if d.get("kind") in KIND_KO else "request"
        t = now()
        fid = db.x("INSERT INTO feedback_posts (kind, title, body, user_id, created_at, updated_at) VALUES (?,?,?,?,?,?)", (kind, title, text, u["id"], t, t))
        mailer.enqueue(mailer.admin_addrs(), f"새 의견 [{KIND_KO[kind]}] {title}",
                       f"{u.get('display_name') or u['username']} ({u['username']}) 님이 의견 창구에 글을 올렸습니다.\n\n[{KIND_KO[kind]}] {title}\n\n{text[:2000]}\n\n"
                       f"보기 · 답글: {mailer.link('/')} → 의견")
        return {"ok": True, "post": post_row(one(fid, u["id"]), u["id"])}

    @app.get("/api/feedback/{fid}")
    def fb_item(fid: int, request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        f = one(fid, u["id"])
        if not f:
            return err("not_found", 404)
        comments = db.q("SELECT c.*, u.username, u.display_name FROM feedback_comments c LEFT JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.id", (fid,))
        hearters = db.q("SELECT u.username FROM feedback_hearts h LEFT JOIN users u ON u.id=h.user_id WHERE h.post_id=? ORDER BY h.created_at", (fid,))
        return {"ok": True, "post": post_row(f, u["id"]),
                "comments": [{"id": c["id"], "body": c["body"] or "", "kind": c["kind"], "isAdmin": bool(c["is_admin"]), "createdAt": c["created_at"] or "",
                              "user": c.get("username") or "", "userName": c.get("display_name") or c.get("username") or ""} for c in comments],
                "hearters": [h["username"] for h in hearters if h.get("username")]}

    @app.post("/api/feedback/{fid}/heart")
    def fb_heart(fid: int, request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        if not db.one("SELECT id FROM feedback_posts WHERE id=?", (fid,)):
            return err("not_found", 404)
        on = not db.one("SELECT 1 x FROM feedback_hearts WHERE post_id=? AND user_id=?", (fid, u["id"]))
        if on:
            db.x("INSERT OR IGNORE INTO feedback_hearts VALUES (?,?,?)", (fid, u["id"], now()))
        else:
            db.x("DELETE FROM feedback_hearts WHERE post_id=? AND user_id=?", (fid, u["id"]))
        n = db.one("SELECT COUNT(*) n FROM feedback_hearts WHERE post_id=?", (fid,))["n"]
        db.x("UPDATE feedback_posts SET hearts=? WHERE id=?", (n, fid))
        return {"ok": True, "on": on, "hearts": n}

    @app.post("/api/feedback/{fid}/comment")
    async def fb_comment(fid: int, request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        f = one(fid, u["id"])
        if not f:
            return err("not_found", 404)
        text = str((await body(request)).get("body") or "").strip()[:8000]
        if not text:
            return err("bad_body")
        db.x("INSERT INTO feedback_comments (post_id, user_id, body, kind, is_admin, created_at) VALUES (?,?,?,?,?,?)",
             (fid, u["id"], text, "comment", 1 if u.get("role") == "admin" else 0, now()))
        recount(fid)
        notify_author(f, u, f"답글 — {f['title']}", f"{u.get('display_name') or u['username']} 님이 답글을 달았습니다.\n\n{text[:2000]}")
        return {"ok": True}

    @app.post("/api/feedback/{fid}/status")
    async def fb_status(fid: int, request: Request):
        u = current(request)
        if not u or u.get("role") != "admin":
            return err("admin", 403)
        f = one(fid, u["id"])
        if not f:
            return err("not_found", 404)
        d = await body(request)
        status, note = d.get("status"), str(d.get("note") or "").strip()[:2000]
        if status not in STATUS:
            return err("bad_status")
        if status == f["status"]:
            return {"ok": True, "status": status}
        line = f"상태: {STATUS_KO[f['status']]} → {STATUS_KO[status]}" + (f"\n\n{note}" if note else "")
        db.x("INSERT INTO feedback_comments (post_id, user_id, body, kind, is_admin, created_at) VALUES (?,?,?,?,?,?)", (fid, u["id"], line, "status", 1, now()))
        db.x("UPDATE feedback_posts SET status=? WHERE id=?", (status, fid))
        recount(fid)
        notify_author(f, u, f"[{STATUS_KO[status]}] {f['title']}", line)
        return {"ok": True, "status": status}

    @app.post("/api/feedback/{fid}/delete")
    def fb_delete(fid: int, request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        f = db.one("SELECT user_id FROM feedback_posts WHERE id=?", (fid,))
        if not f:
            return err("not_found", 404)
        if f["user_id"] != u["id"] and u.get("role") != "admin":
            return err("not_yours", 403)
        for table in ("feedback_hearts", "feedback_comments"):
            db.x(f"DELETE FROM {table} WHERE post_id=?", (fid,))
        db.x("DELETE FROM feedback_posts WHERE id=?", (fid,))
        return {"ok": True}
