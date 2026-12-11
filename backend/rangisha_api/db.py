"""PostgreSQL access with the actor context that row-level security relies on.

Two pools, matching the database roles in database/00_roles.sql:
  * app    (rangisha_app)    every request runs as the signed-in actor; RLS applies.
  * worker (rangisha_worker) system jobs: promoting scanned images, matching.

Every transaction sets rangisha.actor_id / rangisha.actor_kind with
set_config(..., is_local => true), so the values vanish at COMMIT and can never
leak into the next request that reuses the pooled connection.
"""
from __future__ import annotations

from contextlib import contextmanager
from typing import TYPE_CHECKING, Iterator

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

if TYPE_CHECKING:
    from .auth import Actor


class Database:
    def __init__(self, app_dsn: str, worker_dsn: str, *, min_size: int = 1, max_size: int = 10):
        def configure(conn: psycopg.Connection) -> None:
            conn.autocommit = True  # transactions are opened explicitly below
            conn.execute("SET search_path = rangisha, pg_catalog")
            conn.execute("SET default_transaction_isolation = 'read committed'")

        self._app = ConnectionPool(app_dsn, min_size=min_size, max_size=max_size, configure=configure,
                                   kwargs={"row_factory": dict_row}, open=True)
        self._worker = ConnectionPool(worker_dsn, min_size=min_size, max_size=max_size, configure=configure,
                                      kwargs={"row_factory": dict_row}, open=True)

    def close(self) -> None:
        self._app.close()
        self._worker.close()

    @contextmanager
    def as_actor(self, actor: "Actor") -> Iterator[psycopg.Connection]:
        """A transaction on the app pool, scoped by RLS to this actor."""
        with self._app.connection() as conn, conn.transaction():
            conn.execute(
                "SELECT set_config('rangisha.actor_id', %s, true), set_config('rangisha.actor_kind', %s, true)",
                (str(actor.user_id), actor.kind),
            )
            yield conn

    @contextmanager
    def for_auth(self) -> Iterator[psycopg.Connection]:
        """Short transaction used only to load the signed-in principal."""
        with self._app.connection() as conn, conn.transaction():
            conn.execute("SELECT set_config('rangisha.actor_kind', 'auth', true)")
            yield conn

    @contextmanager
    def as_system(self) -> Iterator[psycopg.Connection]:
        """A transaction on the worker pool (background/system steps only)."""
        with self._worker.connection() as conn, conn.transaction():
            yield conn
