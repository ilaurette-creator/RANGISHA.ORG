"""Matching engine + review endpoints, end to end against PostgreSQL."""
import random
from datetime import date

import pytest
from psycopg.rows import dict_row

from rangisha_api.auth import Actor
from rangisha_api.matching import service as matching

from .conftest import (AGENT, FINDER, OTHER, OWNER, REVIEWER1, REVIEWER2, SUPER, create_found, create_lost,
                       requires_pg, superuser, token)

pytestmark = requires_pg


def matches_for(lost_id):
    with superuser() as c:
        return c.cursor(row_factory=dict_row).execute(
            "SELECT * FROM document_matches WHERE lost_document_id = %s ORDER BY score DESC", (lost_id,)).fetchall()


def status_of(table, row_id):
    with superuser() as c:
        return c.execute(f"SELECT status FROM {table} WHERE id = %s", (row_id,)).fetchone()[0]


class Notifier:
    def __init__(self):
        self.sent = []

    def possible_match_confirmed(self, lost_id):
        self.sent.append(lost_id)


@pytest.fixture
def notifier(app):
    n = Notifier()
    app.extensions["rangisha"].notifier = n
    return n


def fresh_number() -> str:
    """A new fictional 16-digit number (one active report per document and owner)."""
    return "11990800" + f"{random.randrange(10**8):08d}"


@pytest.fixture
def pair(db):
    """A lost report and a published found document that clearly look alike."""
    number = fresh_number()
    lost = create_lost(number=number)
    found = create_found(number=number, publish=True)
    assert matching.for_found_document(db, found) >= 1
    m = next(m for m in matches_for(lost) if m["found_document_id"] == found)
    return lost, found, m["id"]


def test_engine_creates_pending_candidate_only(pair):
    lost, found, match_id = pair
    m = next(m for m in matches_for(lost) if m["id"] == match_id)
    assert m["status"] == "PENDING_REVIEW" and m["reviewed_by_admin_id"] is None
    assert m["method"] == "EXACT_NUMBER" and m["strength"] == "STRONG"
    assert m["reasons"]["number"] == "match"
    # Nothing else changes until a human decides.
    assert status_of("lost_documents", lost) == "OPEN"
    assert status_of("found_documents", found) == "AVAILABLE"


def test_engine_is_idempotent(db, pair):
    lost, found, _ = pair
    matching.for_lost_report(db, lost)
    before = len(matches_for(lost))
    assert matching.for_found_document(db, found) == 0
    assert matching.for_lost_report(db, lost) == 0
    assert len(matches_for(lost)) == before


def test_lost_report_side_finds_spelling_variant(db):
    found = create_found(name="Lukundo Eric", number="1198870000001111", dob=date(1988, 1, 9), publish=True)
    lost = create_lost(name="Rukundo Eric", number=None, dob=date(1988, 1, 9))
    assert matching.for_lost_report(db, lost) == 1
    m = matches_for(lost)[0]
    assert m["found_document_id"] == found and m["method"] == "SCORED"
    assert m["reasons"]["nameWords"] == {"exact": 1, "spelling": 1, "of": 2}


def test_no_candidate_for_unpublished_or_weak_or_own_find(db):
    lost = create_lost(name="Ishimwe Aline", number="1199570000002222", dob=date(1995, 7, 7))
    create_found(name="Ishimwe Aline", number="1199570000002222", dob=date(1995, 7, 7))        # not published yet
    create_found(name="Ishimwe Patrick", number="1199999999990000", dob=date(1999, 1, 1), publish=True)
    create_found(finder=OWNER, name="Ishimwe Aline", number="1199570000002222", dob=date(1995, 7, 7),
                 publish=True)                                                                   # owner "found" own
    assert matching.for_lost_report(db, lost) == 0


def test_pending_cap_per_lost_report(db):
    lost = create_lost(name="Niyonsaba Grace", number=None, dob=None)
    for _ in range(7):   # each scores 0.35 (two name words + timing + sector): POSSIBLE
        create_found(name="Grace Niyonsaba", number=fresh_number(), dob=date(2000, 1, 1), publish=True)
    matching.for_lost_report(db, lost)
    assert len([m for m in matches_for(lost) if m["status"] == "PENDING_REVIEW"]) == 5


def test_queue_is_masked(client, pair):
    r = client.get("/api/v1/matches", headers=token(REVIEWER1))
    assert r.status_code == 200 and r.headers["Cache-Control"] == "no-store"
    item = next(i for i in r.json["items"] if i["id"] == str(pair[2]))
    assert item["lost"]["number"].startswith("•••• ") and len(item["lost"]["number"]) == 9
    assert item["strength"] == "STRONG"
    text = r.get_data(as_text=True)
    for secret in ("11990800", "Uwase", "UWASE", "Marie", "hmac", "_enc", "token"):
        assert secret not in text


@pytest.mark.parametrize("who,kind", [(SUPER, "admin"), (AGENT, "admin"), (OWNER, "citizen"), (FINDER, "citizen")])
def test_only_reviewers_see_the_queue(client, who, kind):
    assert client.get("/api/v1/matches", headers=token(who, kind)).status_code == 403


def test_owner_cannot_see_pending_match_in_database(db, pair):
    with db.as_actor(Actor(user_id=OWNER, kind="citizen")) as conn:
        assert conn.execute("SELECT count(*) AS n FROM document_matches WHERE id = %s",
                            (pair[2],)).fetchone()["n"] == 0


def test_confirm_flow(client, db, pair, notifier):
    lost, found, match_id = pair
    r = client.post(f"/api/v1/matches/{match_id}/confirm", headers=token(REVIEWER2), json={"note": "Photo matches."})
    assert r.status_code == 200, r.json
    assert r.json["status"] == "CONFIRMED" and r.json["reviewedBy"] == "RGS-011"
    assert status_of("lost_documents", lost) == "POSSIBLE_MATCH"
    assert status_of("found_documents", found) == "MATCHED"
    assert notifier.sent == [lost]
    # Confirmation is not ownership: no recovery request was created or approved.
    with superuser() as c:
        assert c.execute("SELECT count(*) FROM recovery_requests WHERE found_document_id = %s", (found,)).fetchone()[0] == 0
        assert c.execute("SELECT count(*) FROM audit_logs WHERE action = 'match.confirm' AND entity_id = %s",
                         (match_id,)).fetchone()[0] == 1
    # The owner can now see that a match exists.
    with db.as_actor(Actor(user_id=OWNER, kind="citizen")) as conn:
        assert conn.execute("SELECT count(*) AS n FROM document_matches WHERE id = %s", (match_id,)).fetchone()["n"] == 1
    # A second decision is refused.
    assert client.post(f"/api/v1/matches/{match_id}/confirm", headers=token(REVIEWER1)).status_code == 409


def test_dismiss_requires_reason_and_reverts_confirmed(client, pair, notifier):
    lost, found, match_id = pair
    client.post(f"/api/v1/matches/{match_id}/confirm", headers=token(REVIEWER1))
    assert client.post(f"/api/v1/matches/{match_id}/dismiss", headers=token(REVIEWER2), json={}).status_code == 422
    r = client.post(f"/api/v1/matches/{match_id}/dismiss", headers=token(REVIEWER2),
                    json={"reason": "DIFFERENT_PERSON", "note": "Photo shows someone else."})
    assert r.status_code == 200 and r.json["status"] == "DISMISSED" and r.json["dismissReason"] == "DIFFERENT_PERSON"
    assert status_of("lost_documents", lost) == "OPEN"
    assert status_of("found_documents", found) == "AVAILABLE"


def test_reviewer_cannot_decide_own_report(client, db):
    lost = create_lost(owner=REVIEWER1, name="Mukamana Diane", number="1199270000003333", dob=date(1992, 2, 2))
    create_found(finder=OTHER, name="Diane Mukamana", number="1199270000003333", dob=date(1992, 2, 2), publish=True)
    matching.for_lost_report(db, lost)
    match_id = matches_for(lost)[0]["id"]
    r = client.post(f"/api/v1/matches/{match_id}/confirm", headers=token(REVIEWER1))
    assert r.status_code == 403 and r.json["code"] == "CONFLICT_OF_INTEREST"
    assert matches_for(lost)[0]["status"] == "PENDING_REVIEW"


def test_unknown_match_and_bad_filters(client):
    assert client.get("/api/v1/matches/00000000-0000-0000-0000-000000000000", headers=token(REVIEWER1)).status_code == 404
    assert client.get("/api/v1/matches?status=EVERYTHING", headers=token(REVIEWER1)).status_code == 422
    assert client.get("/api/v1/matches?pageSize=abc", headers=token(REVIEWER1)).status_code == 422


def test_cli_nightly(app, db):
    lost = create_lost(name="Habimana Olivier", number="1198170000004444", dob=date(1981, 3, 3),
                       lost_from=date.today(), lost_to=date.today())
    create_found(name="Olivier Habimana", number="1198170000004444", dob=date(1981, 3, 3),
                 found_on=date.today(), publish=True)
    result = app.test_cli_runner().invoke(args=["matching", "nightly"])
    assert result.exit_code == 0, result.output
    assert len(matches_for(lost)) == 1
