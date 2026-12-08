"""SQLite storage for recipes, runs and the step cache. Deliberately small."""

from __future__ import annotations

import json
import sqlite3
import threading
import time
from typing import Any

from .config import get_settings
from .models import Recipe, RunState

_lock = threading.Lock()


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(get_settings().db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


_db = _conn()
_db.executescript(
    """
    create table if not exists recipes (id text primary key, body text not null, updated_at real not null);
    create table if not exists runs (id text primary key, recipe_id text, body text not null, created_at real not null);
    create table if not exists step_cache (key text primary key, body text not null, created_at real not null);
    """
)


def save_recipe(recipe: Recipe) -> Recipe:
    now = time.time()
    recipe.created_at = recipe.created_at or now
    recipe.updated_at = now
    with _lock:
        _db.execute(
            "insert into recipes (id, body, updated_at) values (?, ?, ?) "
            "on conflict(id) do update set body = excluded.body, updated_at = excluded.updated_at",
            (recipe.id, recipe.model_dump_json(), now),
        )
        _db.commit()
    return recipe


def list_recipes() -> list[Recipe]:
    rows = _db.execute("select body from recipes order by updated_at desc").fetchall()
    return [Recipe.model_validate_json(r["body"]) for r in rows]


def get_recipe(recipe_id: str) -> Recipe | None:
    row = _db.execute("select body from recipes where id = ?", (recipe_id,)).fetchone()
    return Recipe.model_validate_json(row["body"]) if row else None


def delete_recipe(recipe_id: str) -> None:
    with _lock:
        _db.execute("delete from recipes where id = ?", (recipe_id,))
        _db.commit()


def save_run(run: RunState) -> None:
    with _lock:
        _db.execute(
            "insert into runs (id, recipe_id, body, created_at) values (?, ?, ?, ?) "
            "on conflict(id) do update set body = excluded.body",
            (run.id, run.recipe_id, run.model_dump_json(), run.created_at),
        )
        _db.commit()


def get_run(run_id: str) -> RunState | None:
    row = _db.execute("select body from runs where id = ?", (run_id,)).fetchone()
    return RunState.model_validate_json(row["body"]) if row else None


def list_runs(recipe_id: str | None = None, limit: int = 20) -> list[RunState]:
    if recipe_id:
        rows = _db.execute(
            "select body from runs where recipe_id = ? order by created_at desc limit ?", (recipe_id, limit)
        ).fetchall()
    else:
        rows = _db.execute("select body from runs order by created_at desc limit ?", (limit,)).fetchall()
    return [RunState.model_validate_json(r["body"]) for r in rows]


def cache_get(key: str) -> dict[str, Any] | None:
    row = _db.execute("select body from step_cache where key = ?", (key,)).fetchone()
    return json.loads(row["body"]) if row else None


def cache_put(key: str, body: dict[str, Any]) -> None:
    with _lock:
        _db.execute(
            "insert or replace into step_cache (key, body, created_at) values (?, ?, ?)",
            (key, json.dumps(body), time.time()),
        )
        _db.commit()
