-- =============================================================================
-- Rangisha — privileges, row-level security and safe views
-- File 3 of 3: run as rangisha_owner after 01_schema.sql and 02_seed.sql.
--
-- Request context: at the start of every transaction the Flask API runs
--   SELECT set_config('rangisha.actor_id',   '<user uuid>', true),
--          set_config('rangisha.actor_kind', 'citizen' | 'staff' | 'agent' | 'auth', true);
-- (transaction-local, so it is safe behind PgBouncer transaction pooling).
-- If the context is missing, policies match nothing: RLS fails closed.
--
-- RLS is a SECOND line of defence against application bugs (a forgotten
-- WHERE owner_id = ...). It is not a defence against an attacker who can run
-- arbitrary SQL as rangisha_app; fine-grained permissions (role_permissions)
-- are enforced in the API and, for critical columns, by the triggers in file 1.
-- =============================================================================

BEGIN;
SET LOCAL search_path = rangisha, pg_catalog;

-- -----------------------------------------------------------------------------
-- 1. Start from zero
-- -----------------------------------------------------------------------------
REVOKE ALL ON SCHEMA rangisha FROM PUBLIC;
REVOKE ALL ON ALL TABLES    IN SCHEMA rangisha FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA rangisha FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA rangisha FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA rangisha REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

GRANT USAGE ON SCHEMA rangisha TO rangisha_app, rangisha_worker, rangisha_auditor, rangisha_retention;

-- -----------------------------------------------------------------------------
-- 2. Request-context helpers
-- -----------------------------------------------------------------------------
CREATE FUNCTION current_actor_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('rangisha.actor_id', true), '')::uuid
$$;

CREATE FUNCTION current_actor_kind() RETURNS text
LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('rangisha.actor_kind', true), '')
$$;

-- 'staff' context is only honoured for a real, ACTIVE, non-agent admin.
CREATE FUNCTION actor_is_staff() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
    SELECT current_actor_kind() = 'staff' AND EXISTS (
        SELECT 1 FROM admins a JOIN roles r ON r.id = a.role_id
        WHERE a.user_id = current_actor_id() AND a.status = 'ACTIVE' AND NOT r.requires_collection_point)
$$;

-- The agent's collection point is read from the admins table, never from the client.
CREATE FUNCTION actor_collection_point() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
    SELECT a.collection_point_id FROM admins a
    WHERE current_actor_kind() = 'agent' AND a.user_id = current_actor_id() AND a.status = 'ACTIVE'
$$;

GRANT EXECUTE ON FUNCTION current_actor_id(), current_actor_kind(), actor_is_staff(), actor_collection_point(),
                          admin_has_permission(uuid, text)
      TO rangisha_app, rangisha_worker;

-- -----------------------------------------------------------------------------
-- 3. Table privileges. Nobody gets DELETE on business data: "deleting" personal
--    data means purging fields (UPDATE ... SET x_enc = NULL, data_purged_at = now()).
-- -----------------------------------------------------------------------------
GRANT SELECT ON provinces, districts, sectors, issuing_authorities, document_types, collection_points,
                roles, permissions, role_permissions, status_transitions, retention_policies
      TO rangisha_app, rangisha_worker;

-- Super-admin screens (the API checks the *:manage permissions).
GRANT INSERT, UPDATE ON issuing_authorities, document_types, collection_points TO rangisha_app;
GRANT UPDATE (retain_days, updated_by_admin_id) ON retention_policies TO rangisha_app;

GRANT SELECT, INSERT, UPDATE ON users, admins, lost_documents, found_documents,
                                document_matches, recovery_requests, document_images
      TO rangisha_app;

-- Worker: no access to staff credentials (column-level grant).
GRANT SELECT, INSERT, UPDATE ON users, lost_documents, found_documents,
                                document_matches, recovery_requests, document_images
      TO rangisha_worker;
GRANT SELECT (user_id, role_id, collection_point_id, status) ON admins TO rangisha_worker;

GRANT USAGE ON SEQUENCE lost_reference_seq, found_reference_seq, recovery_reference_seq
      TO rangisha_app, rangisha_worker;

-- Audit log: append + read for runtime roles; nobody can UPDATE (trigger also blocks it).
GRANT INSERT, SELECT ON audit_logs TO rangisha_app, rangisha_worker;
GRANT SELECT          ON audit_logs TO rangisha_auditor;
GRANT SELECT, DELETE  ON audit_logs TO rangisha_retention;
GRANT EXECUTE ON FUNCTION verify_audit_chain(), audit_row_digest(audit_logs) TO rangisha_auditor;

-- -----------------------------------------------------------------------------
-- 4. Row-level security
-- -----------------------------------------------------------------------------
ALTER TABLE users             ENABLE ROW LEVEL SECURITY;
ALTER TABLE lost_documents    ENABLE ROW LEVEL SECURITY;
ALTER TABLE found_documents   ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_matches  ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_images   ENABLE ROW LEVEL SECURITY;

-- Background worker sees everything it has privileges on.
CREATE POLICY worker_all ON users             TO rangisha_worker USING (true) WITH CHECK (true);
CREATE POLICY worker_all ON lost_documents    TO rangisha_worker USING (true) WITH CHECK (true);
CREATE POLICY worker_all ON found_documents   TO rangisha_worker USING (true) WITH CHECK (true);
CREATE POLICY worker_all ON document_matches  TO rangisha_worker USING (true) WITH CHECK (true);
CREATE POLICY worker_all ON recovery_requests TO rangisha_worker USING (true) WITH CHECK (true);
CREATE POLICY worker_all ON document_images   TO rangisha_worker USING (true) WITH CHECK (true);

-- users: yourself; staff; the login/OTP flow ('auth') which looks users up by phone_hmac.
CREATE POLICY users_app ON users TO rangisha_app
    USING      (id = current_actor_id() OR actor_is_staff() OR current_actor_kind() = 'auth')
    WITH CHECK (id = current_actor_id() OR actor_is_staff() OR current_actor_kind() = 'auth');

-- lost_documents: the owner, or staff.
CREATE POLICY lost_app ON lost_documents TO rangisha_app
    USING      (owner_user_id = current_actor_id() OR actor_is_staff())
    WITH CHECK (owner_user_id = current_actor_id() OR actor_is_staff());

-- found_documents
CREATE POLICY found_select ON found_documents FOR SELECT TO rangisha_app USING (
       actor_is_staff()
    OR finder_user_id = current_actor_id()
    OR collection_point_id = actor_collection_point()
    OR EXISTS (SELECT 1 FROM recovery_requests rr                -- you asked to recover it
               WHERE rr.found_document_id = found_documents.id
                 AND rr.requester_user_id = current_actor_id())
    OR EXISTS (SELECT 1 FROM document_matches m                  -- it matches your lost report
               JOIN lost_documents l ON l.id = m.lost_document_id
               WHERE m.found_document_id = found_documents.id
                 AND m.status = 'CONFIRMED'
                 AND l.owner_user_id = current_actor_id()));
CREATE POLICY found_insert ON found_documents FOR INSERT TO rangisha_app WITH CHECK (
       (current_actor_kind() = 'citizen' AND finder_user_id = current_actor_id()
        AND status = 'SUBMITTED' AND reviewed_by_admin_id IS NULL)
    OR collection_point_id = actor_collection_point());          -- walk-in intake by agent
-- Citizens never UPDATE found documents (the finder's edits go through staff).
CREATE POLICY found_update ON found_documents FOR UPDATE TO rangisha_app
    USING      (actor_is_staff() OR collection_point_id = actor_collection_point())
    WITH CHECK (actor_is_staff() OR collection_point_id = actor_collection_point());

-- document_matches: staff manage; owners see matches on their own reports.
CREATE POLICY matches_select ON document_matches FOR SELECT TO rangisha_app USING (
       actor_is_staff()
    OR EXISTS (SELECT 1 FROM lost_documents l
               WHERE l.id = document_matches.lost_document_id AND l.owner_user_id = current_actor_id()));
CREATE POLICY matches_insert ON document_matches FOR INSERT TO rangisha_app WITH CHECK (actor_is_staff());
CREATE POLICY matches_update ON document_matches FOR UPDATE TO rangisha_app
    USING (actor_is_staff()) WITH CHECK (actor_is_staff());

-- recovery_requests
CREATE POLICY rr_select ON recovery_requests FOR SELECT TO rangisha_app USING (
       actor_is_staff()
    OR requester_user_id = current_actor_id()
    OR handover_collection_point_id = actor_collection_point());
CREATE POLICY rr_insert ON recovery_requests FOR INSERT TO rangisha_app WITH CHECK (
       current_actor_kind() = 'citizen' AND requester_user_id = current_actor_id()
       AND status = 'SUBMITTED' AND decided_by_admin_id IS NULL);
-- A requester may only move their own request between non-decision states
-- (answer an info request, cancel); they can never write a decision.
CREATE POLICY rr_update_requester ON recovery_requests FOR UPDATE TO rangisha_app
    USING      (current_actor_kind() = 'citizen' AND requester_user_id = current_actor_id())
    WITH CHECK (current_actor_kind() = 'citizen' AND requester_user_id = current_actor_id()
                AND status IN ('SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'CANCELLED')
                AND decided_by_admin_id IS NULL AND second_approver_admin_id IS NULL);
CREATE POLICY rr_update_staff ON recovery_requests FOR UPDATE TO rangisha_app
    USING      (actor_is_staff() OR handover_collection_point_id = actor_collection_point())
    WITH CHECK (actor_is_staff() OR handover_collection_point_id = actor_collection_point());

-- document_images: metadata visible to the uploader and staff only. Agents
-- never see image rows; citizens never get image URLs (enforced by the API).
CREATE POLICY img_select ON document_images FOR SELECT TO rangisha_app
    USING (actor_is_staff() OR uploaded_by_user_id = current_actor_id());
CREATE POLICY img_insert ON document_images FOR INSERT TO rangisha_app
    WITH CHECK (uploaded_by_user_id = current_actor_id()
                AND storage_area = 'QUARANTINE' AND scan_status = 'PENDING');
CREATE POLICY img_update ON document_images FOR UPDATE TO rangisha_app
    USING (actor_is_staff()) WITH CHECK (actor_is_staff());

-- -----------------------------------------------------------------------------
-- 5. Masked view for collection-point agents (no names, no numbers, no images)
-- -----------------------------------------------------------------------------
CREATE VIEW collection_point_inventory WITH (security_barrier) AS
SELECT f.id                         AS found_document_id,
       f.reference_code,
       dt.code                      AS document_type,
       CASE WHEN f.doc_number_last4 IS NULL THEN NULL
            ELSE '••••' || f.doc_number_last4 END AS doc_number_masked,
       f.status,
       f.custody,
       f.received_at_point_at,
       f.available_until,
       rr.id                        AS recovery_request_id,
       rr.reference_code            AS recovery_reference_code,
       rr.status                    AS recovery_status,
       rr.pickup_code_expires_at
FROM found_documents f
JOIN document_types dt ON dt.id = f.document_type_id
LEFT JOIN recovery_requests rr
       ON rr.found_document_id = f.id AND rr.status IN ('APPROVED', 'COMPLETED')
WHERE f.collection_point_id = actor_collection_point();

GRANT SELECT ON collection_point_inventory TO rangisha_app;

-- -----------------------------------------------------------------------------
-- 6. Anonymised reporting (auditors, dashboards). Cells with fewer than 5
--    documents are suppressed so small districts cannot identify a person.
-- -----------------------------------------------------------------------------
CREATE SCHEMA rangisha_reporting;
REVOKE ALL ON SCHEMA rangisha_reporting FROM PUBLIC;
GRANT USAGE ON SCHEMA rangisha_reporting TO rangisha_auditor, rangisha_app;

CREATE VIEW rangisha_reporting.found_documents_monthly AS
SELECT date_trunc('month', f.created_at AT TIME ZONE 'Africa/Kigali')::date AS month,
       dt.code   AS document_type,
       p.name_en AS province,
       d.name    AS district,
       f.status,
       count(*)  AS documents
FROM rangisha.found_documents f
JOIN rangisha.document_types dt ON dt.id = f.document_type_id
JOIN rangisha.districts d       ON d.id  = f.district_id
JOIN rangisha.provinces p       ON p.id  = d.province_id
GROUP BY 1, 2, 3, 4, 5
HAVING count(*) >= 5;

CREATE VIEW rangisha_reporting.recovery_outcomes_monthly AS
SELECT date_trunc('month', rr.closed_at AT TIME ZONE 'Africa/Kigali')::date AS month,
       dt.code   AS document_type,
       rr.status AS outcome,
       count(*)  AS requests,
       round(avg(extract(epoch FROM rr.closed_at - rr.created_at) / 86400)::numeric, 1) AS avg_days_to_close
FROM rangisha.recovery_requests rr
JOIN rangisha.found_documents f ON f.id = rr.found_document_id
JOIN rangisha.document_types dt ON dt.id = f.document_type_id
WHERE rr.closed_at IS NOT NULL
GROUP BY 1, 2, 3
HAVING count(*) >= 5;

GRANT SELECT ON ALL TABLES IN SCHEMA rangisha_reporting TO rangisha_auditor, rangisha_app;

COMMIT;
