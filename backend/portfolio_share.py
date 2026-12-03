"""Manage share links for a site's portfolio."""
import json
import re
import secrets
import sqlite3
from string import ascii_letters, ascii_uppercase, digits

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

import db
import workspace

router = APIRouter(prefix="/api/admin/{username}/portfolio-shares", tags=["分享作品集"])
TOKEN_PATTERN = re.compile(r"[A-Z][A-Za-z0-9]{5}")
TOKEN_ALPHABET = ascii_letters + digits
SHARE_HEADERS = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
}


class ShareScope(BaseModel):
    project_ids: list[str] | None = Field(min_length=1)


class CreateShare(ShareScope):
    project_ids: list[str] | None = Field(default=None, min_length=1)


def initialize(connection: sqlite3.Connection) -> None:
    connection.execute("""
        CREATE TABLE IF NOT EXISTS portfolio_shares (
            token TEXT PRIMARY KEY, site TEXT, project_ids TEXT, created_at TEXT NOT NULL
        )
    """)
    connection.execute(
        "CREATE INDEX IF NOT EXISTS portfolio_shares_site ON portfolio_shares(site, created_at DESC)"
    )


def share_info(row: sqlite3.Row) -> dict:
    return {
        "token": row["token"],
        "project_ids": json.loads(row["project_ids"]) if row["project_ids"] is not None else None,
        "created_at": row["created_at"],
    }


def resolve_share(connection: sqlite3.Connection, token: str) -> sqlite3.Row | None:
    if not TOKEN_PATTERN.fullmatch(token):
        return None
    initialize(connection)
    row = connection.execute("SELECT * FROM portfolio_shares WHERE token = ?", (token,)).fetchone()
    return row if row and row["site"] and db.user_exists(row["site"]) else None


def revoke_site(connection: sqlite3.Connection, site: str) -> None:
    initialize(connection)
    connection.execute("UPDATE portfolio_shares SET site = NULL, project_ids = NULL WHERE site = ?", (site,))


def validate_project_ids(site: str, project_ids: list[str] | None) -> list[str] | None:
    if project_ids is None:
        return None

    records = db.read_json(site, "projects.json")
    available = {
        project["id"] for project in (records if isinstance(records, list) else [])
        if isinstance(project, dict) and isinstance(project.get("id"), str)
    }
    if not available.issuperset(project_ids):
        raise HTTPException(422, "选中的作品已不存在或不属于当前站点")
    return list(dict.fromkeys(project_ids))


@router.get("")
def read_links(response: Response, site: str = Depends(workspace.require_workspace)) -> dict:
    workspace.private(response)
    with db.project_write() as connection:
        initialize(connection)
        rows = connection.execute(
            "SELECT * FROM portfolio_shares WHERE site = ? ORDER BY created_at DESC",
            (site,),
        ).fetchall()
        return {"data": [share_info(row) for row in rows]}


@router.post("", status_code=201)
def create_link(payload: CreateShare, response: Response, site: str = Depends(workspace.require_workspace)) -> dict:
    workspace.private(response)
    with db.project_write() as connection:
        if not db.user_exists(site):
            raise HTTPException(404, "作品集不存在")
        project_ids = validate_project_ids(site, payload.project_ids)
        stored_ids = json.dumps(project_ids) if project_ids is not None else None

        initialize(connection)
        created_at = workspace.now()
        while True:
            token = secrets.choice(ascii_uppercase) + "".join(secrets.choice(TOKEN_ALPHABET) for _ in range(5))
            inserted = connection.execute(
                """INSERT INTO portfolio_shares (token, site, project_ids, created_at) VALUES (?, ?, ?, ?)
                   ON CONFLICT(token) DO NOTHING""",
                (token, site, stored_ids, created_at),
            )
            if inserted.rowcount:
                return {"token": token, "project_ids": project_ids, "created_at": created_at}


@router.patch("/{token}")
def update_link(token: str, payload: ShareScope, response: Response, site: str = Depends(workspace.require_workspace)) -> dict:
    workspace.private(response)
    with db.project_write() as connection:
        initialize(connection)
        row = connection.execute(
            "SELECT token, created_at FROM portfolio_shares WHERE site = ? AND token = ?", (site, token)
        ).fetchone()
        if row is None:
            raise HTTPException(404, "分享链接不存在")

        project_ids = validate_project_ids(site, payload.project_ids)
        connection.execute(
            "UPDATE portfolio_shares SET project_ids = ? WHERE token = ?",
            (json.dumps(project_ids) if project_ids is not None else None, token),
        )
        return {**dict(row), "project_ids": project_ids}


@router.delete("/{token}", status_code=204)
def revoke_link(token: str, site: str = Depends(workspace.require_workspace)) -> Response:
    with db.project_write() as connection:
        initialize(connection)
        updated = connection.execute(
            "UPDATE portfolio_shares SET site = NULL, project_ids = NULL WHERE site = ? AND token = ?",
            (site, token),
        )
        if not updated.rowcount:
            raise HTTPException(404, "分享链接不存在")
    response = Response(status_code=204)
    workspace.private(response)
    return response
