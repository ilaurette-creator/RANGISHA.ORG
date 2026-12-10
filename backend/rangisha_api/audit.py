"""Writes to the append-only, hash-chained audit log.

Only references and codes go into `details`: never names, document numbers,
dates of birth, phone numbers or file contents. The chain trigger takes a lock,
so call this as the LAST statement of a transaction.
"""
from __future__ import annotations

import json
from typing import Any
from uuid import UUID

import psycopg
from flask import has_request_context, request

from .auth import Actor

_ALLOWED_DETAIL_TYPES = (str, int, float, bool, type(None))


def _actor_type(actor: Actor | None) -> str:
    if actor is None:
        return "SYSTEM"
    return "CITIZEN" if actor.kind == "citizen" else "ADMIN"


def write(conn: psycopg.Connection, actor: Actor | None, action: str,
          entity_type: str | None = None, entity_id: UUID | str | None = None,
          details: dict[str, Any] | None = None) -> None:
    details = details or {}
    for key, value in details.items():
        if not isinstance(value, _ALLOWED_DETAIL_TYPES):
            raise TypeError(f"audit detail {key!r} must be a scalar")
    ip = ua = request_id = None
    if has_request_context():
        ip = request.remote_addr
        ua = (request.user_agent.string or "")[:300] or None
        request_id = request.environ.get("rangisha.request_id")
    conn.execute(
        """INSERT INTO audit_logs (actor_type, actor_user_id, action, entity_type, entity_id,
                                   request_id, ip_address, user_agent, details)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb)""",
        (_actor_type(actor), str(actor.user_id) if actor else None, action,
         entity_type, str(entity_id) if entity_id else None, request_id, ip, ua, json.dumps(details)),
    )
