"""Aurora Concept Designer server: accounts over a JSON API, and the built web app as one HTML file.

The screen is the React app. This server never renders pages; it answers `/api/*` and serves the build.
Sign-up, approval and sessions follow Software Genome (`genome_web`).
"""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse

from . import auth as authmod
from .auth import Auth
from .db import DB
from .feedback import mount_feedback
from .mailer import Mailer
from .portal import mount_portal
from .store import mount_store

VERSION = "0.1.0"
REPO = Path(__file__).resolve().parents[2]
CSRF_HEADER = "x-aurora-request"
WRITE_METHODS = ("POST", "PUT", "PATCH", "DELETE")
SIGNUP_MODES = ("approval", "open", "closed")


def web_file() -> Path | None:
    """The single-file build to serve. `AURORA_WEB` wins, then a fresh `dist/`, then the committed release."""
    env = os.environ.get("AURORA_WEB", "").strip()
    candidates = [Path(env)] if env else []
    candidates += [REPO / "dist" / "index.html", REPO / "release" / "equipment-concept-designer.html"]
    return next((p for p in candidates if p.is_file()), None)


def public_user(u: dict | None) -> dict | None:
    if not u:
        return None
    return {"id": u["id"], "username": u["username"], "displayName": u.get("display_name") or u["username"],
            "role": u.get("role") or "user", "email": u.get("email") or "", "team": u.get("team") or "",
            "lang": u.get("lang") or ""}


def err(code: str, status: int = 400, **extra) -> JSONResponse:
    return JSONResponse({"ok": False, "error": code, **extra}, status_code=status)


def create_app(db_path: Path | str | None = None) -> FastAPI:
    path = db_path if db_path is not None else os.environ.get("AURORA_DATA", "").strip() or REPO / "server" / "data" / "aurora.db"
    db = DB(path)
    auth = Auth(db)
    app = FastAPI(title="Aurora Concept Designer", version=VERSION, docs_url=None, redoc_url=None, openapi_url=None)
    mailer = Mailer(db)
    app.state.db = db
    app.state.auth = auth
    app.state.mailer = mailer

    def signup_setting() -> dict:
        s = db.setting_json("signup")
        mode = s.get("mode") if s.get("mode") in SIGNUP_MODES else "approval"
        return {"mode": mode, "domains": str(s.get("domains") or "")}

    def current(request: Request) -> dict | None:
        return auth.user_for(request.cookies.get(authmod.COOKIE))

    def set_cookie(resp: JSONResponse, token: str, max_age: int | None, request: Request) -> None:
        resp.set_cookie(authmod.COOKIE, token, max_age=max_age, httponly=True, samesite="lax",
                        secure=request.url.scheme == "https", path="/")

    async def body(request: Request) -> dict:
        try:
            data = await request.json()
        except Exception:
            return {}
        return data if isinstance(data, dict) else {}

    @app.middleware("http")
    async def guard(request: Request, call_next):
        p = request.url.path
        if p.startswith("/api/") and request.method in WRITE_METHODS and request.headers.get(CSRF_HEADER) != "1":
            # A page on another site cannot add this header without a CORS preflight, which this server never grants.
            return err("csrf", 403)
        resp = await call_next(request)
        if p.startswith("/api/"):
            resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.get("/healthz")
    def healthz():
        return PlainTextResponse("ok")

    @app.get("/api/session")
    def session(request: Request):
        on = authmod.enabled()
        return {"ok": True, "server": True, "version": VERSION, "authOn": on,
                "setupNeeded": on and auth.user_count() == 0, "signupMode": signup_setting()["mode"],
                "user": public_user(current(request)) if on else None}

    @app.post("/api/setup")
    async def setup(request: Request):
        if auth.user_count() > 0:
            return err("setup_done", 409)
        d = await body(request)
        username, pw = str(d.get("username") or "").strip(), str(d.get("password") or "")
        if not authmod.USERNAME_RE.match(username):
            return err("bad_username")
        if authmod.pw_too_short(pw):
            return err("short_password")
        email = str(d.get("email") or "").strip()
        if email and not authmod.EMAIL_RE.match(email):
            return err("bad_email")
        auth.create_user(username, pw, role="admin", display_name=str(d.get("displayName") or ""), email=email)
        token, max_age, _ = auth.login(username, pw, False, request.headers.get("user-agent", ""))
        resp = JSONResponse({"ok": True, "user": public_user(auth.user_for(token))})
        set_cookie(resp, token, max_age, request)
        return resp

    @app.post("/api/login")
    async def login(request: Request):
        d = await body(request)
        token, max_age, problem = auth.login(str(d.get("username") or ""), str(d.get("password") or ""),
                                             bool(d.get("remember")), request.headers.get("user-agent", ""))
        if problem:
            return err(problem["code"], 429 if problem["code"] == authmod.LOCKED else 401,
                       **({"wait": problem["wait"]} if "wait" in problem else {}))
        resp = JSONResponse({"ok": True, "user": public_user(auth.user_for(token))})
        set_cookie(resp, token, max_age, request)
        return resp

    @app.post("/api/logout")
    def logout(request: Request):
        auth.logout(request.cookies.get(authmod.COOKIE))
        resp = JSONResponse({"ok": True})
        resp.delete_cookie(authmod.COOKIE, path="/")
        return resp

    @app.post("/api/signup")
    async def signup(request: Request):
        setting = signup_setting()
        if setting["mode"] == "closed":
            return err("signup_closed", 403)
        if auth.user_count() == 0:
            return err("setup_needed", 409)
        d = await body(request)
        username, pw = str(d.get("username") or "").strip(), str(d.get("password") or "")
        email = str(d.get("email") or "").strip()
        if not authmod.USERNAME_RE.match(username):
            return err("bad_username")
        if authmod.pw_too_short(pw):
            return err("short_password")
        if not authmod.EMAIL_RE.match(email):
            return err("bad_email")
        if not authmod.email_allowed(email, setting["domains"]):
            return err("email_domain")
        if auth.username_taken(username):
            return err("username_taken", 409)
        status = "active" if setting["mode"] == "open" else "pending"
        auth.create_user(username, pw, display_name=str(d.get("displayName") or ""), email=email,
                         team=str(d.get("team") or ""), status=status)
        if status == "pending":
            mailer.enqueue(mailer.admin_addrs(), f"가입 신청 — {username}",
                           f"{str(d.get('displayName') or username)} ({username}, {email}) 님이 가입을 신청했습니다.\n\n"
                           f"승인 · 거절: {mailer.link('/')} → 관리자 설정 → 사용자")
        return {"ok": True, "status": status}

    # ── my account ──
    @app.get("/api/account")
    def account(request: Request):
        u = current(request)
        return {"ok": True, "user": public_user(u)} if u else err("auth", 401)

    @app.post("/api/account")
    async def account_save(request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        d = await body(request)
        email = str(d.get("email") or "").strip()
        if email and not authmod.EMAIL_RE.match(email):
            return err("bad_email")
        lang = str(d.get("lang") or "").strip()
        db.x("UPDATE users SET display_name=?, email=?, team=?, lang=? WHERE id=?",
             (str(d.get("displayName") or "").strip()[:60] or u["username"], email or None,
              str(d.get("team") or "").strip()[:60] or None, lang if lang in ("ko", "en") else None, u["id"]))
        return {"ok": True, "user": public_user(current(request))}

    @app.post("/api/account/password")
    async def account_password(request: Request):
        u = current(request)
        if not u:
            return err("auth", 401)
        d = await body(request)
        if not auth.password_ok(u["id"], str(d.get("current") or "")):
            return err("bad_password", 403)
        if authmod.pw_too_short(str(d.get("next") or "")):
            return err("short_password")
        auth.set_password(u["id"], str(d.get("next")), keep_token=request.cookies.get(authmod.COOKIE))
        return {"ok": True}

    # ── admin: users and sign-up ──
    def admin(request: Request) -> dict | None:
        u = current(request)
        return u if u and u.get("role") == "admin" else None

    def admin_user(u: dict) -> dict:
        return {**public_user(u), "status": u.get("status") or "active", "disabled": bool(u.get("disabled")),
                "createdAt": u.get("created_at") or "", "lastLogin": u.get("last_login") or ""}

    @app.get("/api/admin/users")
    def admin_users(request: Request):
        if not admin(request):
            return err("admin", 403)
        rows = db.q("SELECT * FROM users ORDER BY (status='pending') DESC, id")
        return {"ok": True, "users": [admin_user(r) for r in rows], "signup": signup_setting()}

    @app.get("/api/admin/todo")
    def admin_todo(request: Request):
        """What waits for an admin decision. The title-bar bell shows the numbers."""
        if not admin(request):
            return err("admin", 403)
        return {"ok": True, "signup": db.one("SELECT COUNT(*) n FROM users WHERE status='pending' AND disabled=0")["n"],
                "workspaces": db.one("SELECT COUNT(*) n FROM workspace_requests WHERE status='pending'")["n"],
                "feedback": db.one("SELECT COUNT(*) n FROM feedback_posts WHERE status='open'")["n"]}

    @app.post("/api/admin/users/{uid}")
    async def admin_user_save(uid: int, request: Request):
        me = admin(request)
        if not me:
            return err("admin", 403)
        target = db.one("SELECT * FROM users WHERE id=?", (uid,))
        if not target:
            return err("not_found", 404)
        d = await body(request)
        status = d.get("status")
        if status is not None:
            if status not in ("active", "rejected"):
                return err("bad_status")
            if uid == me["id"]:
                return err("self", 409)
            db.x("UPDATE users SET status=? WHERE id=?", (status, uid))
            if status == "rejected":
                db.x("DELETE FROM sessions WHERE user_id=?", (uid,))
            if target.get("email") and (target.get("status") or "active") != status:
                word = "승인되었습니다. 이제 로그인할 수 있습니다" if status == "active" else "승인되지 않았습니다"
                mailer.enqueue(target["email"], "가입 신청 결과", f"{target['username']} 계정의 가입이 {word}.\n\n{mailer.link('/')}")
        role = d.get("role")
        if role is not None:
            if role not in ("admin", "user"):
                return err("bad_role")
            if uid == me["id"]:
                return err("self", 409)
            db.x("UPDATE users SET role=? WHERE id=?", (role, uid))
        if "disabled" in d:
            if uid == me["id"]:
                return err("self", 409)
            db.x("UPDATE users SET disabled=? WHERE id=?", (1 if d.get("disabled") else 0, uid))
            if d.get("disabled"):
                db.x("DELETE FROM sessions WHERE user_id=?", (uid,))
        if d.get("password") is not None:
            if authmod.pw_too_short(str(d.get("password"))):
                return err("short_password")
            auth.set_password(uid, str(d.get("password")), keep_token=request.cookies.get(authmod.COOKIE) if uid == me["id"] else None)
        return {"ok": True, "user": admin_user(db.one("SELECT * FROM users WHERE id=?", (uid,)))}

    @app.post("/api/admin/signup")
    async def admin_signup(request: Request):
        if not admin(request):
            return err("admin", 403)
        d = await body(request)
        mode = d.get("mode")
        if mode not in SIGNUP_MODES:
            return err("bad_mode")
        import json
        db.set_setting("signup", json.dumps({"mode": mode, "domains": str(d.get("domains") or "").strip()[:500]}, ensure_ascii=False))
        return {"ok": True, "signup": signup_setting()}

    app.state.store = mount_store(app, db, current, err)
    mount_portal(app, db, current, err, mailer)
    mount_feedback(app, db, current, err, mailer)

    @app.get("/api/{rest:path}")
    def api_missing(rest: str):
        return err("not_found", 404)

    @app.get("/{rest:path}")
    def web(rest: str):
        f = web_file()
        if not f:
            return PlainTextResponse("Web build not found. Run `npm run build` first.", status_code=503)
        return FileResponse(f, media_type="text/html; charset=utf-8", headers={"Cache-Control": "no-cache"})

    return app
