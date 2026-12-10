"""Match review for staff holding match:review (Document Reviewers).

GET  /api/v1/matches                 review queue (masked; strongest first)
GET  /api/v1/matches/<id>            one candidate (masked)
POST /api/v1/matches/<id>/confirm    a human confirms the documents LOOK like the same one
POST /api/v1/matches/<id>/dismiss    a human rejects the candidate (reason required)

Confirming is not ownership: it only lets the owner see that a document may be
theirs and start a recovery request, which is verified separately.
"""
from __future__ import annotations

import uuid

import psycopg
from flask import Blueprint, current_app, g, jsonify, request

from .. import audit
from ..auth import require_permission
from ..errors import ApiError

bp = Blueprint("matches", __name__, url_prefix="/api/v1/matches")

DISMISS_REASONS = {"DIFFERENT_PERSON", "DIFFERENT_DOCUMENT", "INSUFFICIENT_EVIDENCE", "DUPLICATE", "OTHER"}
STATUSES = {"PENDING_REVIEW", "CONFIRMED", "DISMISSED"}

# Masked view only: references, last 4 characters, districts, dates. Never names,
# encrypted fields or hashes.
_SELECT = """
SELECT m.id, m.status, m.score, m.strength, m.method, m.reasons, m.dismiss_reason, m.review_note,
       m.created_at, m.reviewed_at, ra.staff_number AS reviewed_by,
       t.code AS document_type, t.name_en AS document_type_name,
       l.reference_code AS lost_reference, l.doc_number_last4 AS lost_last4,
       l.lost_from, l.lost_to, ld.name AS lost_district,
       f.reference_code AS found_reference, f.doc_number_last4 AS found_last4,
       f.found_on, fd.name AS found_district, cp.name AS collection_point
FROM document_matches m
JOIN document_types t   ON t.id = m.document_type_id
JOIN lost_documents l   ON l.id = m.lost_document_id
JOIN found_documents f  ON f.id = m.found_document_id
LEFT JOIN districts ld  ON ld.id = l.district_id
JOIN districts fd       ON fd.id = f.district_id
LEFT JOIN collection_points cp ON cp.id = f.collection_point_id
LEFT JOIN admins ra     ON ra.user_id = m.reviewed_by_admin_id
"""


def _mask(last4: str | None) -> str | None:
    return f"•••• {last4}" if last4 else None


def _dto(r: dict) -> dict:
    return {
        "id": str(r["id"]),
        "status": r["status"],
        "score": float(r["score"]),
        "strength": r["strength"],
        "method": r["method"],
        "reasons": r["reasons"],
        "documentType": r["document_type"],
        "documentTypeName": r["document_type_name"],
        "lost": {"reference": r["lost_reference"], "number": _mask(r["lost_last4"]),
                 "lostFrom": r["lost_from"].isoformat(), "lostTo": r["lost_to"].isoformat(),
                 "district": r["lost_district"]},
        "found": {"reference": r["found_reference"], "number": _mask(r["found_last4"]),
                  "foundOn": r["found_on"].isoformat(), "district": r["found_district"],
                  "collectionPoint": r["collection_point"]},
        "dismissReason": r["dismiss_reason"],
        "reviewNote": r["review_note"],
        "reviewedBy": r["reviewed_by"],
        "createdAt": r["created_at"].isoformat(),
        "reviewedAt": r["reviewed_at"].isoformat() if r["reviewed_at"] else None,
    }


def _no_store(response):
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.get("")
@require_permission("match:review")
def queue():
    status = request.args.get("status", "PENDING_REVIEW")
    strength = request.args.get("strength")
    if status not in STATUSES or strength not in (None, "STRONG", "POSSIBLE"):
        raise ApiError(422, "INVALID_FILTER", "Unknown status or strength.")
    try:
        page = max(1, int(request.args.get("page", 1)))
        size = min(100, max(1, int(request.args.get("pageSize", 20))))
    except ValueError:
        raise ApiError(422, "INVALID_FILTER", "page and pageSize must be numbers.") from None
    db = current_app.extensions["rangisha"].db
    with db.as_actor(g.actor) as conn:
        where = "WHERE m.status = %(status)s AND (%(strength)s::text IS NULL OR m.strength = %(strength)s)"
        total = conn.execute(f"SELECT count(*) AS n FROM document_matches m {where}",
                             {"status": status, "strength": strength}).fetchone()["n"]
        rows = conn.execute(f"{_SELECT} {where} ORDER BY m.score DESC, m.created_at LIMIT %(size)s OFFSET %(off)s",
                            {"status": status, "strength": strength, "size": size,
                             "off": (page - 1) * size}).fetchall()
    return _no_store(jsonify({"items": [_dto(r) for r in rows], "page": page, "pageSize": size, "total": total}))


def _get(conn: psycopg.Connection, match_id: uuid.UUID) -> dict:
    row = conn.execute(f"{_SELECT} WHERE m.id = %s", (match_id,)).fetchone()
    if row is None:
        raise ApiError(404, "NOT_FOUND", "Match not found.")
    return row


@bp.get("/<uuid:match_id>")
@require_permission("match:review")
def detail(match_id: uuid.UUID):
    with current_app.extensions["rangisha"].db.as_actor(g.actor) as conn:
        return _no_store(jsonify(_dto(_get(conn, match_id))))


def _lock(conn: psycopg.Connection, match_id: uuid.UUID) -> dict:
    row = conn.execute(
        """SELECT m.id, m.status, m.lost_document_id, m.found_document_id,
                  l.owner_user_id, l.status AS lost_status, f.finder_user_id, f.status AS found_status
           FROM document_matches m
           JOIN lost_documents l  ON l.id = m.lost_document_id
           JOIN found_documents f ON f.id = m.found_document_id
           WHERE m.id = %s FOR UPDATE OF m""", (match_id,)).fetchone()
    if row is None:
        raise ApiError(404, "NOT_FOUND", "Match not found.")
    if g.actor.user_id in (row["owner_user_id"], row["finder_user_id"]):
        raise ApiError(403, "CONFLICT_OF_INTEREST", "You cannot decide a match on your own report or find.")
    return row


def _note() -> str | None:
    note = ((request.get_json(silent=True) or {}).get("note") or "").strip()
    if len(note) > 500:
        raise ApiError(422, "NOTE_TOO_LONG", "The note may be at most 500 characters.")
    return note or None


@bp.post("/<uuid:match_id>/confirm")
@require_permission("match:review")
def confirm(match_id: uuid.UUID):
    ext = current_app.extensions["rangisha"]
    note = _note()
    with ext.db.as_actor(g.actor) as conn:
        m = _lock(conn, match_id)
        if m["status"] != "PENDING_REVIEW":
            raise ApiError(409, "ALREADY_DECIDED", "This match has already been decided.")
        if m["found_status"] not in ("AVAILABLE", "MATCHED") or m["lost_status"] not in ("OPEN", "POSSIBLE_MATCH"):
            raise ApiError(409, "INVALID_STATE", "The report or the document is no longer open for matching.")
        conn.execute(
            """UPDATE document_matches SET status = 'CONFIRMED', reviewed_by_admin_id = %s, reviewed_at = now(),
                      review_note = %s WHERE id = %s""", (g.actor.user_id, note, match_id))
        if m["lost_status"] == "OPEN":
            conn.execute("UPDATE lost_documents SET status = 'POSSIBLE_MATCH' WHERE id = %s", (m["lost_document_id"],))
        if m["found_status"] == "AVAILABLE":
            conn.execute("UPDATE found_documents SET status = 'MATCHED' WHERE id = %s", (m["found_document_id"],))
        audit.write(conn, g.actor, "match.confirm", "document_match", match_id, {})
        result = _dto(_get(conn, match_id))
    ext.notifier.possible_match_confirmed(m["lost_document_id"])   # after commit
    return _no_store(jsonify(result))


@bp.post("/<uuid:match_id>/dismiss")
@require_permission("match:review")
def dismiss(match_id: uuid.UUID):
    body = request.get_json(silent=True) or {}
    reason = body.get("reason")
    if reason not in DISMISS_REASONS:
        raise ApiError(422, "REASON_REQUIRED", "Choose why this is not a match.")
    note = _note()
    with current_app.extensions["rangisha"].db.as_actor(g.actor) as conn:
        m = _lock(conn, match_id)
        if m["status"] == "DISMISSED":
            raise ApiError(409, "ALREADY_DECIDED", "This match has already been dismissed.")
        if m["status"] == "CONFIRMED" and conn.execute(
                """SELECT 1 FROM recovery_requests WHERE match_id = %s
                   AND status IN ('SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'APPROVED')""", (match_id,)).fetchone():
            raise ApiError(409, "RECOVERY_IN_PROGRESS", "A recovery request depends on this match. Decide that first.")
        conn.execute(
            """UPDATE document_matches SET status = 'DISMISSED', dismiss_reason = %s, review_note = %s,
                      reviewed_by_admin_id = %s, reviewed_at = now() WHERE id = %s""",
            (reason, note, g.actor.user_id, match_id))
        if m["status"] == "CONFIRMED":
            # Undo the status changes if no other confirmed match remains.
            conn.execute(
                """UPDATE lost_documents SET status = 'OPEN' WHERE id = %s AND status = 'POSSIBLE_MATCH'
                   AND NOT EXISTS (SELECT 1 FROM document_matches WHERE lost_document_id = %s AND status = 'CONFIRMED')""",
                (m["lost_document_id"], m["lost_document_id"]))
            conn.execute(
                """UPDATE found_documents SET status = 'AVAILABLE' WHERE id = %s AND status = 'MATCHED'
                   AND NOT EXISTS (SELECT 1 FROM document_matches WHERE found_document_id = %s AND status = 'CONFIRMED')""",
                (m["found_document_id"], m["found_document_id"]))
        audit.write(conn, g.actor, "match.dismiss", "document_match", match_id, {"reason": reason})
        return _no_store(jsonify(_dto(_get(conn, match_id))))
