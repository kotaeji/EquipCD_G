"""Shared workspaces and projects, and per-user keys, through /api/store. A real SQLite file per test."""
import json

import pytest
from fastapi.testclient import TestClient

from aurora_server.app import create_app

H = {"x-aurora-request": "1"}
WS_KEY = "ecd.v1.workspaces"
INDEX_KEY = "ecd.v1.index"


@pytest.fixture
def admin(tmp_path):
    c = TestClient(create_app(tmp_path / "t.db"))
    assert c.post("/api/setup", json={"username": "admin", "password": "adminpass1"}, headers=H).status_code == 200
    assert c.post("/api/admin/signup", json={"mode": "open"}, headers=H).status_code == 200
    return c


def member(admin, name):
    c = TestClient(admin.app)
    assert c.post("/api/signup", json={"username": name, "password": "password1", "email": f"{name}@example.com"}, headers=H).json()["status"] == "active"
    assert c.post("/api/login", json={"username": name, "password": "password1"}, headers=H).status_code == 200
    return c


def ops(c, *pairs):
    r = c.post("/api/store/ops", json={"ops": [{"key": k, "value": v} for k, v in pairs]}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def snap(c):
    r = c.get("/api/store")
    assert r.status_code == 200
    return r.json()


def registry(c, change, known="loaded"):
    """Read the registry, let `change` edit it, write it back. Returns the refused list.

    `known` is the list of workspace ids the sender had. By default: the ones it just loaded.
    """
    reg = snap(c)["registry"]
    had = [w["id"] for w in reg["workspaces"]]
    change(reg)
    op = {"key": WS_KEY, "value": json.dumps(reg)}
    if known is not None:
        op["known"] = had if known == "loaded" else known
    r = c.post("/api/store/ops", json={"ops": [op]}, headers=H)
    assert r.status_code == 200, r.text
    return r.json()["refused"]


def body(pid, name="P", revision=1):
    return json.dumps({"id": pid, "name": name, "revision": revision})


def test_needs_sign_in(admin):
    anon = TestClient(admin.app)
    assert (anon.get("/api/store").status_code, anon.get("/api/store").json()["error"]) == (401, "auth")
    assert anon.post("/api/store/ops", json={"ops": []}, headers=H).status_code == 401
    assert anon.post("/api/store/ops", json={"ops": []}).status_code == 403  # no CSRF header


def test_first_snapshot_has_the_default_workspace_open_to_all(admin):
    s = snap(admin)
    assert [(w["id"], w["name"], w["projectIds"]) for w in s["registry"]["workspaces"]] == [("ws-default", "기본 Workspace", [])]
    assert s["registry"]["activeId"] == "ws-default"
    assert s["access"]["ws-default"] == {"owner": "", "ownerName": "", "writable": True}
    assert (s["index"], s["projects"], s["user"]) == ([], {}, {})
    assert snap(member(admin, "kim"))["access"]["ws-default"]["writable"] is True


def test_user_keys_are_private_to_the_account(admin):
    kim = member(admin, "kim")
    assert ops(kim, ("ecd.v1.userView", '{"theme":"B"}'), ("ecd.v1.draft.p1", "draft"))["refused"] == []
    assert snap(kim)["user"] == {"ecd.v1.userView": '{"theme":"B"}', "ecd.v1.draft.p1": "draft"}
    assert snap(admin)["user"] == {}
    ops(kim, ("ecd.v1.draft.p1", None))
    assert "ecd.v1.draft.p1" not in snap(kim)["user"]


def test_saving_a_project_shares_it_and_lists_it(admin):
    kim = member(admin, "kim")
    assert ops(kim, ("ecd.v1.project.p1", body("p1", "라인 A", 3)))["refused"] == []
    assert registry(kim, lambda r: r["workspaces"][0]["projectIds"].append("p1")) == []
    ops(kim, (INDEX_KEY, json.dumps([{"id": "p1", "name": "라인 A", "savedAt": "2026-12-11T10:00:00", "revision": 3}])))
    seen = snap(admin)
    assert seen["projects"]["p1"] == body("p1", "라인 A", 3)
    assert seen["index"] == [{"id": "p1", "name": "라인 A", "savedAt": "2026-12-11T10:00:00", "revision": 3}]
    assert seen["registry"]["workspaces"][0]["projectIds"] == ["p1"]


def test_only_an_admin_creates_a_workspace_and_owns_it(admin):
    kim = member(admin, "kim")
    add = lambda r: r["workspaces"].append({"id": "ws-kim", "name": "Kim", "createdAt": "", "updatedAt": "", "projectIds": []})
    assert registry(kim, add) == [{"key": WS_KEY, "code": "ws_admin_only", "workspace": "ws-kim"}]
    assert [w["id"] for w in snap(kim)["registry"]["workspaces"]] == ["ws-default"]
    add_line = lambda r: r["workspaces"].append({"id": "ws-line", "name": "장비SW", "createdAt": "", "updatedAt": "", "projectIds": []})
    assert registry(admin, add_line) == []
    assert snap(admin)["access"]["ws-line"] == {"owner": "admin", "ownerName": "admin", "writable": True}
    assert snap(kim)["access"]["ws-line"] == {"owner": "admin", "ownerName": "admin", "writable": False}


def owned_workspace(admin):
    registry(admin, lambda r: r["workspaces"].append({"id": "ws-line", "name": "장비SW", "createdAt": "", "updatedAt": "", "projectIds": []}))
    ops(admin, ("ecd.v1.project.p9", body("p9", "관리자 것", 1)))
    registry(admin, lambda r: next(w for w in r["workspaces"] if w["id"] == "ws-line")["projectIds"].append("p9"))


def test_someone_elses_workspace_is_read_only(admin):
    owned_workspace(admin)
    kim = member(admin, "kim")
    ws = lambda r: next(w for w in r["workspaces"] if w["id"] == "ws-line")
    assert registry(kim, lambda r: ws(r).update(name="바꿈")) == [{"key": WS_KEY, "code": "ws_readonly", "workspace": "ws-line"}]
    assert registry(kim, lambda r: ws(r)["projectIds"].append("p-kim")) == [{"key": WS_KEY, "code": "ws_readonly", "workspace": "ws-line"}]
    assert ops(kim, ("ecd.v1.project.p9", body("p9", "가로챔", 2)))["refused"] == [{"key": "ecd.v1.project.p9", "code": "ws_readonly"}]
    assert ops(kim, ("ecd.v1.project.p9", None))["refused"] == [{"key": "ecd.v1.project.p9", "code": "ws_readonly"}]
    ops(kim, (INDEX_KEY, json.dumps([{"id": "p9", "name": "가로챔", "savedAt": "x", "revision": 99}])))
    s = snap(kim)
    assert ws(s["registry"])["name"] == "장비SW" and ws(s["registry"])["projectIds"] == ["p9"]
    assert s["projects"]["p9"] == body("p9", "관리자 것", 1)  # still readable
    assert s["index"][0]["name"] == "관리자 것" and s["index"][0]["revision"] == 1


def test_delete_needs_an_empty_workspace_and_write_access(admin):
    owned_workspace(admin)
    kim = member(admin, "kim")
    drop = lambda r: r["workspaces"].__setitem__(slice(None), [w for w in r["workspaces"] if w["id"] != "ws-line"])
    assert registry(kim, drop) == [{"key": WS_KEY, "code": "ws_readonly", "workspace": "ws-line"}]
    assert registry(admin, drop) == [{"key": WS_KEY, "code": "ws_not_empty", "workspace": "ws-line"}]
    registry(admin, lambda r: next(w for w in r["workspaces"] if w["id"] == "ws-line").update(projectIds=[]))
    assert registry(admin, drop) == []
    assert [w["id"] for w in snap(admin)["registry"]["workspaces"]] == ["ws-default"]
    drop_default = lambda r: r["workspaces"].clear()
    assert registry(admin, drop_default) == [{"key": WS_KEY, "code": "ws_readonly", "workspace": "ws-default"}]


def test_active_workspace_is_remembered_per_account(admin):
    owned_workspace(admin)
    kim = member(admin, "kim")
    registry(kim, lambda r: r.update(activeId="ws-line"))
    assert snap(kim)["registry"]["activeId"] == "ws-line"
    assert snap(admin)["registry"]["activeId"] == "ws-default"
    registry(kim, lambda r: r.update(activeId="nope"))
    assert snap(kim)["registry"]["activeId"] == "ws-line"


def test_unsaved_project_belongs_to_its_author_until_it_joins_a_workspace(admin):
    kim, lee = member(admin, "kim"), member(admin, "lee")
    ops(kim, ("ecd.v1.project.p1", body("p1")))
    assert ops(lee, ("ecd.v1.project.p1", body("p1", "남의 것")))["refused"] == [{"key": "ecd.v1.project.p1", "code": "ws_readonly"}]
    registry(kim, lambda r: r["workspaces"][0]["projectIds"].append("p1"))
    assert ops(lee, ("ecd.v1.project.p1", body("p1", "같이 고침", 2)))["refused"] == []  # the default workspace has no owner
    assert ops(admin, ("ecd.v1.project.p1", None))["refused"] == []
    assert "p1" not in snap(kim)["projects"]


@pytest.mark.parametrize("op,code", [
    ({"key": "other.key", "value": "x"}, "bad_op"),
    ({"key": "ecd.v1.userView", "value": 3}, "bad_op"),
    ({"key": "ecd.v1.activeWs", "value": "ws-default"}, "bad_op"),
    ({"key": WS_KEY, "value": "not json"}, "bad_op"),
    ({"key": WS_KEY, "value": None}, "bad_op"),
    ({"key": "ecd.v1.project.bad id", "value": "{}"}, "bad_op"),
    ({"key": "ecd.v1.big", "value": "x" * (8 * 1024 * 1024 + 1)}, "too_large"),
])
def test_bad_writes_are_refused_one_by_one(admin, op, code):
    r = admin.post("/api/store/ops", json={"ops": [op, {"key": "ecd.v1.ok", "value": "1"}]}, headers=H).json()
    assert [x["code"] for x in r["refused"]] == [code]
    assert snap(admin)["user"] == {"ecd.v1.ok": "1"}  # the good write after it still lands


def test_ops_must_be_a_short_list(admin):
    assert admin.post("/api/store/ops", json={"ops": "x"}, headers=H).json()["error"] == "bad_op"
    assert admin.post("/api/store/ops", json={"ops": [{"key": "ecd.v1.a", "value": "1"}] * 65}, headers=H).json()["error"] == "bad_op"


def test_ops_reply_carries_fresh_access(admin):
    r = ops(admin, (WS_KEY, json.dumps({"formatVersion": 1, "activeId": "ws-default", "workspaces": [
        {"id": "ws-default", "name": "기본 Workspace", "projectIds": []}, {"id": "ws-new", "name": "새것", "projectIds": []}]})))
    assert r["access"]["ws-new"]["owner"] == "admin"


def test_a_stale_list_never_deletes_a_workspace_it_did_not_have(admin):
    """An admin whose page loaded before another workspace was made must not delete it by saving."""
    stale = snap(admin)["registry"]
    had = [w["id"] for w in stale["workspaces"]]
    owned_workspace(admin)
    registry(admin, lambda r: next(w for w in r["workspaces"] if w["id"] == "ws-line").update(projectIds=[]))
    r = admin.post("/api/store/ops", json={"ops": [{"key": WS_KEY, "value": json.dumps(stale), "known": had}]}, headers=H).json()
    assert r["refused"] == []
    assert [w["id"] for w in snap(admin)["registry"]["workspaces"]] == ["ws-default", "ws-line"]
    # without `known` nothing is ever deleted
    admin.post("/api/store/ops", json={"ops": [{"key": WS_KEY, "value": json.dumps(stale)}]}, headers=H)
    assert [w["id"] for w in snap(admin)["registry"]["workspaces"]] == ["ws-default", "ws-line"]
