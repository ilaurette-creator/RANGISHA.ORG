"""Document image endpoints.

POST /api/v1/found-documents/<id>/images   finder or collection-point uploader adds a photo
GET  /api/v1/found-documents/<id>/images   image metadata (never URLs)
POST /api/v1/images/<id>/view              reviewer gets a 60-second signed URL (reason required, audited)
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from flask import Blueprint, current_app, g, jsonify, request

from .. import audit
from ..auth import require_auth, require_permission
from ..errors import ApiError
from ..storage import StorageError
from ..uploads.service import upload_found_document_image

bp = Blueprint("images", __name__, url_prefix="/api/v1")

VIEW_REASONS = {"VERIFY_SUBMISSION", "VERIFY_RECOVERY_REQUEST", "RESOLVE_DISPUTE", "REVIEW_MATCH"}


def _no_store(response):
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.post("/found-documents/<uuid:found_id>/images")
@require_auth
def upload(found_id: uuid.UUID):
    ext = current_app.extensions["rangisha"]
    file = request.files.get("file")
    if file is None:
        raise ApiError(422, "FILE_REQUIRED", "Attach the photo as 'file'.")
    data = file.stream.read(ext.config.max_image_bytes + 1)
    result = upload_found_document_image(ext.upload_context, g.actor, found_id, request.form.get("side", ""), data)
    return _no_store(jsonify(result)), 201


@bp.get("/found-documents/<uuid:found_id>/images")
@require_auth
def list_images(found_id: uuid.UUID):
    if g.actor.kind == "citizen" or not (g.actor.can("found:review") or g.actor.can("custody:receive")):
        raise ApiError(403, "FORBIDDEN", "Your role cannot list document images.")
    db = current_app.extensions["rangisha"].db
    with db.as_actor(g.actor) as conn:
        rows = conn.execute(
            """SELECT i.id, i.purpose, i.scan_status, i.storage_area, i.exif_stripped, i.width_px, i.height_px,
                      i.created_at, d.reference_code AS duplicate_of_reference
               FROM document_images i
               LEFT JOIN document_images di ON di.id = i.duplicate_of_image_id
               LEFT JOIN found_documents d ON d.id = di.found_document_id
               WHERE i.found_document_id = %s AND i.purged_at IS NULL
               ORDER BY i.purpose""", (found_id,)).fetchall()
    return _no_store(jsonify([{
        "id": str(r["id"]),
        "purpose": r["purpose"],
        "scanStatus": r["scan_status"],
        "exifStripped": r["exif_stripped"],
        "width": r["width_px"], "height": r["height_px"],
        "duplicateOf": r["duplicate_of_reference"],
        "createdAt": r["created_at"].isoformat(),
    } for r in rows]))


@bp.post("/images/<uuid:image_id>/view")
@require_permission("image:view_original")
def view(image_id: uuid.UUID):
    ext = current_app.extensions["rangisha"]
    actor = g.actor
    body = request.get_json(silent=True) or {}
    reason = body.get("reason")
    if reason not in VIEW_REASONS:
        raise ApiError(422, "REASON_REQUIRED", "Choose why you need to see the original image.")

    with ext.db.as_actor(actor) as conn:
        row = conn.execute(
            """SELECT i.id, i.storage_key, i.storage_area, i.scan_status, i.purged_at, f.reference_code
               FROM document_images i JOIN found_documents f ON f.id = i.found_document_id
               WHERE i.id = %s""", (image_id,)).fetchone()
        if row is None or row["purged_at"] is not None:
            raise ApiError(404, "NOT_FOUND", "Image not found.")
        if row["storage_area"] != "PRIVATE" or row["scan_status"] != "CLEAN":
            raise ApiError(409, "NOT_SCANNED", "This image has not passed the security checks yet.")
        views = conn.execute(
            """SELECT count(*) AS n FROM audit_logs
               WHERE actor_user_id = %s AND action = 'image.view_original'
                 AND occurred_at > now() - interval '1 hour'""", (actor.user_id,)).fetchone()["n"]
        if views >= ext.config.image_views_per_staff_per_hour:
            audit.write(conn, actor, "image.view_rate_limited", "document_image", image_id, {})
            raise ApiError(429, "TOO_MANY_VIEWS", "Too many images opened in the last hour.", {"Retry-After": "600"})
        try:
            signed = ext.storage.signed_url(ext.config.bucket_documents, row["storage_key"],
                                            ext.config.signed_url_ttl_seconds)
        except StorageError:
            raise ApiError(503, "STORAGE_UNAVAILABLE", "The image cannot be opened right now.") from None
        audit.write(conn, actor, "image.view_original", "document_image", image_id,
                    {"reason": reason, "found_document": row["reference_code"]})

    now = datetime.now(timezone.utc)
    return _no_store(jsonify({
        "url": signed.url,
        "expiresAt": datetime.fromtimestamp(signed.expires_at, timezone.utc).isoformat(),
        # Shown over the image by the dashboard, so a screenshot identifies who took it.
        "watermark": f"{actor.staff_number} · {now:%Y-%m-%d %H:%M} UTC · CONFIDENTIAL",
    }))
