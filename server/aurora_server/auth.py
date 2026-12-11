"""Accounts and sessions.

Ported from Software Genome `genome_web/auth.py`.

- Accounts live in `users`, sessions in `sessions`. The cookie holds a random token; the DB keeps only its hash.
- Passwords: PBKDF2-SHA256 from the standard library, so a closed network and Windows both work.
- With no account yet, the first visitor creates the admin account.
- `AURORA_AUTH=off` turns sign-in off for a single-user PC or a test.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import time
from datetime import datetime, timedelta

from .db import DB, now

COOKIE = "aurora_session"
ITER = 200_000
SESSION_DAYS_REMEMBER = 14
SESSION_HOURS = 12

USERNAME_RE = re.compile(r"^[\w.@-]{2,40}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Message codes. The screen owns the wording (Korean and English).
BAD_LOGIN = "bad_login"
LOCKED = "locked"
PENDING = "pending"
REJECTED = "rejected"


def enabled() -> bool:
    return os.environ.get("AURORA_AUTH", "on").strip().lower() not in ("off", "0", "false", "no")


def hash_pw(pw: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), bytes.fromhex(salt), ITER)
    return f"pbkdf2_sha256${ITER}${salt}${dk.hex()}"


def check_pw(pw: str, stored: str | None) -> bool:
    try:
        algo, it, salt, h = (stored or "").split("$")
        dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), bytes.fromhex(salt), int(it))
        return algo == "pbkdf2_sha256" and hmac.compare_digest(dk.hex(), h)
    except (ValueError, TypeError):
        return False


def email_allowed(email: str, domains: str) -> bool:
    """An empty domain list (comma separated) allows every address."""
    allowed = [d.strip().lstrip("@").lower() for d in (domains or "").replace(";", ",").split(",") if d.strip()]
    return not allowed or email.strip().lower().rsplit("@", 1)[-1] in allowed


def pw_too_short(pw: str) -> bool:
    return len(pw or "") < 8


def _th(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


PUBLIC_USER_COLS = "id, username, display_name, role, disabled, email, team, lang, status, appearance"


class Auth:
    def __init__(self, db: DB):
        self.db = db
        self._fails: dict[str, list[float]] = {}

    # ── accounts ──
    def user_count(self) -> int:
        return self.db.one("SELECT COUNT(*) n FROM users")["n"]

    def username_taken(self, username: str) -> bool:
        return self.db.one("SELECT id FROM users WHERE username=?", (username.strip(),)) is not None

    def create_user(self, username: str, pw: str, role: str = "user", display_name: str = "", email: str = "",
                    team: str = "", status: str = "active") -> int:
        return self.db.x(
            "INSERT INTO users (username, display_name, pw_hash, role, created_at, email, team, status) VALUES (?,?,?,?,?,?,?,?)",
            (username.strip(), display_name.strip() or username.strip(), hash_pw(pw), role, now(),
             (email or "").strip() or None, (team or "").strip() or None, status))

    def set_password(self, uid: int, pw: str, keep_token: str | None = None) -> None:
        """Change the password and sign out every other session."""
        self.db.x("UPDATE users SET pw_hash=? WHERE id=?", (hash_pw(pw), uid))
        if keep_token:
            self.db.x("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", (uid, _th(keep_token)))
        else:
            self.db.x("DELETE FROM sessions WHERE user_id=?", (uid,))

    def password_ok(self, uid: int, pw: str) -> bool:
        row = self.db.one("SELECT pw_hash FROM users WHERE id=?", (uid,))
        return bool(row) and check_pw(pw, row["pw_hash"])

    # ── sign-in ──
    def locked(self, key: str) -> int:
        """Five wrong tries within five minutes block the next try for a short while. Returns seconds left."""
        now_ = time.time()
        fails = [t for t in self._fails.get(key, []) if now_ - t < 300]
        self._fails[key] = fails
        return int(30 - (now_ - fails[-1])) if len(fails) >= 5 and now_ - fails[-1] < 30 else 0

    def login(self, username: str, pw: str, remember: bool, user_agent: str = ""):
        """Success: (cookie token, max_age or None, None). Failure: (None, None, {code, wait?})."""
        key = (username or "").strip().lower()
        wait = self.locked(key)
        if wait:
            return None, None, {"code": LOCKED, "wait": wait}
        u = self.db.one("SELECT * FROM users WHERE username=? AND disabled=0", ((username or "").strip(),))
        if not u or not check_pw(pw or "", u["pw_hash"]):
            self._fails.setdefault(key, []).append(time.time())
            return None, None, {"code": BAD_LOGIN}
        self._fails.pop(key, None)
        status = u.get("status") or "active"
        if status == "pending":
            return None, None, {"code": PENDING}
        if status == "rejected":
            return None, None, {"code": REJECTED}
        token = secrets.token_urlsafe(32)
        exp = datetime.now() + (timedelta(days=SESSION_DAYS_REMEMBER) if remember else timedelta(hours=SESSION_HOURS))
        self.db.x("INSERT INTO sessions VALUES (?,?,?,?,?)",
                  (_th(token), u["id"], now(), exp.isoformat(timespec="seconds"), (user_agent or "")[:200]))
        self.db.x("UPDATE users SET last_login=? WHERE id=?", (now(), u["id"]))
        self.db.x("DELETE FROM sessions WHERE expires_at < ?", (datetime.now().isoformat(timespec="seconds"),))
        return token, (SESSION_DAYS_REMEMBER * 86400 if remember else None), None

    def logout(self, token: str | None) -> None:
        if token:
            self.db.x("DELETE FROM sessions WHERE token_hash=?", (_th(token),))

    def user_for(self, token: str | None) -> dict | None:
        if not token:
            return None
        s = self.db.one("SELECT * FROM sessions WHERE token_hash=?", (_th(token),))
        if not s or s["expires_at"] < datetime.now().isoformat(timespec="seconds"):
            return None
        u = self.db.one(f"SELECT {PUBLIC_USER_COLS} FROM users WHERE id=?", (s["user_id"],))
        return u if u and not u["disabled"] and (u.get("status") or "active") == "active" else None
