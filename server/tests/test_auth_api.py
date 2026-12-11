"""Accounts, sign-up, approval and sessions over the JSON API. No mocks: a real SQLite file per test."""
import pytest
from fastapi.testclient import TestClient

from aurora_server.app import create_app

H = {"x-aurora-request": "1"}
ADMIN = {"username": "admin", "password": "adminpass1", "displayName": "관리자"}
KIM = {"username": "kim", "password": "password1", "email": "kim@example.com", "displayName": "Kim"}


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(tmp_path / "t.db"))


def other(client):
    return TestClient(client.app)


def setup_admin(client):
    assert client.post("/api/setup", json=ADMIN, headers=H).status_code == 200


def login(c, username, password, **more):
    return c.post("/api/login", json={"username": username, "password": password, **more}, headers=H)


def signup(c, **over):
    return c.post("/api/signup", json={**KIM, **over}, headers=H)


def uid(admin_client, username):
    users = admin_client.get("/api/admin/users").json()["users"]
    return next(u["id"] for u in users if u["username"] == username)


def test_session_before_setup(client):
    d = client.get("/api/session").json()
    assert (d["server"], d["authOn"], d["setupNeeded"], d["user"], d["signupMode"]) == (True, True, True, None, "approval")


def test_setup_creates_admin_and_signs_in(client):
    r = client.post("/api/setup", json=ADMIN, headers=H)
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "admin"
    assert r.json()["user"]["displayName"] == "관리자"
    s = client.get("/api/session").json()
    assert s["setupNeeded"] is False
    assert s["user"]["username"] == "admin"
    again = client.post("/api/setup", json=ADMIN, headers=H)
    assert (again.status_code, again.json()["error"]) == (409, "setup_done")


@pytest.mark.parametrize("body,code", [
    ({"username": "a", "password": "longpass1"}, "bad_username"),
    ({"username": "valid", "password": "short"}, "short_password"),
    ({"username": "valid", "password": "longpass1", "email": "x"}, "bad_email"),
])
def test_setup_validation(client, body, code):
    r = client.post("/api/setup", json=body, headers=H)
    assert (r.status_code, r.json()["error"]) == (400, code)
    assert client.get("/api/session").json()["setupNeeded"] is True


def test_write_without_header_is_refused(client):
    setup_admin(client)
    r = other(client).post("/api/login", json={"username": "admin", "password": "adminpass1"})
    assert (r.status_code, r.json()["error"]) == (403, "csrf")


def test_login_and_logout(client):
    setup_admin(client)
    c = other(client)
    bad = login(c, "admin", "wrong")
    assert (bad.status_code, bad.json()["error"]) == (401, "bad_login")
    assert c.get("/api/session").json()["user"] is None
    assert login(c, "ADMIN", "adminpass1").status_code == 200  # the id ignores letter case
    assert c.get("/api/session").json()["user"]["username"] == "admin"
    assert c.post("/api/logout", headers=H).status_code == 200
    assert c.get("/api/session").json()["user"] is None


def test_session_cookie_is_http_only(client):
    setup_admin(client)
    r = login(other(client), "admin", "adminpass1", remember=True)
    cookie = r.headers["set-cookie"].lower()
    assert "aurora_session=" in cookie and "httponly" in cookie and "samesite=lax" in cookie and "max-age=1209600" in cookie


def test_lockout_after_five_wrong_tries(client):
    setup_admin(client)
    c = other(client)
    for _ in range(5):
        assert login(c, "admin", "wrong").status_code == 401
    r = login(c, "admin", "adminpass1")
    assert (r.status_code, r.json()["error"]) == (429, "locked")
    assert isinstance(r.json()["wait"], int) and r.json()["wait"] > 0


def test_signup_waits_for_approval(client):
    setup_admin(client)
    kim = other(client)
    r = signup(kim)
    assert (r.status_code, r.json()["status"]) == (200, "pending")
    waiting = login(kim, "kim", "password1")
    assert (waiting.status_code, waiting.json()["error"]) == (401, "pending")
    users = client.get("/api/admin/users").json()["users"]
    assert (users[0]["username"], users[0]["status"]) == ("kim", "pending")  # pending first
    ok = client.post(f"/api/admin/users/{users[0]['id']}", json={"status": "active"}, headers=H)
    assert (ok.status_code, ok.json()["user"]["status"]) == (200, "active")
    assert login(kim, "kim", "password1").status_code == 200
    assert kim.get("/api/session").json()["user"]["role"] == "user"


def test_signup_validation(client):
    fresh = signup(client)
    assert (fresh.status_code, fresh.json()["error"]) == (409, "setup_needed")
    setup_admin(client)
    c = other(client)
    for over, status, code in [({"email": "nope"}, 400, "bad_email"), ({"username": "admin"}, 409, "username_taken"),
                               ({"password": "short"}, 400, "short_password"), ({"username": "x"}, 400, "bad_username")]:
        r = signup(c, **over)
        assert (r.status_code, r.json()["error"]) == (status, code), over


def test_signup_modes(client):
    setup_admin(client)
    assert client.post("/api/admin/signup", json={"mode": "open", "domains": "example.com"}, headers=H).status_code == 200
    assert client.get("/api/session").json()["signupMode"] == "open"
    c = other(client)
    wrong = signup(c, email="kim@other.org")
    assert (wrong.status_code, wrong.json()["error"]) == (400, "email_domain")
    assert signup(c).json()["status"] == "active"
    assert login(c, "kim", "password1").status_code == 200
    assert client.post("/api/admin/signup", json={"mode": "closed"}, headers=H).status_code == 200
    closed = signup(other(client), username="lee", email="lee@example.com")
    assert (closed.status_code, closed.json()["error"]) == (403, "signup_closed")
    weird = client.post("/api/admin/signup", json={"mode": "weird"}, headers=H)
    assert (weird.status_code, weird.json()["error"]) == (400, "bad_mode")


def test_rejected_user_cannot_sign_in(client):
    setup_admin(client)
    kim = other(client)
    signup(kim)
    assert client.post(f"/api/admin/users/{uid(client, 'kim')}", json={"status": "rejected"}, headers=H).status_code == 200
    r = login(kim, "kim", "password1")
    assert (r.status_code, r.json()["error"]) == (401, "rejected")


def test_admin_api_needs_an_admin(client):
    setup_admin(client)
    anon = other(client)
    assert (anon.get("/api/admin/users").status_code, anon.get("/api/admin/users").json()["error"]) == (403, "admin")
    client.post("/api/admin/signup", json={"mode": "open"}, headers=H)
    kim = other(client)
    signup(kim)
    login(kim, "kim", "password1")
    assert kim.get("/api/admin/users").status_code == 403
    assert kim.post("/api/admin/signup", json={"mode": "closed"}, headers=H).status_code == 403
    assert kim.post(f"/api/admin/users/{uid(client, 'admin')}", json={"role": "user"}, headers=H).status_code == 403


def test_admin_cannot_lock_itself_out(client):
    setup_admin(client)
    me = uid(client, "admin")
    for body in ({"role": "user"}, {"status": "rejected"}, {"disabled": True}):
        r = client.post(f"/api/admin/users/{me}", json=body, headers=H)
        assert (r.status_code, r.json()["error"]) == (409, "self"), body
    assert client.get("/api/session").json()["user"]["role"] == "admin"


def test_admin_user_edits_are_checked(client):
    setup_admin(client)
    client.post("/api/admin/signup", json={"mode": "open"}, headers=H)
    signup(other(client))
    kim_id = uid(client, "kim")
    assert client.post("/api/admin/users/9999", json={"role": "admin"}, headers=H).status_code == 404
    assert client.post(f"/api/admin/users/{kim_id}", json={"role": "boss"}, headers=H).json()["error"] == "bad_role"
    assert client.post(f"/api/admin/users/{kim_id}", json={"status": "pending"}, headers=H).json()["error"] == "bad_status"
    assert client.post(f"/api/admin/users/{kim_id}", json={"role": "admin"}, headers=H).json()["user"]["role"] == "admin"
    assert client.post(f"/api/admin/users/{kim_id}", json={"password": "short"}, headers=H).json()["error"] == "short_password"
    assert client.post(f"/api/admin/users/{kim_id}", json={"password": "resetpass9"}, headers=H).status_code == 200
    assert login(other(client), "kim", "resetpass9").status_code == 200


def test_account_read_and_save(client):
    anon = client.get("/api/account")
    assert (anon.status_code, anon.json()["error"]) == (401, "auth")
    setup_admin(client)
    r = client.post("/api/account", json={"displayName": "새 이름", "email": "a@b.co", "team": "T", "lang": "en"}, headers=H)
    u = r.json()["user"]
    assert (u["displayName"], u["email"], u["team"], u["lang"]) == ("새 이름", "a@b.co", "T", "en")
    assert client.get("/api/account").json()["user"]["displayName"] == "새 이름"
    assert client.post("/api/account", json={"email": "nope"}, headers=H).json()["error"] == "bad_email"
    assert other(client).post("/api/account", json={"displayName": "x"}, headers=H).status_code == 401


def test_password_change_keeps_this_session_only(client):
    setup_admin(client)
    elsewhere = other(client)
    login(elsewhere, "admin", "adminpass1")
    wrong = client.post("/api/account/password", json={"current": "nope", "next": "newpass123"}, headers=H)
    assert (wrong.status_code, wrong.json()["error"]) == (403, "bad_password")
    short = client.post("/api/account/password", json={"current": "adminpass1", "next": "short"}, headers=H)
    assert (short.status_code, short.json()["error"]) == (400, "short_password")
    assert client.post("/api/account/password", json={"current": "adminpass1", "next": "newpass123"}, headers=H).status_code == 200
    assert client.get("/api/session").json()["user"] is not None
    assert elsewhere.get("/api/session").json()["user"] is None  # other sessions are signed out
    fresh = other(client)
    assert login(fresh, "admin", "adminpass1").status_code == 401
    assert login(fresh, "admin", "newpass123").status_code == 200


def test_disabled_user_is_signed_out(client):
    setup_admin(client)
    client.post("/api/admin/signup", json={"mode": "open"}, headers=H)
    kim = other(client)
    signup(kim)
    login(kim, "kim", "password1")
    assert kim.get("/api/account").status_code == 200
    assert client.post(f"/api/admin/users/{uid(client, 'kim')}", json={"disabled": True}, headers=H).status_code == 200
    assert kim.get("/api/account").status_code == 401
    assert login(kim, "kim", "password1").json()["error"] == "bad_login"


def test_auth_can_be_turned_off(client, monkeypatch):
    monkeypatch.setenv("AURORA_AUTH", "off")
    d = client.get("/api/session").json()
    assert (d["authOn"], d["setupNeeded"], d["user"]) == (False, False, None)


def test_passwords_are_stored_hashed(client):
    setup_admin(client)
    row = client.app.state.db.one("SELECT pw_hash FROM users WHERE username='admin'")
    assert row["pw_hash"].startswith("pbkdf2_sha256$200000$") and "adminpass1" not in row["pw_hash"]
    token_rows = client.app.state.db.q("SELECT token_hash FROM sessions")
    assert token_rows and client.cookies.get("aurora_session") not in {r["token_hash"] for r in token_rows}


def test_unknown_api_path_and_health(client):
    r = client.get("/api/nope")
    assert (r.status_code, r.json()["error"]) == (404, "not_found")
    assert (client.get("/healthz").status_code, client.get("/healthz").text) == (200, "ok")
    assert client.get("/api/session").headers["cache-control"] == "no-store"


def test_web_build_is_served_for_any_page_path(client, tmp_path, monkeypatch):
    page = tmp_path / "web.html"
    page.write_text("<html>hi</html>", encoding="utf-8")
    monkeypatch.setenv("AURORA_WEB", str(page))
    for path in ("/", "/some/deep/path"):
        r = client.get(path)
        assert r.status_code == 200 and "hi" in r.text and r.headers["content-type"].startswith("text/html")


def test_admin_todo_counts_pending_signups(client):
    setup_admin(client)
    assert client.get("/api/admin/todo").json() == {"ok": True, "signup": 0, "workspaces": 0, "feedback": 0}
    signup(other(client))
    signup(other(client), username="lee", email="lee@example.com")
    assert client.get("/api/admin/todo").json()["signup"] == 2
    client.post(f"/api/admin/users/{uid(client, 'kim')}", json={"status": "active"}, headers=H)
    assert client.get("/api/admin/todo").json()["signup"] == 1
    anon = other(client).get("/api/admin/todo")
    assert (anon.status_code, anon.json()["error"]) == (403, "admin")
