"""Feedback board: posts, hearts, replies, the status an admin sets, delete, and the mail that goes with them."""
import pytest
from fastapi.testclient import TestClient

from aurora_server.app import create_app

H = {"x-aurora-request": "1"}


@pytest.fixture
def admin(tmp_path):
    c = TestClient(create_app(tmp_path / "t.db"))
    assert c.post("/api/setup", json={"username": "admin", "password": "adminpass1", "email": "boss@example.com"}, headers=H).status_code == 200
    assert c.post("/api/admin/signup", json={"mode": "open"}, headers=H).status_code == 200
    return c


def member(admin, name):
    c = TestClient(admin.app)
    assert c.post("/api/signup", json={"username": name, "password": "password1", "email": f"{name}@example.com", "displayName": name.title()}, headers=H).json()["status"] == "active"
    assert c.post("/api/login", json={"username": name, "password": "password1"}, headers=H).status_code == 200
    return c


def post(c, title="단축키 표", kind="request", body="단축키를 한 장으로 보고 싶습니다"):
    r = c.post("/api/feedback", json={"title": title, "kind": kind, "body": body}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()["post"]


def mails(admin):
    return [(m["to"], m["subject"].replace("[Aurora Concept Designer] ", "")) for m in reversed(admin.get("/api/admin/mail").json()["recent"])]


def test_needs_sign_in(admin):
    anon = TestClient(admin.app)
    assert anon.get("/api/feedback").status_code == 401
    assert anon.post("/api/feedback", json={"title": "x"}, headers=H).status_code == 401
    assert anon.get("/api/feedback/1").status_code == 401


def test_post_and_list(admin):
    kim = member(admin, "kim")
    p = post(kim)
    assert (p["kind"], p["status"], p["user"], p["userName"], p["mine"], p["hearts"], p["comments"]) == ("request", "open", "kim", "Kim", True, 0, 0)
    assert kim.post("/api/feedback", json={"title": "   "}, headers=H).json()["error"] == "bad_title"
    assert post(kim, title="이상한 종류", kind="weird")["kind"] == "request"
    seen = admin.get("/api/feedback").json()
    assert [x["title"] for x in seen["posts"]] == ["이상한 종류", "단축키 표"]  # same hearts: newest first
    assert seen["posts"][0]["mine"] is False
    assert seen["counts"] == {"open": 2, "review": 0, "progress": 0, "done": 0, "hold": 0, "rejected": 0}
    assert admin.get("/api/admin/todo").json()["feedback"] == 2
    assert ("boss@example.com", "새 의견 [요청] 단축키 표") in mails(admin)


def test_one_heart_per_account_and_sort_by_hearts(admin):
    kim, lee = member(admin, "kim"), member(admin, "lee")
    a, b = post(kim, title="A"), post(kim, title="B")
    assert lee.post(f"/api/feedback/{a['id']}/heart", headers=H).json() == {"ok": True, "on": True, "hearts": 1}
    assert kim.post(f"/api/feedback/{a['id']}/heart", headers=H).json()["hearts"] == 2
    assert lee.post(f"/api/feedback/{a['id']}/heart", headers=H).json() == {"ok": True, "on": False, "hearts": 1}  # a second press takes it back
    assert lee.post(f"/api/feedback/{b['id']}/heart", headers=H).json()["hearts"] == 1
    assert lee.post(f"/api/feedback/{b['id']}/heart", headers=H).json()["hearts"] == 0
    listed = lee.get("/api/feedback").json()["posts"]
    assert [(x["title"], x["hearts"], x["hearted"]) for x in listed] == [("A", 1, False), ("B", 0, False)]
    assert kim.get("/api/feedback").json()["posts"][0]["hearted"] is True
    assert kim.get(f"/api/feedback/{a['id']}").json()["hearters"] == ["kim"]
    assert lee.post("/api/feedback/999/heart", headers=H).status_code == 404


def test_filters_and_search(admin):
    kim, lee = member(admin, "kim"), member(admin, "lee")
    post(kim, title="저장이 안 됨", kind="bug", body="서버 저장 오류")
    q = post(lee, title="배너는 어디서 켜나요", kind="question")
    admin.post(f"/api/feedback/{q['id']}/status", json={"status": "done"}, headers=H)
    titles = lambda c, **params: [x["title"] for x in c.get("/api/feedback", params=params).json()["posts"]]  # noqa: E731
    assert titles(kim, kind="bug") == ["저장이 안 됨"]
    assert titles(kim, status="done") == ["배너는 어디서 켜나요"]
    assert titles(kim, mine=1) == ["저장이 안 됨"]
    assert titles(kim, q="오류") == ["저장이 안 됨"]
    assert titles(kim, sort="new") == ["배너는 어디서 켜나요", "저장이 안 됨"]
    assert titles(kim, status="nope") == titles(kim)


def test_reply_counts_and_tells_the_author(admin):
    kim, lee = member(admin, "kim"), member(admin, "lee")
    p = post(kim)
    assert lee.post(f"/api/feedback/{p['id']}/comment", json={"body": "  "}, headers=H).json()["error"] == "bad_body"
    assert lee.post(f"/api/feedback/{p['id']}/comment", json={"body": "저도 필요합니다"}, headers=H).status_code == 200
    assert kim.post(f"/api/feedback/{p['id']}/comment", json={"body": "감사합니다"}, headers=H).status_code == 200
    assert admin.post(f"/api/feedback/{p['id']}/comment", json={"body": "다음 판에 넣겠습니다"}, headers=H).status_code == 200
    item = kim.get(f"/api/feedback/{p['id']}").json()
    assert item["post"]["comments"] == 3
    assert [(c["user"], c["isAdmin"], c["kind"]) for c in item["comments"]] == [("lee", False, "comment"), ("kim", False, "comment"), ("admin", True, "comment")]
    author_mail = [m for m in mails(admin) if m[0] == "kim@example.com"]
    assert author_mail == [("kim@example.com", "답글 — 단축키 표")] * 2  # not for the author's own reply
    assert lee.post("/api/feedback/999/comment", json={"body": "x"}, headers=H).status_code == 404


def test_only_an_admin_sets_the_status_and_it_is_logged(admin):
    kim = member(admin, "kim")
    p = post(kim)
    assert kim.post(f"/api/feedback/{p['id']}/status", json={"status": "done"}, headers=H).status_code == 403
    assert admin.post(f"/api/feedback/{p['id']}/status", json={"status": "weird"}, headers=H).json()["error"] == "bad_status"
    assert admin.post(f"/api/feedback/{p['id']}/status", json={"status": "review", "note": "살펴보는 중"}, headers=H).json()["status"] == "review"
    assert admin.post(f"/api/feedback/{p['id']}/status", json={"status": "review"}, headers=H).status_code == 200  # same status: no new line
    item = kim.get(f"/api/feedback/{p['id']}").json()
    assert item["post"]["status"] == "review" and item["post"]["comments"] == 0  # a status line is not a reply
    assert [(c["kind"], c["body"]) for c in item["comments"]] == [("status", "상태: 접수 → 검토 중\n\n살펴보는 중")]
    assert ("kim@example.com", "[검토 중] 단축키 표") in mails(admin)
    assert admin.get("/api/admin/todo").json()["feedback"] == 0
    assert admin.get("/api/feedback").json()["counts"]["review"] == 1


def test_delete_by_the_author_or_an_admin(admin):
    kim, lee = member(admin, "kim"), member(admin, "lee")
    a, b = post(kim, title="A"), post(kim, title="B")
    lee.post(f"/api/feedback/{a['id']}/heart", headers=H)
    lee.post(f"/api/feedback/{a['id']}/comment", json={"body": "x"}, headers=H)
    refused = lee.post(f"/api/feedback/{a['id']}/delete", headers=H)
    assert (refused.status_code, refused.json()["error"]) == (403, "not_yours")
    assert kim.post(f"/api/feedback/{a['id']}/delete", headers=H).status_code == 200
    assert admin.post(f"/api/feedback/{b['id']}/delete", headers=H).status_code == 200
    assert admin.get("/api/feedback").json()["posts"] == []
    assert kim.get(f"/api/feedback/{a['id']}").status_code == 404
    db = admin.app.state.db
    assert db.one("SELECT COUNT(*) n FROM feedback_hearts")["n"] == 0 and db.one("SELECT COUNT(*) n FROM feedback_comments")["n"] == 0
