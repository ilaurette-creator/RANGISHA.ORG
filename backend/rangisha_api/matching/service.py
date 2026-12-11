"""Generating candidate matches. Runs as the system (worker database role).

When it runs:
  * a reviewer publishes a found document (it becomes AVAILABLE)  -> for_found_document
  * a lost report is created or renewed                            -> for_lost_report
  * nightly, over all active lost reports (late finds, new data)   -> nightly

What it writes: document_matches rows with status PENDING_REVIEW, a score, a
strength and the reasons (codes/counts only). It never changes the status of the
lost report or the found document, and never notifies anyone: owners hear
nothing until a reviewer confirms (routes/matches.py).
"""
from __future__ import annotations

import json
import logging
import uuid
from datetime import date

import psycopg

from .. import audit
from ..db import Database
from .scoring import MAX_DAYS_AFTER, MAX_DAYS_BEFORE, MAX_PENDING_PER_LOST_REPORT, Candidate, FoundDocument, \
    LostReport, score_pair

log = logging.getLogger(__name__)
CANDIDATE_LIMIT = 500   # pre-filter cap per run; scoring is cheap, but bound the work

_LOST_COLUMNS = """l.id, l.owner_user_id, l.document_type_id, l.doc_number_hmac, l.doc_number_last4,
                   l.holder_name_tokens, l.holder_name_phonetic, l.holder_dob_hmac,
                   l.lost_from, l.lost_to, l.district_id, l.sector_id, d.province_id"""
_FOUND_COLUMNS = """f.id, f.finder_user_id, f.document_type_id, f.doc_number_hmac, f.doc_number_last4,
                    f.holder_name_tokens, f.holder_name_phonetic, f.holder_dob_hmac,
                    f.found_on, f.district_id, f.sector_id, d.province_id"""


def _set(values) -> frozenset[bytes]:
    return frozenset(bytes(v) for v in (values or []))


def _b(value) -> bytes | None:
    return bytes(value) if value is not None else None


def _lost(row: dict) -> LostReport:
    return LostReport(
        document_type_id=row["document_type_id"], number_hmac=_b(row["doc_number_hmac"]),
        last4=row["doc_number_last4"], name_tokens=_set(row["holder_name_tokens"]),
        name_spelling=_set(row["holder_name_phonetic"]), dob_hmac=_b(row["holder_dob_hmac"]),
        district_id=row["district_id"], sector_id=row["sector_id"], province_id=row["province_id"],
        lost_from=row["lost_from"], lost_to=row["lost_to"])


def _found(row: dict) -> FoundDocument:
    return FoundDocument(
        document_type_id=row["document_type_id"], number_hmac=_b(row["doc_number_hmac"]),
        last4=row["doc_number_last4"], name_tokens=_set(row["holder_name_tokens"]),
        name_spelling=_set(row["holder_name_phonetic"]), dob_hmac=_b(row["holder_dob_hmac"]),
        district_id=row["district_id"], sector_id=row["sector_id"], province_id=row["province_id"],
        found_on=row["found_on"])


def _evidence_params(row: dict) -> dict:
    return {
        "type": row["document_type_id"],
        "num": row["doc_number_hmac"],
        "last4": row["doc_number_last4"],
        "tok": list(row["holder_name_tokens"] or []),
        "ph": list(row["holder_name_phonetic"] or []),
        "dob": row["holder_dob_hmac"],
    }


# Cheap, index-backed pre-filter: same type, active, inside the date window, and
# sharing at least one hashed identifier. The scoring decides the rest.
_SHARES_IDENTIFIER = """(
       x.doc_number_hmac = %(num)s
    OR x.holder_dob_hmac = %(dob)s
    OR x.holder_name_tokens && %(tok)s::bytea[]
    OR x.holder_name_phonetic && %(ph)s::bytea[]
    OR x.doc_number_last4 = %(last4)s)"""


def _pending_floor(conn: psycopg.Connection, lost_id: uuid.UUID) -> tuple[int, float]:
    row = conn.execute(
        """SELECT count(*) AS n, min(score) AS lowest FROM document_matches
           WHERE lost_document_id = %s AND status = 'PENDING_REVIEW'""", (lost_id,)).fetchone()
    return row["n"], float(row["lowest"] or 0)


def _insert(conn: psycopg.Connection, lost_id: uuid.UUID, found_id: uuid.UUID, document_type_id: int,
            c: Candidate) -> bool:
    count, lowest = _pending_floor(conn, lost_id)
    if count >= MAX_PENDING_PER_LOST_REPORT and c.score <= lowest:
        return False    # keep the review queue for one report short: best candidates only
    inserted = conn.execute(
        """INSERT INTO document_matches (lost_document_id, found_document_id, document_type_id,
                                         method, score, reasons)
           VALUES (%s, %s, %s, %s, %s, %s::jsonb)
           ON CONFLICT (lost_document_id, found_document_id) DO NOTHING
           RETURNING id""",
        (lost_id, found_id, document_type_id, c.method, c.score, json.dumps(c.reasons))).fetchone()
    return inserted is not None


def for_found_document(db: Database, found_id: uuid.UUID) -> int:
    with db.as_system() as conn:
        found = conn.execute(
            f"""SELECT {_FOUND_COLUMNS} FROM found_documents f JOIN districts d ON d.id = f.district_id
                WHERE f.id = %s AND f.status IN ('AVAILABLE', 'MATCHED') AND f.data_purged_at IS NULL""",
            (found_id,)).fetchone()
        if found is None:
            return 0
        params = _evidence_params(found) | {"found_on": found["found_on"], "fid": found_id,
                                            "finder": found["finder_user_id"], "limit": CANDIDATE_LIMIT,
                                            "before": MAX_DAYS_BEFORE, "after": MAX_DAYS_AFTER}
        rows = conn.execute(
            f"""SELECT {_LOST_COLUMNS} FROM lost_documents l LEFT JOIN districts d ON d.id = l.district_id
                WHERE l.document_type_id = %(type)s
                  AND l.status IN ('OPEN', 'POSSIBLE_MATCH') AND l.data_purged_at IS NULL
                  AND %(found_on)s BETWEEN l.lost_from - %(before)s::int AND l.lost_to + %(after)s::int
                  AND l.owner_user_id <> %(finder)s
                  AND {_SHARES_IDENTIFIER.replace('x.', 'l.')}
                  AND NOT EXISTS (SELECT 1 FROM document_matches m
                                  WHERE m.lost_document_id = l.id AND m.found_document_id = %(fid)s)
                LIMIT %(limit)s""", params).fetchall()
        target = _found(found)
        scored = [(row, score_pair(_lost(row), target)) for row in rows]
        created = sum(_insert(conn, row["id"], found_id, found["document_type_id"], c)
                      for row, c in sorted(scored, key=lambda rc: -(rc[1].score if rc[1] else 0)) if c)
        if created:
            audit.write(conn, None, "match.candidates_created", "found_document", found_id, {"count": created})
        return created


def for_lost_report(db: Database, lost_id: uuid.UUID) -> int:
    with db.as_system() as conn:
        lost = conn.execute(
            f"""SELECT {_LOST_COLUMNS} FROM lost_documents l LEFT JOIN districts d ON d.id = l.district_id
                WHERE l.id = %s AND l.status IN ('OPEN', 'POSSIBLE_MATCH') AND l.data_purged_at IS NULL""",
            (lost_id,)).fetchone()
        if lost is None:
            return 0
        params = _evidence_params(lost) | {"from": lost["lost_from"], "to": lost["lost_to"], "lid": lost_id,
                                           "owner": lost["owner_user_id"], "limit": CANDIDATE_LIMIT,
                                           "before": MAX_DAYS_BEFORE, "after": MAX_DAYS_AFTER}
        rows = conn.execute(
            f"""SELECT {_FOUND_COLUMNS} FROM found_documents f JOIN districts d ON d.id = f.district_id
                WHERE f.document_type_id = %(type)s
                  AND f.status IN ('AVAILABLE', 'MATCHED') AND f.data_purged_at IS NULL
                  AND f.found_on BETWEEN %(from)s::date - %(before)s::int AND %(to)s::date + %(after)s::int
                  AND f.finder_user_id <> %(owner)s
                  AND {_SHARES_IDENTIFIER.replace('x.', 'f.')}
                  AND NOT EXISTS (SELECT 1 FROM document_matches m
                                  WHERE m.found_document_id = f.id AND m.lost_document_id = %(lid)s)
                LIMIT %(limit)s""", params).fetchall()
        target = _lost(lost)
        scored = sorted(((row, score_pair(target, _found(row))) for row in rows),
                        key=lambda rc: -(rc[1].score if rc[1] else 0))
        created = sum(_insert(conn, lost_id, row["id"], lost["document_type_id"], c) for row, c in scored if c)
        if created:
            audit.write(conn, None, "match.candidates_created", "lost_document", lost_id, {"count": created})
        return created


def nightly(db: Database) -> int:
    """Re-run matching for every active lost report (catches late finds)."""
    with db.as_system() as conn:
        ids = [r["id"] for r in conn.execute(
            """SELECT id FROM lost_documents
               WHERE status IN ('OPEN', 'POSSIBLE_MATCH') AND data_purged_at IS NULL
                 AND lost_to >= %s::date - %s::int""", (date.today(), MAX_DAYS_AFTER)).fetchall()]
    total = 0
    for lost_id in ids:
        try:
            total += for_lost_report(db, lost_id)
        except psycopg.Error:
            log.exception("Matching failed for lost report %s", lost_id)
    return total
