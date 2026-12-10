-- =============================================================================
-- Rangisha — cluster-level database roles
-- File 0: run ONCE per cluster by the DBA (superuser), connected to the
-- rangisha database, BEFORE 01_schema.sql.
--
-- Passwords are never written here. Set them from Vault, out of band:
--   ALTER ROLE rangisha_app PASSWORD '<from vault>';
-- =============================================================================

DO $$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY[
        'rangisha_owner',      -- owns schema objects; used only by migrations
        'rangisha_app',        -- Flask API (all HTTP requests)
        'rangisha_worker',     -- Celery: image pipeline, matching, SMS, retention purges
        'rangisha_auditor',    -- read-only: audit log + anonymised reporting views
        'rangisha_retention'   -- the only role allowed to delete audit rows older than 5 years
    ] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format(
                'CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', r);
        END IF;
    END LOOP;
END $$;

-- Nobody but these roles may connect; nobody may create objects in public.
DO $$
BEGIN
    EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO rangisha_owner, rangisha_app, rangisha_worker, rangisha_auditor, rangisha_retention',
                   current_database());
    EXECUTE format('GRANT CREATE ON DATABASE %I TO rangisha_owner', current_database());
END $$;
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- Safety settings for runtime roles.
ALTER ROLE rangisha_app    SET statement_timeout = '15s';
ALTER ROLE rangisha_app    SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE rangisha_app    SET default_transaction_isolation = 'read committed';
ALTER ROLE rangisha_worker SET statement_timeout = '5min';
ALTER ROLE rangisha_worker SET default_transaction_isolation = 'read committed';
ALTER ROLE rangisha_auditor SET default_transaction_read_only = on;
