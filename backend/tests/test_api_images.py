"""Upload pipeline and image access, end to end against PostgreSQL."""
import io

import pytest


from .conftest import (AGENT, AGENT_CP2, FINDER, OTHER, OWNER, REVIEWER1, SUPER, create_found, requires_pg,
                       superuser, token)
from .images import encode, jpeg_with_gps, specimen

pytestmark = requires_pg


def upload(client, fid, who, data=None, side="FRONT", kind="citizen"):
    data = data if data is not None else jpeg_with_gps(seed=hash(str(fid)) % 1000)
    return client.post(f"/api/v1/found-documents/{fid}/images", headers=token(who, kind),
                       data={"side": side, "file": (io.BytesIO(data), "photo.jpg")},
                       content_type="multipart/form-data")


def image_row(image_id):
    from psycopg.rows import dict_row
    with superuser() as c:
        return c.cursor(row_factory=dict_row).execute("SELECT * FROM document_images WHERE id = %s",
                                                      (image_id,)).fetchone()


def audit_actions(entity_id=None):
    with superuser() as c:
        if entity_id:
            return [r[0] for r in c.execute("SELECT action FROM audit_logs WHERE entity_id = %s ORDER BY id",
                                             (entity_id,))]
        return [r[0] for r in c.execute("SELECT action FROM audit_logs ORDER BY id")]


def test_finder_upload_is_cleaned_scanned_and_stored_privately(client, services):
    _, storage, _ = services
    fid = create_found()
    r = upload(client, fid, FINDER)
    assert r.status_code == 201, r.json
    body = r.json
    assert body["side"] == "FRONT" and body["scanStatus"] == "CLEAN"
    assert r.headers["Cache-Control"] == "no-store"

    row = image_row(body["id"])
    assert (row["storage_area"], row["scan_status"]) == ("PRIVATE", "CLEAN")
    assert row["mime_type"] == "image/webp" and row["exif_stripped"]
    assert row["storage_key"].startswith("f/") and row["storage_key"].endswith(".webp")
    stored, ctype = storage.objects[("rangisha-documents", row["storage_key"])]
    assert ctype == "image/webp" and b"SpyCam" not in stored            # metadata stripped before storage
    assert ("rangisha-documents", row["thumbnail_key"]) in storage.objects
    assert not any(b == "rangisha-quarantine" for b, _ in storage.objects)
    assert audit_actions(body["id"]) == ["image.upload", "image.scan_clean"]
    with superuser() as c:   # the front photo moves the submission into the review queue
        assert c.execute("SELECT status FROM found_documents WHERE id = %s", (fid,)).fetchone()[0] == "UNDER_REVIEW"


def test_storage_hiccup_leaves_image_in_quarantine_until_retried(app, client, services, monkeypatch):
    from rangisha_api.storage import StorageError
    from rangisha_api.uploads.service import promote_pending
    _, storage, scanner = services
    real_move = storage.move

    def broken(*a, **k):
        raise StorageError("down")
    monkeypatch.setattr(storage, "move", broken)
    fid = create_found()
    body = upload(client, fid, FINDER).json
    assert body["scanStatus"] == "PENDING"
    assert image_row(body["id"])["storage_area"] == "QUARANTINE"
    # Not viewable while quarantined.
    r = client.post(f"/api/v1/images/{body['id']}/view", headers=token(REVIEWER1), json={"reason": "VERIFY_SUBMISSION"})
    assert r.status_code == 409 and r.json["code"] == "NOT_SCANNED"

    monkeypatch.setattr(storage, "move", real_move)
    with superuser() as c:   # the retry job leaves uploads younger than 2 minutes alone
        c.execute("UPDATE document_images SET created_at = now() - interval '5 minutes' WHERE id = %s", (body["id"],))
    before = scanner.scanned
    assert promote_pending(app.extensions["rangisha"].upload_context, scanner) >= 1
    assert scanner.scanned > before                                    # re-scanned before promotion
    assert image_row(body["id"])["storage_area"] == "PRIVATE"


def test_retry_discards_quarantined_file_that_now_fails_scan(app, client, services, monkeypatch):
    from rangisha_api.storage import StorageError
    from rangisha_api.uploads.service import promote_pending
    _, storage, scanner = services
    monkeypatch.setattr(storage, "move", lambda *a, **k: (_ for _ in ()).throw(StorageError("down")))
    image_id = upload(client, create_found(), FINDER).json["id"]
    with superuser() as c:
        c.execute("UPDATE document_images SET created_at = now() - interval '5 minutes' WHERE id = %s", (image_id,))
    scanner.mode = "infected"          # e.g. new virus signatures since the upload
    promote_pending(app.extensions["rangisha"].upload_context, scanner)
    assert image_row(image_id)["scan_status"] == "INFECTED"
    assert not storage.objects


def test_reupload_of_same_photo_is_flagged_as_duplicate(client):
    data = encode(specimen(seed=4242), "JPEG", quality=92)
    assert upload(client, create_found(), FINDER, data=data).json["possibleDuplicate"] is False
    again = encode(specimen(seed=4242).resize((1000, 633)), "PNG")   # same photo, resized + re-encoded
    second = upload(client, create_found(), FINDER, data=again).json
    assert second["possibleDuplicate"] is True
    assert image_row(second["id"])["duplicate_of_image_id"] is not None


def test_agent_at_custody_point_can_upload_back_side(client):
    fid = create_found()
    assert upload(client, fid, AGENT, side="BACK", kind="admin").status_code == 201


@pytest.mark.parametrize("who,kind,status", [
    (OTHER, "citizen", 404),        # another citizen: the document "doesn't exist" for them
    (OWNER, "citizen", 404),
    (AGENT_CP2, "admin", 404),      # agent at another collection point cannot even see it (RLS)
    (SUPER, "admin", 403),          # Super Admin manages accounts, not documents
    (REVIEWER1, "admin", 403),      # reviewers review; they do not add evidence
])
def test_others_cannot_upload(client, who, kind, status):
    assert upload(client, create_found(), who, kind=kind).status_code == status


def test_unauthenticated_and_forged_tokens_rejected(client):
    fid = create_found()
    r = client.post(f"/api/v1/found-documents/{fid}/images", data={"side": "FRONT"})
    assert r.status_code == 401
    import jwt
    forged = jwt.encode({"sub": str(FINDER), "typ": "citizen", "exp": 9999999999, "iat": 1, "jti": "x",
                         "iss": "https://api.rangisha.rw", "aud": "rangisha-api"}, "wrong-secret-" * 4)
    r = client.post(f"/api/v1/found-documents/{fid}/images", headers={"Authorization": f"Bearer {forged}"})
    assert r.status_code == 401
    none_alg = jwt.encode({"sub": str(FINDER), "typ": "citizen"}, key=None, algorithm="none")
    r = client.post(f"/api/v1/found-documents/{fid}/images", headers={"Authorization": f"Bearer {none_alg}"})
    assert r.status_code == 401


def test_one_live_image_per_side(client):
    fid = create_found()
    assert upload(client, fid, FINDER).status_code == 201
    r = upload(client, fid, FINDER, data=jpeg_with_gps(seed=777))
    assert r.status_code == 409 and r.json["code"] == "SIDE_EXISTS"


@pytest.mark.parametrize("data,code", [
    (b"%PDF-1.4 fake", "UNSUPPORTED_TYPE"),
    (b"<svg onload=alert(1)>", "UNSUPPORTED_TYPE"),
    (encode(specimen((200, 120)), "PNG"), "IMAGE_TOO_SMALL"),
])
def test_bad_files_rejected_and_audited_without_storing(client, services, data, code):
    _, storage, _ = services
    fid = create_found()
    r = upload(client, fid, FINDER, data=data)
    assert r.status_code == 422 and r.json["code"] == code
    assert not storage.objects
    with superuser() as c:
        assert c.execute("SELECT count(*) FROM document_images WHERE found_document_id = %s", (fid,)).fetchone()[0] == 0
    assert "image.upload_rejected" in audit_actions(fid)


def test_oversized_request_refused_before_reading(client):
    big = b"\xff\xd8\xff" + b"0" * (10 * 1024 * 1024)
    r = upload(client, create_found(), FINDER, data=big)
    assert r.status_code == 413 and r.json["code"] == "FILE_TOO_LARGE"


def test_infected_upload_refused(client, services):
    _, storage, scanner = services
    scanner.mode = "infected"
    fid = create_found()
    r = upload(client, fid, FINDER)
    assert r.status_code == 422 and r.json["code"] == "MALWARE_DETECTED"
    assert "Eicar" not in r.get_data(as_text=True)           # signature is logged, not shown
    assert not storage.objects
    assert "image.malware_detected" in audit_actions(fid)


def test_scanner_down_fails_closed(client, services):
    _, storage, scanner = services
    scanner.mode = "down"
    r = upload(client, create_found(), FINDER)
    assert r.status_code == 503
    assert not storage.objects


def test_upload_rate_limit(client, services, monkeypatch):
    app = services[0]
    app.extensions["rangisha"].config.uploads_per_user_per_hour = 1
    try:
        assert upload(client, create_found(finder=OTHER), OTHER).status_code == 201
        r = upload(client, create_found(finder=OTHER), OTHER)
        assert r.status_code == 429 and "Retry-After" in r.headers
    finally:
        app.extensions["rangisha"].config.uploads_per_user_per_hour = 20


# ---- viewing -------------------------------------------------------------------------------------------------

@pytest.fixture
def clean_image(client):
    return upload(client, create_found(), FINDER).json["id"]


def test_reviewer_gets_short_lived_signed_url(client, clean_image):
    r = client.post(f"/api/v1/images/{clean_image}/view", headers=token(REVIEWER1),
                    json={"reason": "VERIFY_SUBMISSION"})
    assert r.status_code == 200, r.json
    body = r.json
    assert body["url"].startswith("memory://rangisha-documents/")
    from datetime import datetime, timezone
    ttl = (datetime.fromisoformat(body["expiresAt"]) - datetime.now(timezone.utc)).total_seconds()
    assert 50 < ttl <= 60
    assert body["watermark"].startswith("RGS-010")
    assert r.headers["Cache-Control"] == "no-store"
    with superuser() as c:
        row = c.execute("""SELECT actor_user_id, details FROM audit_logs WHERE action = 'image.view_original'
                           AND entity_id = %s""", (clean_image,)).fetchone()
    assert row[0] == REVIEWER1 and row[1]["reason"] == "VERIFY_SUBMISSION"


def test_view_requires_reason(client, clean_image):
    r = client.post(f"/api/v1/images/{clean_image}/view", headers=token(REVIEWER1), json={})
    assert r.status_code == 422 and r.json["code"] == "REASON_REQUIRED"


@pytest.mark.parametrize("who,kind", [(FINDER, "citizen"), (OWNER, "citizen"), (AGENT, "admin"), (SUPER, "admin")])
def test_only_reviewers_view_originals(client, clean_image, who, kind):
    r = client.post(f"/api/v1/images/{clean_image}/view", headers=token(who, kind), json={"reason": "VERIFY_SUBMISSION"})
    assert r.status_code in (401, 403)
    assert "url" not in (r.json or {})


def test_denied_view_is_audited(client, clean_image):
    client.post(f"/api/v1/images/{clean_image}/view", headers=token(SUPER), json={"reason": "VERIFY_SUBMISSION"})
    with superuser() as c:
        n = c.execute("SELECT count(*) FROM audit_logs WHERE action = 'access.denied' AND actor_user_id = %s",
                      (SUPER,)).fetchone()[0]
    assert n >= 1


def test_image_list_is_metadata_only(client, clean_image):
    with superuser() as c:
        fid = c.execute("SELECT found_document_id FROM document_images WHERE id = %s", (clean_image,)).fetchone()[0]
    r = client.get(f"/api/v1/found-documents/{fid}/images", headers=token(REVIEWER1))
    assert r.status_code == 200
    text = r.get_data(as_text=True)
    assert "storage" not in text and "url" not in text.lower() and "sha256" not in text
    assert client.get(f"/api/v1/found-documents/{fid}/images", headers=token(FINDER, "citizen")).status_code == 403


def test_citizens_see_only_their_own_image_rows(db, client):
    # Row-level security, below the API: a citizen sees no one else's image rows.
    from rangisha_api.auth import Actor
    upload(client, create_found(), FINDER)
    for who in (OTHER, OWNER):
        with db.as_actor(Actor(user_id=who, kind="citizen")) as conn:
            n = conn.execute("SELECT count(*) AS n FROM document_images WHERE uploaded_by_user_id <> %s",
                             (who,)).fetchone()["n"]
        assert n == 0
