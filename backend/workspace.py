"""Authenticated media library and workspace activity."""
from __future__ import annotations

import asyncio
import hashlib
import os
import secrets
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field

import auth
import db
import notifications
from cos_client import (
    CosConfigError, CosUploadError, build_cos_key, cos_key_from_url, cos_upload_matches,
    delete_cos_object, public_cos_url, sign_cos_upload,
)

router = APIRouter(prefix="/api/admin/{username}", tags=["管理工作区"])
MAX_IMAGE_BYTES = 64 * 1024 * 1024
UPLOAD_TTL = 900
TYPES = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif"}
SUFFIX_TYPES = {suffix: kind for kind, suffix in TYPES.items()} | {".jpeg": "image/jpeg"}


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def allow_local_upload() -> bool:
    return os.getenv("PANELSHOW_LOCAL_MEDIA") == "1"


def initialize(connection: sqlite3.Connection) -> None:
    connection.execute("""
        CREATE TABLE IF NOT EXISTS workspace_activity (
            id INTEGER PRIMARY KEY, site TEXT NOT NULL, kind TEXT NOT NULL,
            action TEXT NOT NULL, label TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL
        )
    """)
    connection.execute(
        "CREATE INDEX IF NOT EXISTS workspace_activity_site ON workspace_activity(site, id DESC)"
    )
    connection.execute("""
        CREATE TABLE IF NOT EXISTS workspace_media (
            id TEXT PRIMARY KEY, site TEXT NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL,
            content_type TEXT NOT NULL, size INTEGER NOT NULL, category TEXT NOT NULL,
            created_at TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, cos_key TEXT,
            state TEXT NOT NULL DEFAULT 'ready', expires_at INTEGER, local_url TEXT
        )
    """)
    fields = {column["name"] for column in connection.execute("PRAGMA table_info(workspace_media)")}
    if "local_url" not in fields:
        connection.execute("ALTER TABLE workspace_media ADD COLUMN local_url TEXT")
    connection.execute("CREATE INDEX IF NOT EXISTS workspace_media_site ON workspace_media(site, state)")
    connection.execute("CREATE TABLE IF NOT EXISTS workspace_history (site TEXT PRIMARY KEY)")


def record(connection: sqlite3.Connection, site: str, kind: str, action: str, label: object,
           source: str = "dashboard") -> None:
    initialize(connection)
    connection.execute(
        """INSERT INTO workspace_activity (site, kind, action, label, source, created_at)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (site, kind, action, str(label or "").strip()[:240], source, now()),
    )


def record_change(site: str, kind: str, action: str, label: object) -> None:
    with db.project_write() as connection:
        record(connection, site, kind, action, label)


def require_workspace(username: str, user: dict = Depends(auth.require_auth)) -> str:
    if not user.get("bound_username"):
        raise HTTPException(400, "请先绑定用户名")
    if user["bound_username"] != username:
        raise HTTPException(403, "只能管理当前账号绑定的站点")
    return username


def private(response: Response) -> None:
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Vary"] = "Authorization"


@router.get("/activity")
def activity(
    response: Response, site: str = Depends(require_workspace),
    kind: str | None = Query(None, pattern="^(project|timeline|media|settings)$"),
    before: int | None = Query(None, ge=1), limit: int = Query(30, ge=1, le=100),
) -> dict:
    private(response)
    with db.project_write() as connection:
        initialize(connection)
        rows = connection.execute(
            """SELECT id, kind, action, label, source, created_at FROM workspace_activity
               WHERE site = ? AND (? IS NULL OR kind = ?) AND (? IS NULL OR id < ?)
               ORDER BY id DESC LIMIT ?""",
            (site, kind, kind, before, before, limit + 1),
        ).fetchall()
    return {"data": [dict(row) for row in rows[:limit]], "next": rows[limit - 1]["id"] if len(rows) > limit else None}


def register_image(connection: sqlite3.Connection, site: str, name: str, url: str,
                   content_type: str, size: int, category: str, created_at: str,
                   *, cos_key: str | None = None, local_url: str | None = None) -> None:
    if not url or not (url.startswith(("https://", "http://", "/uploads/"))):
        return
    asset_id = hashlib.sha256(f"{site}\n{url}".encode()).hexdigest()
    connection.execute(
        """INSERT INTO workspace_media
           (id, site, name, url, content_type, size, category, created_at, cos_key, local_url)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
               cos_key = COALESCE(workspace_media.cos_key, excluded.cos_key),
               local_url = COALESCE(workspace_media.local_url, excluded.local_url)""",
        (asset_id, site, name[:255], url, content_type, size, category, created_at, cos_key, local_url),
    )


def import_history(connection: sqlite3.Connection, site: str) -> None:
    if not connection.execute("INSERT OR IGNORE INTO workspace_history VALUES (?)", (site,)).rowcount:
        return
    for item in notifications.uploads_for_user(site):
        url = item.get("url") or item.get("local_url")
        if not isinstance(url, str):
            continue
        name = str(item.get("original_filename") or item.get("stored_filename") or "图片")
        kind = SUFFIX_TYPES.get(Path(urlsplit(url).path).suffix.lower(), "")
        if kind in TYPES:
            register_image(connection, site, name, url, kind, int(item.get("size") or 0),
                           str(item.get("category") or "images"), str(item.get("uploaded_at") or ""),
                           local_url=item.get("local_url") if isinstance(item.get("local_url"), str) else None)
    columns = {column["name"] for column in connection.execute("PRAGMA table_info(agent_assets)")}
    if "verified" not in columns:
        return
    redirects = db.read_json("_system", "agent_cos_redirects.json")
    rows = connection.execute(
        """SELECT a.path, a.cos_key, a.content_type, a.byte_count
           FROM agent_assets a JOIN agent_keys k ON a.key_id = k.id WHERE k.site = ? AND a.verified = 1""",
        (site,),
    )
    for row in rows:
        url = row["path"] if row["cos_key"] else redirects.get(row["path"])
        if not isinstance(url, str):
            continue
        path = urlsplit(url).path
        label = Path(path).name
        kind = row["content_type"] or SUFFIX_TYPES.get(Path(path).suffix.lower(), "")
        if kind in TYPES:
            register_image(connection, site, label, url, kind, int(row["byte_count"] or 0), "agent-projects", "",
                           cos_key=row["cos_key"], local_url=row["path"] if not row["cos_key"] else None)


def rename_site(connection: sqlite3.Connection, old: str, new: str) -> None:
    connection.execute("UPDATE workspace_media SET site = ? WHERE site = ?", (new, old))
    connection.execute("UPDATE workspace_activity SET site = ? WHERE site = ?", (new, old))
    connection.execute("INSERT OR IGNORE INTO workspace_history VALUES (?)", (new,))
    record(connection, new, "settings", "rename", new)


def delete_site(connection: sqlite3.Connection, site: str) -> None:
    initialize(connection)
    connection.execute("DELETE FROM workspace_media WHERE site = ?", (site,))
    connection.execute("DELETE FROM workspace_activity WHERE site = ?", (site,))
    connection.execute("INSERT OR IGNORE INTO workspace_history VALUES (?)", (site,))


def timeline_label(item: dict) -> object:
    project = item.get("project")
    return item.get("title") or item.get("description") or (project.get("name") if isinstance(project, dict) else None) or item.get("id")


def public_media(row: sqlite3.Row) -> dict:
    fields = ("id", "name", "url", "content_type", "size", "category", "created_at", "archived")
    return {key: bool(row[key]) if key == "archived" else row[key] for key in fields}


@router.get("/media")
def media_list(
    response: Response, site: str = Depends(require_workspace), archived: bool = False,
    q: str = Query("", max_length=160), offset: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=100),
) -> dict:
    private(response)
    with db.project_write() as connection:
        initialize(connection)
        import_history(connection, site)
        match = q.strip().lower()
        rows = connection.execute(
            """SELECT * FROM workspace_media WHERE site = ? AND state = 'ready' AND archived = ?
               AND (instr(lower(name), ?) > 0 OR instr(lower(category), ?) > 0 OR ? = '')
               ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?""",
            (site, int(archived), match, match, match, limit + 1, offset),
        ).fetchall()
    return {"data": [public_media(row) for row in rows[:limit]], "next": offset + limit if len(rows) > limit else None}


class ReserveMedia(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    content_type: str
    size: int = Field(gt=0, le=MAX_IMAGE_BYTES)


class EditMedia(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=255)
    archived: bool | None = None


@router.post("/media", status_code=201)
def reserve(payload: ReserveMedia, response: Response, site: str = Depends(require_workspace)) -> dict:
    private(response)
    if payload.content_type not in TYPES or not payload.name.strip():
        raise HTTPException(422, "请选择 PNG、JPEG、WEBP 或 GIF 图片")
    asset_id = secrets.token_hex(16)
    filename = asset_id + TYPES[payload.content_type]
    local = allow_local_upload()
    key = None
    if local:
        upload = {"method": "PUT", "url": f"/api/admin/{site}/media/{asset_id}/local", "headers": {}}
        url = f"/uploads/{site}/media-library/{filename}"
    else:
        try:
            key = build_cos_key(site, "media-library", filename)
            upload = sign_cos_upload(key, payload.content_type, payload.size, UPLOAD_TTL)
            url = public_cos_url(key)
        except CosConfigError as exc:
            raise HTTPException(503, "媒体库 COS 暂不可用") from exc
    with db.project_write() as connection:
        initialize(connection)
        connection.execute("DELETE FROM workspace_media WHERE site = ? AND state = 'pending' AND expires_at < ?",
                           (site, int(time.time())))
        count = connection.execute("SELECT COUNT(*) FROM workspace_media WHERE site = ? AND state = 'pending'",
                                   (site,)).fetchone()[0]
        if count >= 40:
            raise HTTPException(409, "待确认上传过多，请稍后重试")
        connection.execute(
            """INSERT INTO workspace_media
               (id, site, name, url, content_type, size, category, created_at, cos_key, state, expires_at)
               VALUES (?, ?, ?, ?, ?, ?, 'media-library', ?, ?, 'pending', ?)""",
            (asset_id, site, payload.name.strip(), url, payload.content_type, payload.size, now(), key,
             int(time.time()) + UPLOAD_TTL),
        )
    return {"asset_id": asset_id, "upload": {**upload, "local": local}}


def asset_for(connection: sqlite3.Connection, site: str, asset_id: str) -> sqlite3.Row:
    row = connection.execute("SELECT * FROM workspace_media WHERE id = ? AND site = ?", (asset_id, site)).fetchone()
    if row is None:
        raise HTTPException(404, "图片记录不存在")
    return row


def finish(connection: sqlite3.Connection, row: sqlite3.Row) -> dict:
    if row["state"] == "deleted":
        raise HTTPException(410, "图片已删除")
    if row["state"] != "ready":
        connection.execute("UPDATE workspace_media SET state = 'ready', created_at = ? WHERE id = ?", (now(), row["id"]))
        record(connection, row["site"], "media", "upload", row["name"])
    return public_media(asset_for(connection, row["site"], row["id"]))


@router.post("/media/{asset_id}/complete")
async def complete(asset_id: str, response: Response, site: str = Depends(require_workspace)) -> dict:
    private(response)
    with db.project_write() as connection:
        initialize(connection)
        row = asset_for(connection, site, asset_id)
        if row["state"] == "ready":
            return {"data": public_media(row)}
    if row["state"] == "deleted":
        raise HTTPException(410, "图片已删除")
    if row["cos_key"] is None:
        raise HTTPException(409, "图片尚未上传")
    try:
        matches = await asyncio.to_thread(cos_upload_matches, row["cos_key"], row["content_type"], row["size"])
    except (CosConfigError, CosUploadError) as exc:
        raise HTTPException(503, "暂时无法核验 COS 图片") from exc
    if not matches:
        raise HTTPException(409, "图片尚未上传或大小与类型不符")
    with db.project_write() as connection:
        return {"data": finish(connection, asset_for(connection, site, asset_id))}


def image_header(data: bytes, content_type: str) -> bool:
    if content_type == "image/webp":
        return data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    signatures = {"image/png": (b"\x89PNG\r\n\x1a\n",), "image/jpeg": (b"\xff\xd8\xff",),
                  "image/gif": (b"GIF87a", b"GIF89a")}
    return data.startswith(signatures[content_type])


@router.put("/media/{asset_id}/local")
async def local_upload(asset_id: str, request: Request, site: str = Depends(require_workspace)) -> dict:
    if not allow_local_upload():
        raise HTTPException(404, "本地上传未开启")
    with db.project_write() as connection:
        initialize(connection)
        row = asset_for(connection, site, asset_id)
    if row["state"] == "ready":
        return {"data": public_media(row)}
    if row["state"] == "deleted":
        raise HTTPException(410, "图片已删除")
    if row["cos_key"] is not None or row["expires_at"] < time.time():
        raise HTTPException(409, "上传请求已失效")
    destination = db.DATA_DIR / row["url"].lstrip("/")
    destination.parent.mkdir(parents=True, exist_ok=True)
    temp = destination.with_suffix(f".{secrets.token_hex(8)}.tmp")
    written = 0
    header = bytearray()
    try:
        with temp.open("wb") as file:
            async for chunk in request.stream():
                written += len(chunk)
                if written > row["size"]:
                    raise HTTPException(413, "文件大小超出预留值")
                if len(header) < 16:
                    header.extend(chunk[:16 - len(header)])
                file.write(chunk)
        if written != row["size"] or not image_header(header, row["content_type"]):
            raise HTTPException(422, "文件类型或大小不符")
        with db.project_write() as connection:
            current = asset_for(connection, site, asset_id)
            if current["state"] != "ready":
                temp.replace(destination)
            return {"data": finish(connection, current)}
    finally:
        temp.unlink(missing_ok=True)


@router.patch("/media/{asset_id}")
def edit_media(asset_id: str, payload: EditMedia, response: Response, site: str = Depends(require_workspace)) -> dict:
    private(response)
    with db.project_write() as connection:
        initialize(connection)
        row = asset_for(connection, site, asset_id)
        if row["state"] != "ready":
            raise HTTPException(404, "图片记录不存在")
        name = row["name"] if payload.name is None else payload.name.strip()
        if not name:
            raise HTTPException(422, "请输入图片名称")
        archived = row["archived"] if payload.archived is None else int(payload.archived)
        connection.execute("UPDATE workspace_media SET name = ?, archived = ? WHERE id = ?", (name, archived, asset_id))
        if name != row["name"]:
            record(connection, site, "media", "rename", name)
        if archived != row["archived"]:
            record(connection, site, "media", "archive" if archived else "restore", name)
        return {"data": public_media(asset_for(connection, site, asset_id))}


def local_media_path(url: str | None) -> Path | None:
    if not url:
        return None
    parsed = urlsplit(url)
    if parsed.netloc and not (allow_local_upload() and parsed.hostname in {"127.0.0.1", "localhost", "::1"}):
        return None
    path = unquote(parsed.path)
    parts = path.lstrip("/").split("/")
    if len(parts) != 4 or parts[0] != "uploads" or any(part in {"", ".", ".."} for part in parts) or "\\" in path:
        return None
    root = (db.DATA_DIR / "uploads").resolve()
    file = root.joinpath(*parts[1:]).resolve()
    return file if file.is_relative_to(root) else None


def media_deleted(connection: sqlite3.Connection, site: str, url: str) -> bool:
    initialize(connection)
    return connection.execute(
        "SELECT 1 FROM workspace_media WHERE site = ? AND url = ? AND state = 'deleted' LIMIT 1",
        (site, url),
    ).fetchone() is not None


def deleted_media_urls(connection: sqlite3.Connection, site: str) -> set[str]:
    initialize(connection)
    return {row["url"] for row in connection.execute(
        "SELECT url FROM workspace_media WHERE site = ? AND state = 'deleted'", (site,),
    )}


@router.delete("/media/{asset_id}", status_code=204, response_class=Response)
def delete_media(asset_id: str, site: str = Depends(require_workspace)) -> Response:
    with db.project_write() as connection:
        initialize(connection)
        row = asset_for(connection, site, asset_id)
    if row["state"] == "deleted":
        return Response(status_code=204)
    if row["state"] != "ready":
        raise HTTPException(404, "图片记录不存在")

    public_file = local_media_path(row["url"])
    local_file = local_media_path(row["local_url"]) or public_file
    if local_file is None and row["category"] not in {"agent-projects", "media-library"}:
        entry = next((item for item in notifications.uploads_for_user(site) if item.get("url") == row["url"]), None)
        if entry and isinstance(entry.get("local_url"), str):
            local_file = local_media_path(entry["local_url"])
    key = row["cos_key"]
    if not key and public_file is None:
        try:
            key = cos_key_from_url(row["url"])
            if key is None and local_file is not None:
                root = (db.DATA_DIR / "uploads").resolve()
                historical_key = build_cos_key(*local_file.relative_to(root).parts)
                if unquote(urlsplit(row["url"]).path).endswith("/" + historical_key):
                    key = historical_key
        except CosConfigError as exc:
            raise HTTPException(503, "对象存储暂不可用，请稍后重试") from exc
        if not key:
            raise HTTPException(409, "无法确认这张历史图片的对象存储位置")
    if not key and local_file is None:
        raise HTTPException(409, "无法确认图片的存储位置")

    try:
        if key:
            delete_cos_object(key)
        if local_file:
            local_file.unlink(missing_ok=True)
    except (CosConfigError, CosUploadError, OSError) as exc:
        raise HTTPException(503, "图片暂时无法删除，请稍后重试") from exc

    with db.project_write() as connection:
        updated = connection.execute(
            "UPDATE workspace_media SET state = 'deleted' WHERE id = ? AND site = ? AND state = 'ready'",
            (asset_id, site),
        )
        if updated.rowcount:
            record(connection, site, "media", "delete", row["name"])
    return Response(status_code=204)
