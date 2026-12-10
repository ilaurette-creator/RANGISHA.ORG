-- =============================================================================
-- Rangisha — migration 04: secure image storage metadata + scored matching
--
-- Run as rangisha_owner after 01–03. Idempotent only on a fresh database.
--
-- Changes:
--   1. Matching: a SCORED method, explainable reasons (which signals matched,
--      never the values), a STRONG/POSSIBLE strength, dismissal reasons, and
--      typo-tolerant "spelling-normalised" name token columns.
--   2. Every match starts as PENDING_REVIEW and only a human reviewer holding
--      match:review can confirm or dismiss it. The old exception that let an
--      exact-number match be inserted as CONFIRMED is removed.
--   3. A reviewer may not decide a match on their own lost report or on a
--      document they found (conflict of interest).
--   4. Owners only ever see CONFIRMED matches on their own reports (RLS). A
--      pending or dismissed match is invisible outside staff, so a fake lost
--      report cannot be used to fish for other people's documents.
--   5. document_images: a perceptual hash and a duplicate link, for spotting
--      the same photo resubmitted. Image bytes still never enter PostgreSQL.
-- =============================================================================

BEGIN;
SET LOCAL search_path = rangisha, pg_catalog;

-- 1. Matching method ---------------------------------------------------------
-- (A new enum value cannot be used in the transaction that adds it; nothing
-- below uses it.)
ALTER TYPE match_method ADD VALUE IF NOT EXISTS 'SCORED';

-- 2. Spelling-normalised name tokens ------------------------------------------
-- HMACs of each name word after spelling normalisation (l→r, ph→f, doubled
-- letters collapsed, …), so "Uwimana"/"Uwimanna" or "Rukundo"/"Lukundo" can
-- still be compared without the database ever holding the names.
ALTER TABLE lost_documents  ADD COLUMN holder_name_phonetic bytea[];
ALTER TABLE found_documents ADD COLUMN holder_name_phonetic bytea[];

ALTER TABLE lost_documents
    ADD CONSTRAINT lost_phonetic_needs_tokens CHECK (holder_name_phonetic IS NULL OR holder_name_tokens IS NOT NULL),
    ADD CONSTRAINT lost_token_count CHECK (
        coalesce(array_length(holder_name_tokens, 1), 0) <= 8
        AND coalesce(array_length(holder_name_phonetic, 1), 0) <= 8),
    ADD CONSTRAINT lost_purged_no_phonetic CHECK (data_purged_at IS NULL OR holder_name_phonetic IS NULL);

ALTER TABLE found_documents
    ADD CONSTRAINT found_phonetic_needs_tokens CHECK (holder_name_phonetic IS NULL OR holder_name_tokens IS NOT NULL),
    ADD CONSTRAINT found_token_count CHECK (
        coalesce(array_length(holder_name_tokens, 1), 0) <= 8
        AND coalesce(array_length(holder_name_phonetic, 1), 0) <= 8),
    ADD CONSTRAINT found_purged_no_phonetic CHECK (data_purged_at IS NULL OR holder_name_phonetic IS NULL);

CREATE INDEX lost_match_phonetic_idx ON lost_documents USING gin (holder_name_phonetic)
    WHERE status IN ('OPEN', 'POSSIBLE_MATCH');
CREATE INDEX found_match_phonetic_idx ON found_documents USING gin (holder_name_phonetic)
    WHERE status IN ('AVAILABLE', 'MATCHED');
CREATE INDEX lost_match_window_idx ON lost_documents (document_type_id, lost_to)
    WHERE status IN ('OPEN', 'POSSIBLE_MATCH');
CREATE INDEX found_match_date_idx ON found_documents (document_type_id, found_on)
    WHERE status IN ('AVAILABLE', 'MATCHED');

-- 3. Matches: explainable, human-decided ---------------------------------------
ALTER TABLE document_matches
    ADD COLUMN reasons jsonb NOT NULL DEFAULT '{}'
        CHECK (jsonb_typeof(reasons) = 'object' AND octet_length(reasons::text) <= 1000),
    ADD COLUMN strength varchar(10) GENERATED ALWAYS AS (
        CASE WHEN score >= 0.600 THEN 'STRONG' ELSE 'POSSIBLE' END) STORED,
    ADD COLUMN dismiss_reason varchar(30)
        CHECK (dismiss_reason IN ('DIFFERENT_PERSON', 'DIFFERENT_DOCUMENT', 'INSUFFICIENT_EVIDENCE', 'DUPLICATE', 'OTHER')),
    ADD COLUMN review_note varchar(500);

ALTER TABLE document_matches DROP CONSTRAINT match_manual_reviewed;
ALTER TABLE document_matches
    -- Every decision (confirm or dismiss) is made by a named human reviewer.
    ADD CONSTRAINT match_human_decision CHECK (status = 'PENDING_REVIEW' OR reviewed_by_admin_id IS NOT NULL),
    ADD CONSTRAINT match_dismiss_reason CHECK ((status = 'DISMISSED') = (dismiss_reason IS NOT NULL)),
    -- Automatic candidates below the "possible" threshold are never stored.
    ADD CONSTRAINT match_min_score CHECK (method = 'MANUAL' OR score >= 0.350);

-- Matches can no longer be created already confirmed.
DELETE FROM status_transitions WHERE entity = 'document_match' AND from_status = '' AND to_status = 'CONFIRMED';

DROP INDEX matches_review_queue_idx;
CREATE INDEX matches_review_queue_idx ON document_matches (score DESC, created_at)
    WHERE status = 'PENDING_REVIEW';
CREATE INDEX matches_lost_pending_idx ON document_matches (lost_document_id, score DESC)
    WHERE status = 'PENDING_REVIEW';

CREATE OR REPLACE FUNCTION document_matches_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
DECLARE
    v_owner  uuid;
    v_finder uuid;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.reviewed_by_admin_id IS DISTINCT FROM OLD.reviewed_by_admin_id THEN
        PERFORM assert_admin_permission(NEW.reviewed_by_admin_id, 'match:review', 'reviewed_by_admin_id');
    END IF;
    IF NEW.reviewed_by_admin_id IS NOT NULL THEN
        SELECT owner_user_id INTO v_owner  FROM lost_documents  WHERE id = NEW.lost_document_id;
        SELECT finder_user_id INTO v_finder FROM found_documents WHERE id = NEW.found_document_id;
        IF NEW.reviewed_by_admin_id IN (v_owner, v_finder) THEN
            RAISE EXCEPTION 'A reviewer cannot decide a match on their own lost report or found document'
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END IF;
    RETURN NEW;
END $$;

-- 4. Owners see only confirmed matches -----------------------------------------
DROP POLICY matches_select ON document_matches;
CREATE POLICY matches_select ON document_matches FOR SELECT TO rangisha_app USING (
       actor_is_staff()
    OR (status = 'CONFIRMED'
        AND EXISTS (SELECT 1 FROM lost_documents l
                    WHERE l.id = document_matches.lost_document_id AND l.owner_user_id = current_actor_id())));

-- 5. Images: duplicate detection ---------------------------------------------------
ALTER TABLE document_images
    ADD COLUMN phash bytea CHECK (octet_length(phash) = 32),         -- 256-bit difference hash
    ADD COLUMN duplicate_of_image_id uuid REFERENCES document_images (id) ON DELETE SET NULL,
    ADD CONSTRAINT img_not_own_duplicate CHECK (duplicate_of_image_id IS DISTINCT FROM id),
    ADD CONSTRAINT img_purged_no_phash CHECK (purged_at IS NULL OR phash IS NULL);

-- Exact resubmissions of the same file (sha256 already indexed) and recent
-- near-duplicates are found by the API; this index keeps that lookup cheap.
-- One live photo per side of a found document (settles simultaneous uploads).
CREATE UNIQUE INDEX img_one_live_per_side ON document_images (found_document_id, purpose)
    WHERE found_document_id IS NOT NULL AND purged_at IS NULL AND scan_status IN ('PENDING', 'CLEAN');
CREATE INDEX img_phash_recent_idx ON document_images (created_at DESC) WHERE phash IS NOT NULL AND purged_at IS NULL;

-- 6. Audit log visibility ----------------------------------------------------------
-- The request-time role could read every audit row (who looked at which image,
-- when). It now sees only the signed-in actor's own rows, which is all the API
-- needs (per-user rate limits). The chain trigger is SECURITY DEFINER (table
-- owner), so appends still see the previous row and the chain stays linear.
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_app_insert ON audit_logs FOR INSERT TO rangisha_app WITH CHECK (true);
CREATE POLICY audit_app_select ON audit_logs FOR SELECT TO rangisha_app
    USING (actor_user_id IS NOT NULL AND actor_user_id = current_actor_id());
CREATE POLICY audit_worker    ON audit_logs TO rangisha_worker    USING (true) WITH CHECK (true);
CREATE POLICY audit_auditor   ON audit_logs FOR SELECT TO rangisha_auditor USING (true);
CREATE POLICY audit_retention ON audit_logs TO rangisha_retention USING (true);
CREATE INDEX IF NOT EXISTS audit_actor_action_recent_idx ON audit_logs (actor_user_id, action, occurred_at DESC);

COMMIT;
