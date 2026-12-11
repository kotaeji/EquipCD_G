"""Notification mail (sign-up requests, workspace requests).

Ported from Software Genome `genome_web/mailer.py`.

- One SMTP relay is enough. Standard library only (smtplib).
- Mail goes into `mail_queue` first and a background thread sends it, so a slow or dead mail server never blocks a page.
- A failure is retried after 1 and 5 minutes. After three failures the row stays as `failed` (admin settings → mail).
- With no SMTP host the row is kept as `skipped`. Admins still see the request under the bell.
"""
from __future__ import annotations

import json
import os
import smtplib
import ssl
import threading
import time
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

from .db import DB, now

RETRY_AFTER = [60, 300]  # seconds to wait after the first and second failure
MAX_TRIES = 3
TAG = "[Aurora Concept Designer] "
DEFAULTS = {"host": "", "port": 25, "security": "none", "user": "", "password": "", "sender": "aurora-cd@localhost",
            "admins": "", "base_url": ""}
SECURITY = ("none", "starttls", "ssl")

SCHEMA = """
CREATE TABLE IF NOT EXISTS mail_queue (
  id INTEGER PRIMARY KEY, to_addr TEXT, subject TEXT, body TEXT, status TEXT DEFAULT 'queued', tries INTEGER DEFAULT 0,
  error TEXT, created_at TEXT, sent_at TEXT);
"""


def _secret(v: str | None) -> str | None:
    """`env:NAME` reads the password from an environment variable, so it need not sit in the database."""
    return os.environ.get(v[4:]) if v and v.startswith("env:") else v


def smtp_send(c: dict, to: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = c.get("sender") or DEFAULTS["sender"]
    msg["To"] = to
    msg["Subject"] = subject
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain=(msg["From"].split("@")[-1] or "localhost"))
    msg.set_content(body)
    port = int(c.get("port") or 25)
    sec = c.get("security") or "none"
    if sec == "ssl":
        s = smtplib.SMTP_SSL(c["host"], port, timeout=20, context=ssl.create_default_context())
    else:
        s = smtplib.SMTP(c["host"], port, timeout=20)
    try:
        if sec == "starttls":
            s.starttls(context=ssl.create_default_context())
        if c.get("user"):
            s.login(c["user"], c.get("password") or "")
        s.send_message(msg)
    finally:
        try:
            s.quit()
        except Exception:  # noqa: BLE001
            pass


class Mailer:
    def __init__(self, db: DB, send=smtp_send):
        self.db = db
        self.send = send
        self._evt = threading.Event()
        self._thread: threading.Thread | None = None
        with db._lock:
            db.conn.executescript(SCHEMA)
            db.conn.commit()

    def config(self) -> dict:
        c = {**DEFAULTS, **self.db.setting_json("mail")}
        if c.get("security") not in SECURITY:
            c["security"] = "none"
        return c

    def save_config(self, c: dict) -> None:
        self.db.set_setting("mail", json.dumps({k: c.get(k, DEFAULTS[k]) for k in DEFAULTS}, ensure_ascii=False))

    def admin_addrs(self) -> list[str]:
        """Addresses from the mail settings plus the e-mail of every active admin account."""
        addrs = [a.strip() for a in (self.config().get("admins") or "").replace(";", ",").split(",") if a.strip()]
        for u in self.db.q("SELECT email FROM users WHERE role='admin' AND disabled=0 AND COALESCE(status,'active')='active' AND email LIKE '%@%'"):
            if u["email"] not in addrs:
                addrs.append(u["email"])
        return addrs

    def link(self, path: str) -> str:
        base = (self.config().get("base_url") or "").rstrip("/")
        return f"{base}{path}" if base else path

    def enqueue(self, to: list[str] | str, subject: str, body: str) -> int:
        to = [to] if isinstance(to, str) else to
        to = [t for t in dict.fromkeys(a.strip() for a in to if a) if t and "@" in t]
        status = "queued" if self.config().get("host") else "skipped"
        for a in to:
            self.db.x("INSERT INTO mail_queue (to_addr, subject, body, status, created_at) VALUES (?,?,?,?,?)",
                      (a, TAG + subject, body + "\n\n— Aurora Concept Designer", status, now()))
        if to and status == "queued":
            self.kick()
        return len(to)

    def send_now(self, to: str, subject: str, body: str) -> None:
        """Test mail: skips the queue so the admin sees the error at once."""
        c = self.config()
        if not c.get("host"):
            raise RuntimeError("SMTP 호스트가 비어 있습니다")
        c["password"] = _secret(c.get("password"))
        self.send(c, to, TAG + subject, body)

    def process_once(self) -> int:
        """Send what is due. Returns how many went out."""
        c = self.config()
        if not c.get("host"):
            return 0
        c["password"] = _secret(c.get("password"))
        sent = 0
        for m in self.db.q("SELECT * FROM mail_queue WHERE status='queued' ORDER BY id LIMIT 20"):
            if m["tries"]:
                wait = RETRY_AFTER[min(m["tries"], len(RETRY_AFTER)) - 1]
                last = datetime.fromisoformat(m.get("sent_at") or m["created_at"])
                if datetime.now() < last + timedelta(seconds=wait):
                    continue
            try:
                self.send(c, m["to_addr"], m["subject"], m["body"])
                self.db.x("UPDATE mail_queue SET status='sent', tries=tries+1, sent_at=?, error=NULL WHERE id=?", (now(), m["id"]))
                sent += 1
            except Exception as e:  # noqa: BLE001 — record any failure and move on to the next mail
                tries = m["tries"] + 1
                self.db.x("UPDATE mail_queue SET status=?, tries=?, error=?, sent_at=? WHERE id=?",
                          ("failed" if tries >= MAX_TRIES else "queued", tries, f"{type(e).__name__}: {e}"[:300], now(), m["id"]))
        return sent

    def recent(self, limit: int = 20) -> list[dict]:
        return self.db.q("SELECT id, to_addr, subject, status, tries, error, created_at, sent_at FROM mail_queue ORDER BY id DESC LIMIT ?", (limit,))

    # ── background sender ──
    def kick(self) -> None:
        if os.environ.get("AURORA_MAIL_THREAD", "on").strip().lower() in ("off", "0", "false", "no"):
            return
        if not (self._thread and self._thread.is_alive()):
            self._thread = threading.Thread(target=self._loop, name="aurora-mailer", daemon=True)
            self._thread.start()
        self._evt.set()

    def _loop(self) -> None:
        while True:
            self._evt.wait(30)
            self._evt.clear()
            try:
                self.process_once()
            except Exception:  # noqa: BLE001
                pass
            time.sleep(1)
