"""Bearer-token authentication and permission checks.

Access tokens are short-lived JWTs issued by the auth module (password + TOTP for
staff, phone OTP for citizens). Each request re-reads the principal from
PostgreSQL, so a suspended account or a changed role takes effect immediately,
and permissions always come from the database's role_permissions table.
"""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from functools import wraps
from typing import Callable, Literal

import jwt
from flask import current_app, g, request

from .errors import ApiError

ActorKind = Literal["staff", "agent", "citizen"]
ACCESS_TOKEN_TTL_SECONDS = 15 * 60


@dataclass(frozen=True)
class Actor:
    user_id: uuid.UUID
    kind: ActorKind                    # staff = national role, agent = collection-point role
    permissions: frozenset[str] = field(default_factory=frozenset)
    role_code: str | None = None
    staff_number: str | None = None
    collection_point_id: uuid.UUID | None = None

    @property
    def is_admin(self) -> bool:
        return self.kind in ("staff", "agent")

    def can(self, permission: str) -> bool:
        return permission in self.permissions


def issue_access_token(user_id: uuid.UUID, principal: Literal["admin", "citizen"], *, secret: str,
                       issuer: str, audience: str, ttl: int = ACCESS_TOKEN_TTL_SECONDS) -> str:
    """Used by the auth module after a successful login (and by tests)."""
    now = int(time.time())
    claims = {"sub": str(user_id), "typ": principal, "iss": issuer, "aud": audience,
              "iat": now, "nbf": now, "exp": now + ttl, "jti": uuid.uuid4().hex}
    return jwt.encode(claims, secret, algorithm="HS256")


_UNAUTHORIZED = ApiError(401, "UNAUTHORIZED", "Please sign in again.", {"WWW-Authenticate": "Bearer"})


def _decode(token: str) -> dict:
    cfg = current_app.extensions["rangisha"].config
    if not cfg.jwt_secret:
        raise ApiError(503, "AUTH_NOT_CONFIGURED", "Sign-in is not available right now.")
    try:
        return jwt.decode(token, cfg.jwt_secret, algorithms=["HS256"], audience=cfg.jwt_audience,
                          issuer=cfg.jwt_issuer, options={"require": ["exp", "iat", "sub", "typ", "jti"]},
                          leeway=10)
    except jwt.PyJWTError:
        raise _UNAUTHORIZED from None


def load_actor() -> Actor:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer ") or len(header) > 4096:
        raise _UNAUTHORIZED
    claims = _decode(header[7:].strip())
    try:
        user_id = uuid.UUID(claims["sub"])
    except ValueError:
        raise _UNAUTHORIZED from None

    db = current_app.extensions["rangisha"].db
    with db.for_auth() as conn:
        if claims["typ"] == "admin":
            row = conn.execute(
                """SELECT a.staff_number, a.collection_point_id, r.code AS role_code,
                          r.requires_collection_point,
                          array(SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id
                                WHERE rp.role_id = a.role_id) AS permissions
                   FROM admins a JOIN roles r ON r.id = a.role_id
                   WHERE a.user_id = %s AND a.status = 'ACTIVE'
                     AND (a.locked_until IS NULL OR a.locked_until < now())""",
                (user_id,),
            ).fetchone()
            if row is None:
                raise _UNAUTHORIZED
            return Actor(user_id=user_id, kind="agent" if row["requires_collection_point"] else "staff",
                         permissions=frozenset(row["permissions"]), role_code=row["role_code"],
                         staff_number=row["staff_number"], collection_point_id=row["collection_point_id"])
        if claims["typ"] == "citizen":
            row = conn.execute("SELECT 1 FROM users WHERE id = %s AND status = 'ACTIVE'", (user_id,)).fetchone()
            if row is None:
                raise _UNAUTHORIZED
            return Actor(user_id=user_id, kind="citizen")
    raise _UNAUTHORIZED


def require_auth(fn: Callable) -> Callable:
    @wraps(fn)
    def wrapper(*args, **kwargs):
        g.actor = load_actor()
        return fn(*args, **kwargs)
    return wrapper


def require_permission(permission: str) -> Callable[[Callable], Callable]:
    def decorator(fn: Callable) -> Callable:
        @wraps(fn)
        def wrapper(*args, **kwargs):
            actor = load_actor()
            g.actor = actor
            if not actor.can(permission):
                from . import audit  # local import: audit imports Actor from here
                with current_app.extensions["rangisha"].db.as_actor(actor) as conn:
                    audit.write(conn, actor, "access.denied", details={"permission": permission,
                                                                       "endpoint": request.endpoint or ""})
                raise ApiError(403, "FORBIDDEN", "Your role does not allow this action.")
            return fn(*args, **kwargs)
        return wrapper
    return decorator
