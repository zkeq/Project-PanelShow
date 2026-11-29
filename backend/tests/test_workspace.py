import base64
import json
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

import auth
import db
import main
import notifications
import workspace


PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/"
    "x8AAwMCAO+jH2QAAAAASUVORK5CYII="
)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(notifications, "UPLOAD_LOG_PATH", tmp_path / "uploads_log.json")
    monkeypatch.setenv("PANELSHOW_LOCAL_MEDIA", "1")
    monkeypatch.setattr(notifications, "_post_notification", AsyncMock())
    account = {"bound_username": "alice", "auth_type": "github", "role": "user"}
    main.app.dependency_overrides[auth.require_auth] = lambda: account
    try:
        yield TestClient(main.app), account
    finally:
        main.app.dependency_overrides.pop(auth.require_auth, None)


def test_media_lifecycle_and_account_isolation(client):
    http, account = client
    base = "/api/admin/alice"
    reserve = http.post(f"{base}/media", json={
        "name": "cover.png", "content_type": "image/png", "size": len(PNG),
    })
    assert reserve.status_code == 201, reserve.text
    upload = reserve.json()["upload"]["url"]
    asset_id = reserve.json()["asset_id"]
    assert not http.get(f"{base}/media").json()["data"]
    response = http.put(upload, content=PNG)
    assert response.status_code == 200, response.text
    assert response.json()["data"]["url"].endswith(".png")
    assert http.put(upload, content=PNG).status_code == 200
    assert http.patch(f"{base}/media/{asset_id}", json={"name": "首页封面", "archived": True}).status_code == 200
    assert not http.get(f"{base}/media").json()["data"]
    archived = http.get(f"{base}/media", params={"archived": True, "q": "首页"}).json()["data"]
    assert [row["name"] for row in archived] == ["首页封面"]
    assert http.patch(f"{base}/media/{asset_id}", json={"archived": False}).status_code == 200
    assert len(http.get(f"{base}/activity", params={"kind": "media"}).json()["data"]) == 4
    account["bound_username"] = "bob"
    assert http.get(f"{base}/media").status_code == 403
    assert http.get(f"{base}/activity").status_code == 403
    assert http.patch(f"/api/admin/bob/media/{asset_id}", json={"name": "Other"}).status_code == 404
    assert http.get("/api/admin/bob/media").json()["data"] == []


def test_historical_media_is_indexed_once(client):
    http, _ = client
    notifications.UPLOAD_LOG_PATH.write_text(json.dumps([
        {"username": "alice", "original_filename": "旧封面", "url": "https://example.com/a.webp"},
        {"username": "bob", "url": "https://example.com/b.png"},
    ]), encoding="utf-8")
    found = http.get("/api/admin/alice/media").json()["data"]
    assert [item["name"] for item in found] == ["旧封面"]
    assert http.patch("/api/admin/alice/media/" + found[0]["id"], json={"archived": True}).status_code == 200
    assert http.get("/api/admin/alice/media").json()["data"] == []


def test_cos_upload_only_appears_after_verification(client, monkeypatch):
    http, _ = client
    monkeypatch.delenv("PANELSHOW_LOCAL_MEDIA")
    monkeypatch.setattr(workspace, "build_cos_key", lambda *parts: "/".join(parts))
    monkeypatch.setattr(workspace, "public_cos_url", lambda key: "https://media.example/" + key)
    monkeypatch.setattr(workspace, "sign_cos_upload", lambda key, content_type, size, ttl: {
        "method": "PUT", "url": "https://cos.example/" + key, "headers": {"Content-Type": content_type},
    })
    monkeypatch.setattr(workspace, "cos_upload_matches", lambda *args: False)
    base = "/api/admin/alice/media"
    reserved = http.post(base, json={"name": "photo.jpg", "size": 8, "content_type": "image/jpeg"})
    assert reserved.status_code == 201, reserved.text
    assert reserved.json()["upload"]["local"] is False
    target = f"{base}/{reserved.json()['asset_id']}/complete"
    assert http.post(target).status_code == 409
    assert http.get(base).json()["data"] == []
    monkeypatch.setattr(workspace, "cos_upload_matches", lambda *args: True)
    assert http.post(target).status_code == 200
    assert http.get(base).json()["data"][0]["url"].startswith("https://media.example/alice/")


def test_activity_tracks_writes_and_pages(client):
    http, _ = client
    project = http.post("/api/projects/alice", json={"name": "Example", "description": "A preview"})
    assert project.status_code == 200, project.text
    assert http.put("/api/profile/alice/profile", json={"name": "Alice"}).status_code == 200
    assert http.get("/api/admin/alice/activity?kind=project").json()["data"][0]["action"] == "create"
    first = http.get("/api/admin/alice/activity?limit=1").json()
    assert first["data"][0]["kind"] == "settings"
    second = http.get("/api/admin/alice/activity", params={"before": first["next"], "limit": 1}).json()
    assert second["data"][0]["label"] == "Example"


def test_delete_only_removes_an_asset_owned_by_the_current_site(client, tmp_path):
    http, account = client
    base = "/api/admin/alice"
    reserved = http.post(f"{base}/media", json={
        "name": "delete.png", "content_type": "image/png", "size": len(PNG),
    }).json()
    uploaded = http.put(reserved["upload"]["url"], content=PNG).json()["data"]
    original = tmp_path / uploaded["url"].lstrip("/")
    assert original.is_file()
    account["bound_username"] = "bob"
    assert http.delete(f"{base}/media/{uploaded['id']}").status_code == 403
    assert http.delete(f"/api/admin/bob/media/{uploaded['id']}").status_code == 404
    assert original.is_file()
    account["bound_username"] = "alice"
    assert http.delete(f"{base}/media/{uploaded['id']}").status_code == 204
    assert not original.exists()
    assert http.delete(f"{base}/media/{uploaded['id']}").status_code == 204
    assert http.put(reserved["upload"]["url"], content=PNG).status_code == 410
    assert http.get(f"{base}/media").json()["data"] == []
    records = http.get(f"{base}/activity?kind=media").json()["data"]
    assert [record["action"] for record in records] == ["delete", "upload"]


def test_delete_cos_asset_only_commits_after_storage_succeeds(client, monkeypatch):
    http, _ = client
    key = "uploads/alice/agent-projects/test.webp"
    url = "https://cos.example/" + key
    with db.project_write() as connection:
        workspace.initialize(connection)
        workspace.register_image(connection, "alice", "test.webp", url, "image/webp", 64,
                                 "agent-projects", workspace.now(), cos_key=key)
    base = "/api/admin/alice/media"
    asset_id = http.get(base).json()["data"][0]["id"]
    deleted = []

    def fail(_key):
        raise workspace.CosUploadError("temporarily unavailable")

    monkeypatch.setattr(workspace, "delete_cos_object", fail)
    assert http.delete(f"{base}/{asset_id}").status_code == 503
    assert http.get(base).json()["data"][0]["id"] == asset_id

    monkeypatch.setattr(workspace, "delete_cos_object", deleted.append)
    assert http.delete(f"{base}/{asset_id}").status_code == 204
    assert deleted == [key]
    assert http.get(base).json()["data"] == []
    with db.project_write() as connection:
        assert url in workspace.deleted_media_urls(connection, "alice")
