"""Upload pipeline for found-document photos.

    client ──► Flask (this module) ──► quarantine bucket ──► documents bucket
                 │ validate + clean       (private)            (private)
                 │ scan for malware
                 └► PostgreSQL: metadata + storage key only, never the image

1. Authorise: only the finder (citizen) or an uploader at the document's
   collection point, only while the document is awaiting review.
2. Validate and clean the image in memory (validation.py). The original bytes
   are never written anywhere.
3. Scan the original bytes with ClamAV. Fail closed.
4. Upload the cleaned WebP + thumbnail to the private QUARANTINE bucket under
   server-generated keys, then record the metadata row (QUARANTINE, PENDING),
   exactly as the database's RLS policy for uploaders requires.
5. As the system (worker role): move the objects to the private DOCUMENTS
   bucket, mark the row PRIVATE/CLEAN, flag duplicates, and move the found
   document from SUBMITTED to UNDER_REVIEW once its front photo is ready.
   If step 5 fails, the image stays in quarantine and `flask images
   promote-pending` retries it (re-scanning first).
"""
from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass

import psycopg

from .. import audit
from ..auth import Actor
from ..db import Database
from ..errors import ApiError
from ..storage import Storage, StorageError
from .scanner import Scanner, ScannerUnavailable
from .validation import ImageRejected, hamming, validate_and_clean

log = logging.getLogger(__name__)

SIDES = {"FRONT": "DOCUMENT_FRONT", "BACK": "DOCUMENT_BACK"}
NEAR_DUPLICATE_BITS = 12         # of 256 dHash bits: "probably the same photo" (a hint for reviewers, never a block)
DUPLICATE_LOOKBACK = 5000        # recent images compared for near-duplicates


@dataclass
class UploadContext:
    db: Database
    storage: Storage
    scanner: Scanner
    bucket_quarantine: str
    bucket_documents: str
    max_image_bytes: int
    uploads_per_user_per_hour: int


def image_keys(image_id: uuid.UUID) -> tuple[str, str]:
    h = image_id.hex[:2]
    return f"f/{h}/{image_id}.webp", f"f/{h}/{image_id}_t.webp"


def _authorise(conn: psycopg.Connection, actor: Actor, found_id: uuid.UUID, purpose: str,
               limit_per_hour: int) -> dict:
    # RLS already limits which rows this actor can see; the checks below add the
    # upload-specific rules on top.
    doc = conn.execute(
        """SELECT id, finder_user_id, collection_point_id, status, data_purged_at
           FROM found_documents WHERE id = %s""", (found_id,)).fetchone()
    if doc is None:
        raise ApiError(404, "NOT_FOUND", "Document not found.")
    is_finder = actor.kind == "citizen" and doc["finder_user_id"] == actor.user_id
    is_point_uploader = (actor.kind == "agent" and actor.can("custody:receive")
                         and doc["collection_point_id"] is not None
                         and doc["collection_point_id"] == actor.collection_point_id)
    if not (is_finder or is_point_uploader):
        if actor.kind == "citizen":
            raise ApiError(404, "NOT_FOUND", "Document not found.")   # don't confirm it exists
        raise ApiError(403, "FORBIDDEN", "Only the finder or the collection point holding the document can add photos.")
    if doc["data_purged_at"] is not None or doc["status"] not in ("SUBMITTED", "UNDER_REVIEW"):
        raise ApiError(409, "INVALID_STATE", "Photos can only be added while the document is awaiting review.")

    if conn.execute(
        """SELECT 1 FROM document_images WHERE found_document_id = %s AND purpose = %s
           AND purged_at IS NULL AND scan_status IN ('PENDING', 'CLEAN')""",
        (found_id, purpose)).fetchone():
        raise ApiError(409, "SIDE_EXISTS", "A photo of this side has already been uploaded.")
    recent = conn.execute(
        """SELECT count(*) AS n FROM document_images
           WHERE uploaded_by_user_id = %s AND created_at > now() - interval '1 hour'""",
        (actor.user_id,)).fetchone()["n"]
    if recent >= limit_per_hour:
        raise ApiError(429, "TOO_MANY_UPLOADS", "Too many uploads. Please try again later.", {"Retry-After": "3600"})
    return doc


def upload_found_document_image(ctx: UploadContext, actor: Actor, found_id: uuid.UUID,
                                side: str, data: bytes) -> dict:
    purpose = SIDES.get((side or "").upper())
    if purpose is None:
        raise ApiError(422, "INVALID_SIDE", "side must be FRONT or BACK.")

    # 1. Authorise before doing any work on the file.
    with ctx.db.as_actor(actor) as conn:
        _authorise(conn, actor, found_id, purpose, ctx.uploads_per_user_per_hour)

    # 2–3. Validate, clean and scan in memory.
    try:
        clean = validate_and_clean(data, max_bytes=ctx.max_image_bytes)
    except ImageRejected as e:
        with ctx.db.as_actor(actor) as conn:
            audit.write(conn, actor, "image.upload_rejected", "found_document", found_id, {"code": e.code})
        raise ApiError(422, e.code, e.message) from None
    try:
        result = ctx.scanner.scan(data)
    except ScannerUnavailable:
        log.error("Upload refused: malware scanner unavailable")
        raise ApiError(503, "SCANNER_UNAVAILABLE", "Uploads are paused for a moment. Please try again shortly.",
                       {"Retry-After": "60"}) from None
    if not result.clean:
        log.warning("Malware detected in upload for found document %s: %s", found_id, result.signature)
        with ctx.db.as_actor(actor) as conn:
            audit.write(conn, actor, "image.malware_detected", "found_document", found_id,
                        {"signature": result.signature or "unknown"})
        raise ApiError(422, "MALWARE_DETECTED", "This file was rejected by the security scan.")

    # 4. Store in quarantine, then record metadata (never the bytes).
    image_id = uuid.uuid4()
    key, thumb_key = image_keys(image_id)
    try:
        ctx.storage.upload(ctx.bucket_quarantine, key, clean.webp, "image/webp")
        ctx.storage.upload(ctx.bucket_quarantine, thumb_key, clean.thumbnail, "image/webp")
    except StorageError:
        log.exception("Quarantine upload failed")
        _discard(ctx, ctx.bucket_quarantine, [key, thumb_key])
        raise ApiError(503, "STORAGE_UNAVAILABLE", "The photo could not be stored. Please try again.") from None

    try:
        with ctx.db.as_actor(actor) as conn:
            # Re-check: state may have changed while the file was processed. A unique
            # index (one live photo per side) settles two simultaneous uploads.
            _authorise(conn, actor, found_id, purpose, ctx.uploads_per_user_per_hour)
            conn.execute(
                """INSERT INTO document_images
                       (id, found_document_id, purpose, uploaded_by_user_id, storage_area, storage_key,
                        thumbnail_key, mime_type, byte_size, width_px, height_px, sha256, phash,
                        scan_status, exif_stripped)
                   VALUES (%s, %s, %s, %s, 'QUARANTINE', %s, %s, 'image/webp', %s, %s, %s, %s, %s, 'PENDING', false)""",
                (image_id, found_id, purpose, actor.user_id, key, thumb_key, len(clean.webp),
                 clean.width, clean.height, clean.sha256_original, clean.phash))
            audit.write(conn, actor, "image.upload", "document_image", image_id,
                        {"found_document_id": str(found_id), "purpose": purpose, "source_format": clean.source_format})
    except psycopg.errors.UniqueViolation:
        _discard(ctx, ctx.bucket_quarantine, [key, thumb_key])
        raise ApiError(409, "SIDE_EXISTS", "A photo of this side has already been uploaded.") from None
    except BaseException:
        _discard(ctx, ctx.bucket_quarantine, [key, thumb_key])
        raise

    # 5. Promote to the private documents bucket (system step).
    outcome = promote(ctx, image_id)
    return {
        "id": str(image_id),
        "side": side.upper(),
        "scanStatus": "CLEAN" if outcome.promoted else "PENDING",
        "width": clean.width,
        "height": clean.height,
        "possibleDuplicate": outcome.duplicate_of is not None,
    }


def _discard(ctx: UploadContext, bucket: str, keys: list[str]) -> None:
    try:
        ctx.storage.remove(bucket, keys)
    except StorageError:
        log.exception("Could not remove orphaned quarantine objects")


def _find_duplicate(conn: psycopg.Connection, image_id: uuid.UUID, found_id: uuid.UUID,
                    sha256: bytes, phash: bytes) -> uuid.UUID | None:
    exact = conn.execute(
        """SELECT id FROM document_images
           WHERE sha256 = %s AND id <> %s AND found_document_id IS DISTINCT FROM %s AND purged_at IS NULL
           ORDER BY created_at LIMIT 1""", (sha256, image_id, found_id)).fetchone()
    if exact:
        return exact["id"]
    rows = conn.execute(
        """SELECT id, phash FROM document_images
           WHERE phash IS NOT NULL AND purged_at IS NULL AND id <> %s
             AND found_document_id IS DISTINCT FROM %s
           ORDER BY created_at DESC LIMIT %s""", (image_id, found_id, DUPLICATE_LOOKBACK)).fetchall()
    best = min(rows, key=lambda r: hamming(bytes(r["phash"]), phash), default=None)
    if best is not None and hamming(bytes(best["phash"]), phash) <= NEAR_DUPLICATE_BITS:
        return best["id"]
    return None


@dataclass(frozen=True)
class PromoteOutcome:
    promoted: bool
    duplicate_of: uuid.UUID | None = None


def promote(ctx: UploadContext, image_id: uuid.UUID) -> PromoteOutcome:
    """Move a scanned image from quarantine to the private bucket (system step)."""
    with ctx.db.as_system() as conn:
        row = conn.execute(
            """SELECT i.id, i.found_document_id, i.purpose, i.storage_key, i.thumbnail_key, i.sha256, i.phash,
                      i.storage_area, i.scan_status, f.status AS found_status
               FROM document_images i JOIN found_documents f ON f.id = i.found_document_id
               WHERE i.id = %s FOR UPDATE OF i""", (image_id,)).fetchone()
        if row is None or row["storage_area"] != "QUARANTINE" or row["scan_status"] != "PENDING":
            return PromoteOutcome(promoted=False)
        try:
            for k in (row["storage_key"], row["thumbnail_key"]):
                ctx.storage.move(ctx.bucket_quarantine, k, ctx.bucket_documents)
        except StorageError:
            log.exception("Promotion of image %s failed; it stays in quarantine", image_id)
            return PromoteOutcome(promoted=False)

        duplicate = _find_duplicate(conn, image_id, row["found_document_id"], bytes(row["sha256"]), bytes(row["phash"]))
        conn.execute(
            """UPDATE document_images
               SET storage_area = 'PRIVATE', scan_status = 'CLEAN', scanned_at = now(),
                   exif_stripped = true, duplicate_of_image_id = %s
               WHERE id = %s""", (duplicate, image_id))
        if row["purpose"] == "DOCUMENT_FRONT" and row["found_status"] == "SUBMITTED":
            conn.execute("UPDATE found_documents SET status = 'UNDER_REVIEW' WHERE id = %s", (row["found_document_id"],))
        audit.write(conn, None, "image.scan_clean", "document_image", image_id,
                    {"duplicate_of": str(duplicate) if duplicate else None})
        return PromoteOutcome(promoted=True, duplicate_of=duplicate)


def promote_pending(ctx: UploadContext, scanner: Scanner, limit: int = 100) -> int:
    """Retry images left in quarantine: download, re-scan, re-validate, promote."""
    with ctx.db.as_system() as conn:
        pending = conn.execute(
            """SELECT id, storage_key, thumbnail_key FROM document_images
               WHERE storage_area = 'QUARANTINE' AND scan_status = 'PENDING' AND purged_at IS NULL
                 AND created_at < now() - interval '2 minutes'
               ORDER BY created_at LIMIT %s""", (limit,)).fetchall()
    done = 0
    for row in pending:
        try:
            data = ctx.storage.download(ctx.bucket_quarantine, row["storage_key"])
            result = scanner.scan(data)
            validate_and_clean(data, max_bytes=ctx.max_image_bytes)
        except (StorageError, ScannerUnavailable):
            log.exception("Retry of image %s failed", row["id"])
            continue
        except ImageRejected:
            result = None
        if result is None or not result.clean:
            with ctx.db.as_system() as conn:
                conn.execute("""UPDATE document_images SET scan_status = %s, scanned_at = now()
                                WHERE id = %s""", ("INVALID" if result is None else "INFECTED", row["id"]))
                audit.write(conn, None, "image.scan_failed", "document_image", row["id"], {})
            _discard(ctx, ctx.bucket_quarantine, [k for k in (row["storage_key"], row["thumbnail_key"]) if k])
            continue
        if promote(ctx, row["id"]).promoted:
            done += 1
    return done
