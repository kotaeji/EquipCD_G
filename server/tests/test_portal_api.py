"""Workspace requests, workspace owners, mail settings and queue, and status numbers."""
import pytest
from fastapi.testclient import TestClient

from aurora_server.app import create_app

H = {"x-aurora-request": "1"}


@pytest.fixture
def admin(tmp_path):
    c = TestClient(create_app(tmp_path / "t.db"))
    assert c.post("/api/setup", json={"username": "admin", "password": "adminpass1", "email": "boss@example.com"}, headers=H).status_code == 200
    return c


def member(admin, name, approve=True):
    c = TestClient(admin.app)
    assert c.post("/api/signup", json={"username": name, "password": "password1", "email": f"{name}@example.com", "displayName": name.title()}, headers=H).status_code == 200
    if approve:
        uid = next(u["id"] for u in admin.get("/api/admin/users").json()["users"] if u["username"] == name)
        assert admin.post(f"/api/admin/users/{uid}", json={"status": "active"}, headers=H).status_code == 200
        assert c.post("/api/login", json={"username": name, "password": "password1"}, headers=H).status_code == 200
    return c


def mail(admin):
    return [(m["to"], m["subject"], m["status"]) for m in reversed(admin.get("/api/admin/mail").json()["recent"])]


def ask(c, name="장비SW", purpose="라인 설계"):
    return c.post("/api/workspaces/requests", json={"name": name, "purpose": purpose}, headers=H)


def test_request_approve_makes_the_requester_the_owner(admin):
    kim = member(admin, "kim")
    r = ask(kim)
    assert r.status_code == 200 and r.json()["request"]["status"] == "pending" and r.json()["request"]["user"] == "kim"
    assert admin.get("/api/admin/todo").json()["workspaces"] == 1
    rid = r.json()["request"]["id"]
    ok = admin.post(f"/api/admin/workspaces/requests/{rid}", json={"decision": "approve", "note": "쓰세요"}, headers=H)
    assert ok.status_code == 200 and ok.json()["request"]["status"] == "approved"
    ws_id = ok.json()["request"]["workspaceId"]
    snap = kim.get("/api/store").json()
    assert [w["name"] for w in snap["registry"]["workspaces"]] == ["기본 Workspace", "장비SW"]
    assert snap["access"][ws_id] == {"owner": "kim", "ownerName": "Kim", "writable": True}
    lee = member(admin, "lee")
    assert lee.get("/api/store").json()["access"][ws_id]["writable"] is False
    assert admin.get("/api/admin/todo").json()["workspaces"] == 0
    again = admin.post(f"/api/admin/workspaces/requests/{rid}", json={"decision": "reject"}, headers=H)
    assert (again.status_code, again.json()["error"]) == (409, "already_decided")


def test_request_reject_keeps_a_note_and_makes_nothing(admin):
    kim = member(admin, "kim")
    rid = ask(kim).json()["request"]["id"]
    r = admin.post(f"/api/admin/workspaces/requests/{rid}", json={"decision": "reject", "note": "기본을 쓰세요"}, headers=H).json()["request"]
    assert (r["status"], r["note"], r["workspaceId"]) == ("rejected", "기본을 쓰세요", "")
    assert len(kim.get("/api/store").json()["registry"]["workspaces"]) == 1
    assert kim.get("/api/workspaces/requests").json()["requests"][0]["note"] == "기본을 쓰세요"


def test_request_checks(admin):
    kim, lee = member(admin, "kim"), member(admin, "lee")
    assert ask(kim, name="   ").json()["error"] == "bad_name"
    assert ask(kim, name="기본 workspace").json()["error"] == "name_taken"
    assert ask(kim).status_code == 200
    assert ask(kim, name="장비sw").json()["error"] == "already_requested"
    assert ask(lee).status_code == 200  # another user may ask for the same name
    assert TestClient(admin.app).get("/api/workspaces/requests").status_code == 401
    assert [r["user"] for r in kim.get("/api/workspaces/requests").json()["requests"]] == ["kim"]  # only one's own
    assert sorted(r["user"] for r in admin.get("/api/workspaces/requests").json()["requests"]) == ["kim", "lee"]
    rid = kim.get("/api/workspaces/requests").json()["requests"][0]["id"]
    assert kim.post(f"/api/admin/workspaces/requests/{rid}", json={"decision": "approve"}, headers=H).status_code == 403
    assert admin.post(f"/api/admin/workspaces/requests/{rid}", json={"decision": "maybe"}, headers=H).json()["error"] == "bad_decision"
    assert admin.post("/api/admin/workspaces/requests/999", json={"decision": "approve"}, headers=H).status_code == 404
    assert admin.post(f"/api/admin/workspaces/requests/{rid}", json={"decision": "approve"}, headers=H).status_code == 200
    lee_rid = lee.get("/api/workspaces/requests").json()["requests"][0]["id"]
    taken = admin.post(f"/api/admin/workspaces/requests/{lee_rid}", json={"decision": "approve"}, headers=H)
    assert (taken.status_code, taken.json()["error"]) == (409, "name_taken")
    renamed = admin.post(f"/api/admin/workspaces/requests/{lee_rid}", json={"decision": "approve", "name": "장비SW 2"}, headers=H)
    assert renamed.json()["request"]["name"] == "장비SW 2"


def test_admin_changes_or_clears_a_workspace_owner(admin):
    kim, lee = member(admin, "kim"), member(admin, "lee")
    rid = ask(kim).json()["request"]["id"]
    ws_id = admin.post(f"/api/admin/workspaces/requests/{rid}", json={"decision": "approve"}, headers=H).json()["request"]["workspaceId"]
    assert kim.post(f"/api/admin/workspaces/{ws_id}/owner", json={"username": "kim"}, headers=H).status_code == 403
    assert admin.post(f"/api/admin/workspaces/{ws_id}/owner", json={"username": "ghost"}, headers=H).json()["error"] == "no_user"
    assert admin.post("/api/admin/workspaces/ws-nope/owner", json={"username": "lee"}, headers=H).status_code == 404
    assert admin.post(f"/api/admin/workspaces/{ws_id}/owner", json={"username": "lee"}, headers=H).json()["owner"] == "lee"
    assert kim.get("/api/store").json()["access"][ws_id]["writable"] is False
    assert lee.get("/api/store").json()["access"][ws_id]["writable"] is True
    assert admin.post(f"/api/admin/workspaces/{ws_id}/owner", json={"username": ""}, headers=H).json()["owner"] == ""
    assert kim.get("/api/store").json()["access"][ws_id] == {"owner": "", "ownerName": "", "writable": True}


def test_mail_without_a_host_is_kept_as_skipped(admin):
    kim = member(admin, "kim")  # sign-up mail to the admin, approval mail to kim
    ask(kim)
    assert mail(admin) == [
        ("boss@example.com", "[Aurora Concept Designer] 가입 신청 — kim", "skipped"),
        ("kim@example.com", "[Aurora Concept Designer] 가입 신청 결과", "skipped"),
        ("boss@example.com", "[Aurora Concept Designer] Workspace 요청 — 장비SW", "skipped"),
    ]
    assert admin.app.state.mailer.process_once() == 0


def test_mail_settings_queue_retry_and_test_mail(admin):
    assert TestClient(admin.app).get("/api/admin/mail").status_code == 403
    saved = admin.post("/api/admin/mail", json={"host": "smtp.example.com", "port": 587, "security": "starttls", "user": "u", "password": "secret-pw",
                                                "sender": "aurora@example.com", "admins": "ops@example.com", "baseUrl": "http://aurora.example.com/"}, headers=H).json()["mail"]
    assert saved["password"] == "********" and saved["port"] == 587 and saved["security"] == "starttls"
    assert admin.get("/api/admin/mail").json()["admins"] == ["ops@example.com", "boss@example.com"]
    # the mask coming back keeps the stored password
    admin.post("/api/admin/mail", json={**saved, "host": "smtp.example.com"}, headers=H)
    mailer = admin.app.state.mailer
    assert mailer.config()["password"] == "secret-pw"
    assert admin.post("/api/admin/mail", json={**saved, "port": 70000}, headers=H).json()["error"] == "bad_port"

    sent, fail = [], {"on": True}

    def fake_send(c, to, subject, body):
        if fail["on"]:
            raise ConnectionError("no route")
        sent.append((c["host"], c["password"], to, subject, body))

    mailer.send = fake_send
    kim = member(admin, "kim", approve=False)
    assert kim is not None
    assert mailer.process_once() == 0
    rows = admin.get("/api/admin/mail").json()["recent"]
    assert {r["to"] for r in rows} == {"ops@example.com", "boss@example.com"}
    assert all(r["status"] == "queued" and r["tries"] == 1 and "ConnectionError" in r["error"] for r in rows)
    assert mailer.process_once() == 0  # too soon to retry
    fail["on"] = False
    mailer.db.x("UPDATE mail_queue SET sent_at='2000-01-01T00:00:00'")  # as if the wait had passed
    assert mailer.process_once() == 2
    assert all(r["status"] == "sent" for r in admin.get("/api/admin/mail").json()["recent"])
    assert sent[0][:2] == ("smtp.example.com", "secret-pw") and "http://aurora.example.com/" in sent[0][4]

    test = admin.post("/api/admin/mail/test", json={"to": "me@example.com"}, headers=H)
    assert test.json() == {"ok": True, "to": "me@example.com"} and sent[-1][2] == "me@example.com"
    fail["on"] = True
    bad = admin.post("/api/admin/mail/test", json={}, headers=H)  # falls back to the admin's own address
    assert (bad.status_code, bad.json()["error"]) == (502, "mail_failed") and "no route" in bad.json()["detail"]


def test_three_failures_leave_the_mail_as_failed(admin):
    admin.post("/api/admin/mail", json={"host": "smtp.example.com"}, headers=H)
    mailer = admin.app.state.mailer

    def always_fail(c, to, subject, body):
        raise TimeoutError("slow")

    mailer.send = always_fail
    mailer.enqueue("a@example.com", "제목", "본문")
    for _ in range(3):
        mailer.db.x("UPDATE mail_queue SET sent_at='2000-01-01T00:00:00' WHERE tries>0")
        mailer.process_once()
    row = admin.get("/api/admin/mail").json()["recent"][0]
    assert (row["status"], row["tries"]) == ("failed", 3) and "TimeoutError" in row["error"]


def test_password_from_an_environment_variable_is_shown_as_its_name(admin, monkeypatch):
    monkeypatch.setenv("AURORA_SMTP_PW", "from-env")
    shown = admin.post("/api/admin/mail", json={"host": "h", "password": "env:AURORA_SMTP_PW"}, headers=H).json()["mail"]["password"]
    assert shown == "env:AURORA_SMTP_PW"
    seen = []
    admin.app.state.mailer.send = lambda c, to, s, b: seen.append(c["password"])
    admin.post("/api/admin/mail/test", json={"to": "x@example.com"}, headers=H)
    assert seen == ["from-env"]


def test_status_numbers(admin):
    assert TestClient(admin.app).get("/api/status").status_code == 401
    kim = member(admin, "kim")
    member(admin, "lee", approve=False)
    ask(kim)
    kim.post("/api/store/ops", json={"ops": [{"key": "ecd.v1.project.p1", "value": '{"id":"p1","name":"라인 A","revision":2}'}]}, headers=H)
    s = admin.get("/api/status").json()
    assert (s["workspaces"], s["projects"], s["users"], s["pendingSignups"], s["pendingRequests"]) == (1, 1, 2, 1, 1)
    assert s["recent"][0]["name"] == "라인 A" and s["recent"][0]["by"] == "kim"
    assert s["byWorkspace"] == [{"id": "ws-default", "name": "기본 Workspace", "owner": "", "projects": 0}]
    mine = kim.get("/api/status").json()
    assert "pendingSignups" not in mine and mine["users"] == 2
