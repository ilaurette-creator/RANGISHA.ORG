-- =============================================================================
-- Rangisha — end-to-end schema test.
-- Run as a superuser on a THROWAWAY database after files 00-03:
--   psql -v ON_ERROR_STOP=1 -U postgres -d rangisha_test -f tests/lifecycle_test.sql
-- Every "blocked" line is an attack or mistake the database must refuse.
-- =============================================================================
\set ON_ERROR_STOP 1
SET client_min_messages = notice;
SET search_path = rangisha, pg_catalog;

-- Fixed ids --------------------------------------------------------------------
\set A   'aaaaaaaa-0000-0000-0000-000000000001'
\set B   'bbbbbbbb-0000-0000-0000-000000000001'
\set C   'cccccccc-0000-0000-0000-000000000001'
\set V1  'dddddddd-0000-0000-0000-000000000001'
\set V2  'dddddddd-0000-0000-0000-000000000002'
\set G1  'eeeeeeee-0000-0000-0000-000000000001'
\set S   'ffffffff-0000-0000-0000-000000000001'
\set CP1 'c0000000-0000-0000-0000-000000000001'
\set CP2 'c0000000-0000-0000-0000-000000000002'
\set L1  '10000000-0000-0000-0000-000000000001'
\set F1  '20000000-0000-0000-0000-000000000001'
\set M1  '30000000-0000-0000-0000-000000000001'
\set R1  '40000000-0000-0000-0000-000000000001'
\set I1  '50000000-0000-0000-0000-000000000001'

-- Test helpers -------------------------------------------------------------------
DROP SCHEMA IF EXISTS rangisha_test CASCADE;
CREATE SCHEMA rangisha_test;
CREATE FUNCTION rangisha_test.expect_error(q text, pat text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE q;
    RAISE EXCEPTION 'TEST FAILED: expected error ~ "%" but it succeeded: %', pat, q;
EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'TEST FAILED%' OR SQLERRM !~* pat THEN RAISE; END IF;
    RAISE NOTICE 'blocked as expected: %', SQLERRM;
END $$;

CREATE FUNCTION rangisha_test.expect(actual bigint, expected bigint, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF actual IS DISTINCT FROM expected THEN
        RAISE EXCEPTION 'TEST FAILED: % (got %, expected %)', label, actual, expected;
    END IF;
    RAISE NOTICE 'pass: %', label;
END $$;
GRANT USAGE ON SCHEMA rangisha_test TO PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA rangisha_test TO PUBLIC;

-- ============================================================================
-- Fixture data (as DBA)
-- ============================================================================
INSERT INTO sectors (id, district_id, name) VALUES (1101, 11, 'Nyarugenge'), (1201, 12, 'Remera');
INSERT INTO collection_points (id, code, name, point_type, district_id, sector_id) VALUES
    (:'CP1', 'RNP-NYARUGENGE', 'Nyarugenge Police Station', 'POLICE_STATION', 11, 1101),
    (:'CP2', 'SEC-REMERA',     'Remera Sector Office',      'SECTOR_OFFICE',  12, 1201);

INSERT INTO users (id, phone_hmac, phone_enc, phone_masked, mobile_operator, full_name_enc,
                   privacy_notice_version, privacy_consent_at, phone_verified_at)
SELECT u.id::uuid, sha256(convert_to('phone-' || u.id, 'UTF8')), '\x00'::bytea, '+250 78* *** *00', u.op::mobile_operator,
       '\x00'::bytea, '2026-12', now(), now()
FROM (VALUES (:'A','MTN'), (:'B','AIRTEL'), (:'C','MTN'), (:'V1','MTN'), (:'V2','AIRTEL'), (:'G1','MTN'), (:'S','MTN')) AS u(id, op);

INSERT INTO admins (user_id, staff_number, role_id, collection_point_id, password_hash, totp_secret_enc, mfa_enrolled_at, status)
SELECT a.id::uuid, a.staff, r.id, a.cp::uuid, '$argon2id$v=19$m=65536,t=3,p=4$x$y', '\x00'::bytea, now(), 'ACTIVE'
FROM (VALUES (:'S',  'RGS-001', 'SUPER_ADMIN',      NULL),
             (:'V1', 'RGS-010', 'VERIFIER',         NULL),
             (:'V2', 'RGS-011', 'VERIFIER',         NULL),
             (:'G1', 'RNP-123', 'COLLECTION_AGENT', :'CP1')) AS a(id, staff, role, cp)
JOIN roles r ON r.code = a.role;

\echo '--- constraint checks on admins'
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.admins (user_id, staff_number, role_id, status)
    SELECT 'cccccccc-0000-0000-0000-000000000001', 'X-1', id, 'INVITED' FROM rangisha.roles WHERE code = 'COLLECTION_AGENT'$$,
    'must be assigned to a collection point');
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.admins (user_id, staff_number, role_id, status)
    SELECT 'cccccccc-0000-0000-0000-000000000001', 'X-2', id, 'ACTIVE' FROM rangisha.roles WHERE code = 'VERIFIER'$$,
    'admins_active_needs_mfa');

-- ============================================================================
-- 1. Citizen A reports a lost National ID
-- ============================================================================
\echo '--- 1. lost report'
SET ROLE rangisha_app;
SELECT set_config('rangisha.actor_id', :'A', false), set_config('rangisha.actor_kind', 'citizen', false);

INSERT INTO lost_documents (id, owner_user_id, document_type_id, doc_number_hmac, doc_number_enc, doc_number_last4,
                            holder_name_enc, holder_name_tokens, holder_dob_hmac, holder_dob_enc,
                            lost_from, lost_to, district_id, sector_id)
SELECT :'L1', :'A', id, sha256('nid-1199080012345678'::bytea), '\x01', '5678',
       '\x01', ARRAY[sha256('uwase'::bytea), sha256('marie'::bytea)], sha256('1990-05-01'::bytea), '\x01',
       '2026-12-01', '2026-12-03', 11, 1101
FROM document_types WHERE code = 'NATIONAL_ID';

SELECT rangisha_test.expect((SELECT count(*) FROM lost_documents), 1, 'owner sees own lost report');
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.lost_documents (owner_user_id, document_type_id, holder_name_enc, holder_name_tokens, lost_from, lost_to)
    VALUES ('cccccccc-0000-0000-0000-000000000001', 1, '\x01', ARRAY['\x01'::bytea], '2026-12-01', '2026-12-01')$$,
    'row-level security');                                       -- cannot file a report as someone else
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.lost_documents (owner_user_id, document_type_id, holder_name_enc, holder_name_tokens, lost_from, lost_to, district_id, sector_id)
    VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 1, '\x01', ARRAY['\x01'::bytea], '2026-12-01', '2026-12-01', 12, 1101)$$,
    'foreign key');                                              -- sector 1101 is not in district 12
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.lost_documents (owner_user_id, document_type_id, doc_number_hmac, doc_number_enc, holder_name_enc, holder_name_tokens, lost_from, lost_to)
    SELECT 'aaaaaaaa-0000-0000-0000-000000000001', id, sha256('4111111111111111'::bytea), '\x01', '\x01', ARRAY['\x01'::bytea], '2026-12-01', '2026-12-01'
    FROM rangisha.document_types WHERE code = 'BANK_CARD'$$,
    'Full numbers must not be stored');                          -- PCI: last 4 only for bank cards

SELECT set_config('rangisha.actor_id', :'C', false);
SELECT rangisha_test.expect((SELECT count(*) FROM lost_documents), 0, 'another citizen cannot see the report (RLS)');

-- ============================================================================
-- 2. Finder B submits the found document (to be dropped at CP1)
-- ============================================================================
\echo '--- 2. found submission'
SELECT set_config('rangisha.actor_id', :'B', false);
INSERT INTO found_documents (id, finder_user_id, document_type_id, doc_number_hmac, doc_number_enc, doc_number_last4,
                             holder_name_enc, holder_name_tokens, holder_dob_hmac, holder_dob_enc,
                             found_on, district_id, collection_point_id)
SELECT :'F1', :'B', id, sha256('nid-1199080012345678'::bytea), '\x02', '5678',
       '\x02', ARRAY[sha256('marie'::bytea), sha256('uwase'::bytea)], sha256('1990-05-01'::bytea), '\x02',
       '2026-12-04', 11, :'CP1'
FROM document_types WHERE code = 'NATIONAL_ID';

INSERT INTO document_images (id, found_document_id, purpose, uploaded_by_user_id, storage_key, mime_type, byte_size, sha256)
VALUES (:'I1', :'F1', 'DOCUMENT_FRONT', :'B', 'q/50/50000000-0000-0000-0000-000000000001.heic', 'image/heic', 812345,
        sha256('image-bytes'::bytea));

SELECT rangisha_test.expect_error($$INSERT INTO rangisha.found_documents (finder_user_id, document_type_id, holder_name_enc, holder_name_tokens, found_on, district_id, status)
    VALUES ('bbbbbbbb-0000-0000-0000-000000000001', 1, '\x01', ARRAY['\x01'::bytea], '2026-12-04', 11, 'AVAILABLE')$$,
    'row-level security|Illegal found_document status transition');   -- finder cannot self-publish
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.found_documents (finder_user_id, document_type_id, holder_name_enc, holder_name_tokens, found_on, district_id)
    VALUES ('cccccccc-0000-0000-0000-000000000001', 1, '\x01', ARRAY['\x01'::bytea], '2026-12-04', 11)$$,
    'row-level security');                                       -- cannot submit in someone else's name
WITH u AS (UPDATE found_documents SET location_note = 'x' WHERE id = :'F1' RETURNING 1)
SELECT rangisha_test.expect(count(*), 0, 'finder cannot UPDATE found document (no policy)') FROM u;
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.document_images (found_document_id, purpose, uploaded_by_user_id, storage_area, storage_key, mime_type, byte_size, sha256)
    VALUES ('20000000-0000-0000-0000-000000000001', 'DOCUMENT_BACK', 'bbbbbbbb-0000-0000-0000-000000000001', 'PRIVATE',
            'f/50/50000000-0000-0000-0000-000000000002.jpg', 'image/jpeg', 1000, sha256('x'::bytea))$$,
    'row-level security|img_private_is_clean');                  -- cannot skip the malware scan
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.document_images (found_document_id, purpose, uploaded_by_user_id, storage_key, mime_type, byte_size, sha256)
    VALUES ('20000000-0000-0000-0000-000000000001', 'DOCUMENT_BACK', 'bbbbbbbb-0000-0000-0000-000000000001',
            '../../etc/passwd', 'image/jpeg', 1000, sha256('y'::bytea))$$,
    'img_key_format');                                           -- no user-controlled object keys
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.document_images (found_document_id, purpose, uploaded_by_user_id, storage_key, mime_type, byte_size, sha256)
    VALUES ('20000000-0000-0000-0000-000000000001', 'DOCUMENT_BACK', 'bbbbbbbb-0000-0000-0000-000000000001',
            'q/50/50000000-0000-0000-0000-000000000003.jpg', 'image/svg+xml', 1000, sha256('z'::bytea))$$,
    'mime_type');                                                -- only raster image types

-- ============================================================================
-- 3. Worker: malware scan + EXIF strip, move to private bucket
-- ============================================================================
\echo '--- 3. image pipeline (worker)'
RESET ROLE; SET ROLE rangisha_worker;
UPDATE document_images SET storage_area = 'PRIVATE', scan_status = 'CLEAN', scanned_at = now(), exif_stripped = true,
       mime_type = 'image/webp',
       storage_key   = 'f/50/50000000-0000-0000-0000-000000000001.webp',
       thumbnail_key = 'f/50/50000000-0000-0000-0000-000000000001_t.webp'
WHERE id = :'I1';
UPDATE found_documents SET status = 'UNDER_REVIEW' WHERE id = :'F1';
SELECT rangisha_test.expect_error($$SELECT password_hash FROM rangisha.admins$$, 'permission denied');  -- worker can't read credentials

-- ============================================================================
-- 4. Verifier V1 publishes; illegal transitions are refused
-- ============================================================================
\echo '--- 4. verifier review'
RESET ROLE; SET ROLE rangisha_app;
SELECT set_config('rangisha.actor_id', :'V1', false), set_config('rangisha.actor_kind', 'staff', false);
UPDATE found_documents SET status = 'AVAILABLE', reviewed_by_admin_id = :'V1', reviewed_at = now(),
       available_until = now() + interval '90 days'
WHERE id = :'F1';
SELECT rangisha_test.expect_error($$UPDATE rangisha.found_documents SET status = 'RETURNED', custody = 'RETURNED_TO_OWNER', returned_at = now()
    WHERE id = '20000000-0000-0000-0000-000000000001'$$, 'Illegal found_document status transition');

-- An agent pretending to be 'staff' is not treated as staff.
SELECT set_config('rangisha.actor_id', :'G1', false), set_config('rangisha.actor_kind', 'staff', false);
SELECT rangisha_test.expect((SELECT count(*) FROM lost_documents), 0, 'agent spoofing staff context sees nothing');

-- ============================================================================
-- 5. Worker: matching engine finds the exact-number match
-- ============================================================================
\echo '--- 5. matching (worker)'
RESET ROLE; SET ROLE rangisha_worker;
SELECT rangisha_test.expect((
    SELECT count(*) FROM found_documents f JOIN lost_documents l
      ON l.document_type_id = f.document_type_id AND l.doc_number_hmac = f.doc_number_hmac
    WHERE f.id = :'F1' AND l.status IN ('OPEN', 'POSSIBLE_MATCH')), 1, 'blind-index exact match');
SELECT rangisha_test.expect((
    SELECT count(*) FROM found_documents f JOIN lost_documents l
      ON l.holder_name_tokens && f.holder_name_tokens          -- word-order independent name match
    WHERE f.id = :'F1'), 1, 'name-token match ignores word order');
-- The engine can never create a confirmed match: candidates start PENDING_REVIEW.
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.document_matches (lost_document_id, found_document_id, document_type_id, method, score, status)
    SELECT '10000000-0000-0000-0000-000000000001', id, document_type_id, 'EXACT_NUMBER', 1.0, 'CONFIRMED'
    FROM rangisha.found_documents WHERE id = '20000000-0000-0000-0000-000000000001'$$, 'Illegal document_match status transition');
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.document_matches (lost_document_id, found_document_id, document_type_id, method, score)
    SELECT '10000000-0000-0000-0000-000000000001', id, document_type_id, 'SCORED', 0.2
    FROM rangisha.found_documents WHERE id = '20000000-0000-0000-0000-000000000001'$$, 'match_min_score');
INSERT INTO document_matches (id, lost_document_id, found_document_id, document_type_id, method, score, reasons)
SELECT :'M1', :'L1', :'F1', document_type_id, 'EXACT_NUMBER', 0.93, '{"number": "match", "dob": true}' FROM found_documents WHERE id = :'F1';
-- …and the system itself cannot confirm one either: a named reviewer is required.
SELECT rangisha_test.expect_error($$UPDATE rangisha.document_matches SET status = 'CONFIRMED'
    WHERE id = '30000000-0000-0000-0000-000000000001'$$, 'match_human_decision');

RESET ROLE; SET ROLE rangisha_app;
SELECT set_config('rangisha.actor_id', :'A', false), set_config('rangisha.actor_kind', 'citizen', false);
SELECT rangisha_test.expect((SELECT count(*) FROM document_matches), 0, 'owner cannot see a PENDING match (no fishing)');
SELECT rangisha_test.expect((SELECT count(*) FROM found_documents), 0, 'owner cannot see the found document before confirmation');

SELECT set_config('rangisha.actor_id', :'V2', false), set_config('rangisha.actor_kind', 'staff', false);
UPDATE document_matches SET status = 'CONFIRMED', reviewed_by_admin_id = :'V2', reviewed_at = now() WHERE id = :'M1';
SELECT rangisha_test.expect((SELECT count(*) FROM document_matches WHERE status = 'CONFIRMED'), 1, 'reviewer confirms the match');
UPDATE lost_documents  SET status = 'POSSIBLE_MATCH' WHERE id = :'L1';
UPDATE found_documents SET status = 'MATCHED'        WHERE id = :'F1';

SELECT set_config('rangisha.actor_id', :'A', false), set_config('rangisha.actor_kind', 'citizen', false);
SELECT rangisha_test.expect((SELECT count(*) FROM document_matches), 1, 'owner sees the CONFIRMED match');
RESET ROLE; SET ROLE rangisha_worker;
UPDATE document_matches SET owner_notified_at = now() WHERE id = :'M1';
-- A lost PASSPORT can never be matched with a found NATIONAL_ID (composite FKs).
INSERT INTO lost_documents (id, owner_user_id, document_type_id, holder_name_enc, holder_name_tokens, lost_from, lost_to)
SELECT '10000000-0000-0000-0000-000000000002', :'C', id, '\x03', ARRAY[sha256('uwase'::bytea)], '2026-12-01', '2026-12-02'
FROM document_types WHERE code = 'PASSPORT';
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.document_matches (lost_document_id, found_document_id, document_type_id, method, score)
    SELECT '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', id, 'MANUAL', 0.5
    FROM rangisha.document_types WHERE code = 'PASSPORT'$$, 'foreign key');

-- ============================================================================
-- 6. Recovery request
-- ============================================================================
\echo '--- 6. recovery request'
RESET ROLE; SET ROLE rangisha_app;
SELECT set_config('rangisha.actor_id', :'A', false), set_config('rangisha.actor_kind', 'citizen', false);
SELECT rangisha_test.expect((SELECT count(*) FROM found_documents), 1, 'owner sees the matched found document');
SELECT rangisha_test.expect((SELECT count(*) FROM document_images), 0, 'owner cannot see image metadata');

INSERT INTO recovery_requests (id, found_document_id, requester_user_id, lost_document_id, match_id,
                               submitted_doc_number_hmac, submitted_dob_hmac, number_check_passed, dob_check_passed)
VALUES (:'R1', :'F1', :'A', :'L1', :'M1', sha256('nid-1199080012345678'::bytea), sha256('1990-05-01'::bytea), true, true);

SELECT rangisha_test.expect_error($$INSERT INTO rangisha.recovery_requests (found_document_id, requester_user_id, submitted_dob_hmac)
    VALUES ('20000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', sha256('x'::bytea))$$,
    'rr_one_open_per_requester');                                 -- no duplicate open requests

-- The requester cannot approve their own request, even naming a real verifier.
SELECT rangisha_test.expect_error($$UPDATE rangisha.recovery_requests SET status = 'UNDER_REVIEW' WHERE id = '40000000-0000-0000-0000-000000000001';
    UPDATE rangisha.recovery_requests SET status = 'APPROVED', decided_by_admin_id = 'dddddddd-0000-0000-0000-000000000002',
        decided_at = now(), decision_reason = 'self', handover_collection_point_id = 'c0000000-0000-0000-0000-000000000001',
        pickup_code_hash = 'h', pickup_code_expires_at = now() + interval '7 days'
    WHERE id = '40000000-0000-0000-0000-000000000001'$$, 'row-level security');

-- The finder cannot claim the document they found.
SELECT set_config('rangisha.actor_id', :'B', false);
SELECT rangisha_test.expect_error($$INSERT INTO rangisha.recovery_requests (found_document_id, requester_user_id, submitted_dob_hmac)
    VALUES ('20000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', sha256('x'::bytea))$$,
    'finder cannot request recovery');

RESET ROLE; SET ROLE rangisha_worker;
UPDATE found_documents SET status = 'RECOVERY_REQUESTED' WHERE id = :'F1';
UPDATE lost_documents  SET status = 'RECOVERY_REQUESTED' WHERE id = :'L1';

-- ============================================================================
-- 7. Decision: four-eyes and permission checks
-- ============================================================================
\echo '--- 7. decision'
RESET ROLE; SET ROLE rangisha_app;
SELECT set_config('rangisha.actor_id', :'V1', false), set_config('rangisha.actor_kind', 'staff', false);
UPDATE recovery_requests SET status = 'UNDER_REVIEW' WHERE id = :'R1';
SELECT rangisha_test.expect_error($$UPDATE rangisha.recovery_requests SET status = 'APPROVED', decided_by_admin_id = 'dddddddd-0000-0000-0000-000000000001',
        decided_at = now(), decision_reason = 'ok', handover_collection_point_id = 'c0000000-0000-0000-0000-000000000001',
        pickup_code_hash = 'h', pickup_code_expires_at = now() + interval '7 days'
    WHERE id = '40000000-0000-0000-0000-000000000001'$$, 'must differ from the publishing verifier');
SELECT set_config('rangisha.actor_id', :'S', false);
SELECT rangisha_test.expect_error($$UPDATE rangisha.recovery_requests SET status = 'APPROVED', decided_by_admin_id = 'ffffffff-0000-0000-0000-000000000001',
        decided_at = now(), decision_reason = 'ok', handover_collection_point_id = 'c0000000-0000-0000-0000-000000000001',
        pickup_code_hash = 'h', pickup_code_expires_at = now() + interval '7 days'
    WHERE id = '40000000-0000-0000-0000-000000000001'$$, 'permission recovery:decide');   -- super admin may not decide

SELECT set_config('rangisha.actor_id', :'V2', false);
UPDATE recovery_requests SET status = 'APPROVED', decided_by_admin_id = :'V2', decided_at = now(),
       decision_reason = 'Number and DOB match; police certificate seen',
       handover_collection_point_id = :'CP1',
       pickup_code_hash = '$argon2id$v=19$m=65536,t=3,p=4$pickup', pickup_code_expires_at = now() + interval '7 days'
WHERE id = :'R1';
UPDATE found_documents SET status = 'AWAITING_HANDOVER' WHERE id = :'F1';

-- ============================================================================
-- 8. Finder drops the document at CP1; agent G1 receives and hands over
-- ============================================================================
\echo '--- 8. custody and handover'
SELECT set_config('rangisha.actor_id', :'G1', false), set_config('rangisha.actor_kind', 'agent', false);
SELECT rangisha_test.expect((SELECT count(*) FROM collection_point_inventory WHERE doc_number_masked = '••••5678'), 1,
       'agent inventory shows masked number only');
SELECT rangisha_test.expect((SELECT count(*) FROM lost_documents), 0, 'agent cannot see lost reports');
SELECT rangisha_test.expect((SELECT count(*) FROM document_images), 0, 'agent cannot see images');

UPDATE found_documents SET custody = 'AT_COLLECTION_POINT', received_at_point_at = now(), received_by_admin_id = :'G1'
WHERE id = :'F1';
SELECT rangisha_test.expect_error($$UPDATE rangisha.found_documents SET collection_point_id = 'c0000000-0000-0000-0000-000000000002'
    WHERE id = '20000000-0000-0000-0000-000000000001'$$, 'row-level security|own collection point');

UPDATE recovery_requests SET status = 'COMPLETED', handed_over_at = now(), handed_over_by_admin_id = :'G1',
       identity_check = 'PHOTO_ON_DOCUMENT', pickup_code_hash = NULL, closed_at = now()
WHERE id = :'R1';
UPDATE found_documents SET status = 'RETURNED', custody = 'RETURNED_TO_OWNER', returned_at = now() WHERE id = :'F1';

RESET ROLE; SET ROLE rangisha_worker;
UPDATE lost_documents SET status = 'RECOVERED', closed_at = now() WHERE id = :'L1';

-- ============================================================================
-- 9. Retention purge (worker) — personal data removed, statistics kept
-- ============================================================================
\echo '--- 9. retention purge'
UPDATE document_images SET storage_key = NULL, thumbnail_key = NULL, purged_at = now() WHERE found_document_id = :'F1';
UPDATE found_documents SET doc_number_hmac = NULL, doc_number_enc = NULL, doc_number_last4 = NULL,
       holder_name_enc = NULL, holder_name_tokens = NULL, holder_dob_hmac = NULL, holder_dob_enc = NULL,
       location_note = NULL, data_purged_at = now() WHERE id = :'F1';
UPDATE lost_documents SET doc_number_hmac = NULL, doc_number_enc = NULL, doc_number_last4 = NULL,
       holder_name_enc = NULL, holder_name_tokens = NULL, holder_dob_hmac = NULL, holder_dob_enc = NULL,
       data_purged_at = now() WHERE id = :'L1';
UPDATE recovery_requests SET submitted_doc_number_hmac = NULL, submitted_dob_hmac = NULL, data_purged_at = now() WHERE id = :'R1';
SELECT rangisha_test.expect_error($$UPDATE rangisha.found_documents SET data_purged_at = now(), holder_name_enc = '\x01', holder_name_tokens = ARRAY['\x01'::bytea]
    WHERE id = '20000000-0000-0000-0000-000000000001'$$, 'found_purged_is_empty');
SELECT rangisha_test.expect((SELECT count(*) FROM found_documents WHERE status = 'RETURNED' AND data_purged_at IS NOT NULL), 1,
       'returned document kept for statistics with PII removed');
SELECT rangisha_test.expect_error($$DELETE FROM rangisha.found_documents$$, 'permission denied');   -- no hard deletes

-- ============================================================================
-- 9b. Passports need two different verifiers (four-eyes)
-- ============================================================================
\echo '--- 9b. passport four-eyes'
RESET ROLE; SET ROLE rangisha_worker;
INSERT INTO found_documents (id, finder_user_id, document_type_id, doc_number_hmac, doc_number_enc, doc_number_last4,
                             found_on, district_id, status)
SELECT '20000000-0000-0000-0000-000000000002', :'B', id, sha256('pp-PC123456'::bytea), '\x04', '3456', '2026-12-05', 12, 'SUBMITTED'
FROM document_types WHERE code = 'PASSPORT';
UPDATE found_documents SET status = 'UNDER_REVIEW' WHERE id = '20000000-0000-0000-0000-000000000002';
UPDATE found_documents SET status = 'AVAILABLE', reviewed_by_admin_id = :'V1', reviewed_at = now(),
       available_until = now() + interval '90 days' WHERE id = '20000000-0000-0000-0000-000000000002';
INSERT INTO recovery_requests (id, found_document_id, requester_user_id, submitted_doc_number_hmac, status)
VALUES ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', :'C', sha256('pp-PC123456'::bytea), 'SUBMITTED');
UPDATE recovery_requests SET status = 'UNDER_REVIEW' WHERE id = '40000000-0000-0000-0000-000000000002';
SELECT rangisha_test.expect_error($$UPDATE rangisha.recovery_requests SET status = 'APPROVED',
        decided_by_admin_id = 'dddddddd-0000-0000-0000-000000000002', decided_at = now(), decision_reason = 'ok',
        handover_collection_point_id = 'c0000000-0000-0000-0000-000000000002', pickup_code_hash = 'h',
        pickup_code_expires_at = now() + interval '7 days'
    WHERE id = '40000000-0000-0000-0000-000000000002'$$, 'PASSPORT recovery requires a second approver');
SELECT rangisha_test.expect_error($$UPDATE rangisha.recovery_requests SET status = 'APPROVED',
        decided_by_admin_id = 'dddddddd-0000-0000-0000-000000000002', second_approver_admin_id = 'dddddddd-0000-0000-0000-000000000001',
        decided_at = now(), decision_reason = 'ok',
        handover_collection_point_id = 'c0000000-0000-0000-0000-000000000002', pickup_code_hash = 'h',
        pickup_code_expires_at = now() + interval '7 days'
    WHERE id = '40000000-0000-0000-0000-000000000002'$$, 'second approver must differ from the publishing verifier');

-- ============================================================================
-- 10. Audit log: append-only and tamper-evident
-- ============================================================================
\echo '--- 10. audit log'
RESET ROLE; SET ROLE rangisha_app;
INSERT INTO audit_logs (actor_type, actor_user_id, action, entity_type, entity_id, ip_address, details) VALUES
    ('ADMIN', :'V1', 'found_document.approve', 'found_document', :'F1', '41.186.0.10', '{"from":"UNDER_REVIEW"}'),
    ('ADMIN', :'V1', 'image.view_original',    'document_image', :'I1', '41.186.0.10', '{}'),
    ('ADMIN', :'V2', 'recovery_request.approve','recovery_request', :'R1', '41.186.0.11', '{}'),
    ('SYSTEM', NULL, 'retention.purge',        'found_document', :'F1', NULL, '{"category":"found_images_after_return"}');
SELECT set_config('rangisha.actor_id', :'V1', false), set_config('rangisha.actor_kind', 'staff', false);
SELECT rangisha_test.expect((SELECT count(*) FROM audit_logs), 2, 'app role sees only the actor''s own audit rows');
SELECT set_config('rangisha.actor_id', :'A', false), set_config('rangisha.actor_kind', 'citizen', false);
SELECT rangisha_test.expect((SELECT count(*) FROM audit_logs), 0, 'citizen cannot read staff audit rows');
SELECT rangisha_test.expect_error($$UPDATE rangisha.audit_logs SET details = '{"x":1}' WHERE id = 2$$, 'permission denied|append-only');
RESET ROLE; SET ROLE rangisha_retention;
SELECT rangisha_test.expect_error($$DELETE FROM rangisha.audit_logs WHERE id = 1$$, 'append-only');  -- not yet 5 years old
RESET ROLE; SET ROLE rangisha_auditor;
SELECT rangisha_test.expect((SELECT max(id) FROM rangisha.audit_logs), 4, 'gapless audit ids');
SELECT rangisha_test.expect(coalesce(rangisha.verify_audit_chain(), 0), 0, 'audit chain intact');
SELECT rangisha_test.expect_error($$SELECT * FROM rangisha.users$$, 'permission denied');  -- auditor sees no PII tables
SELECT rangisha_test.expect((SELECT count(*) FROM rangisha_reporting.found_documents_monthly), 0,
       'reporting suppresses cells with fewer than 5 documents');

-- Simulate an attacker with superuser rights editing a row behind the triggers.
RESET ROLE;
ALTER TABLE audit_logs DISABLE TRIGGER audit_no_update_delete;
UPDATE audit_logs SET details = '{"from":"FORGED"}' WHERE id = 1;
ALTER TABLE audit_logs ENABLE TRIGGER audit_no_update_delete;
SELECT rangisha_test.expect(rangisha.verify_audit_chain(), 1, 'tampering detected at row 1');

\echo '=== ALL TESTS PASSED ==='
