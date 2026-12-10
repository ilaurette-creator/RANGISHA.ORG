-- =============================================================================
-- Rangisha — PostgreSQL schema (PostgreSQL 16+)
-- File 1 of 3: types, tables, constraints, indexes, integrity triggers.
--
-- Run as the migration owner role (rangisha_owner), inside one transaction.
-- No image bytes are ever stored here: document_images holds only metadata and
-- the object-storage key of a file that lives in the private MinIO bucket.
--
-- Sensitive values arrive from the Flask application ALREADY protected:
--   *_hmac  : HMAC-SHA256(normalised value, secret "blind-index" key) -> 32 bytes,
--             used for exact matching / uniqueness without storing plaintext.
--   *_enc   : AES-256-GCM envelope-encrypted ciphertext (key held in Vault),
--             readable only by code paths holding the pii:view_decrypted permission.
--   *_tokens: array of HMACs of individual normalised name words, so
--             "UWASE Marie" and "Marie Uwase" match without storing names.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS rangisha;
SET LOCAL search_path = rangisha, pg_catalog;

-- -----------------------------------------------------------------------------
-- 1. Enumerated types (status values and other closed vocabularies)
-- -----------------------------------------------------------------------------
CREATE TYPE language_code          AS ENUM ('rw', 'en', 'fr');
CREATE TYPE mobile_operator        AS ENUM ('MTN', 'AIRTEL');
CREATE TYPE user_status            AS ENUM ('ACTIVE', 'SUSPENDED', 'PENDING_DELETION', 'DELETED');
CREATE TYPE admin_status           AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'REVOKED');
CREATE TYPE collection_point_type  AS ENUM ('POLICE_STATION', 'SECTOR_OFFICE', 'HQ');

CREATE TYPE lost_document_status AS ENUM (
    'OPEN',                -- reported, searching
    'POSSIBLE_MATCH',      -- a found document may be this one
    'RECOVERY_REQUESTED',  -- owner has filed a recovery request
    'RECOVERED',           -- document handed back (terminal)
    'CLOSED',              -- closed by owner, e.g. found it themselves (terminal)
    'EXPIRED'              -- not renewed after 6 months (can be renewed -> OPEN)
);

CREATE TYPE found_document_status AS ENUM (
    'SUBMITTED',                 -- uploaded, images being scanned/processed
    'UNDER_REVIEW',              -- waiting for a verifier
    'AVAILABLE',                 -- verified, eligible for matching
    'MATCHED',                   -- linked to at least one lost report
    'RECOVERY_REQUESTED',        -- an owner has filed a recovery request
    'AWAITING_HANDOVER',         -- request approved, waiting for pickup
    'RETURNED',                  -- handed to owner (terminal)
    'REJECTED',                  -- spam / not a document / infected file (terminal)
    'TRANSFERRED_TO_AUTHORITY'   -- unclaimed, sent to NIDA/DGIE/RNP... (terminal)
);

CREATE TYPE custody_status AS ENUM (
    'WITH_FINDER', 'AT_COLLECTION_POINT', 'RETURNED_TO_OWNER', 'TRANSFERRED_TO_AUTHORITY'
);

CREATE TYPE match_method  AS ENUM ('EXACT_NUMBER', 'NAME_AND_DOB', 'MANUAL');
CREATE TYPE match_status  AS ENUM ('PENDING_REVIEW', 'CONFIRMED', 'DISMISSED');

CREATE TYPE recovery_request_status AS ENUM (
    'SUBMITTED',       -- owner answered the challenge questions
    'UNDER_REVIEW',    -- verifier is examining it
    'INFO_REQUESTED',  -- verifier asked for more evidence
    'APPROVED',        -- pickup code issued, waiting at a collection point
    'COMPLETED',       -- handed over (terminal)
    'REJECTED',        -- ownership not proven (terminal)
    'CANCELLED',       -- withdrawn by requester or admin (terminal)
    'EXPIRED'          -- info never supplied / pickup never made (terminal)
);

CREATE TYPE identity_check_method AS ENUM (
    'PHOTO_ON_DOCUMENT', 'OTHER_OFFICIAL_ID', 'OFFICER_KNOWN_IDENTITY'
);

CREATE TYPE image_purpose     AS ENUM ('DOCUMENT_FRONT', 'DOCUMENT_BACK', 'RECOVERY_EVIDENCE');
CREATE TYPE image_scan_status AS ENUM ('PENDING', 'CLEAN', 'INFECTED', 'INVALID');
CREATE TYPE storage_area      AS ENUM ('QUARANTINE', 'PRIVATE');  -- bucket names live in config
CREATE TYPE actor_type        AS ENUM ('CITIZEN', 'ADMIN', 'SYSTEM', 'ANONYMOUS');

-- -----------------------------------------------------------------------------
-- 2. Shared helper functions
-- -----------------------------------------------------------------------------
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Reference data: geography, authorities, document types
-- -----------------------------------------------------------------------------
CREATE TABLE provinces (
    id        smallint PRIMARY KEY,
    code      varchar(10)  NOT NULL UNIQUE,
    name_en   varchar(60)  NOT NULL UNIQUE,
    name_rw   varchar(60)  NOT NULL UNIQUE
);

CREATE TABLE districts (
    id           smallint PRIMARY KEY,
    province_id  smallint    NOT NULL REFERENCES provinces (id),
    name         varchar(60) NOT NULL UNIQUE
);
CREATE INDEX districts_province_idx ON districts (province_id);

CREATE TABLE sectors (
    id           integer PRIMARY KEY,
    district_id  smallint    NOT NULL REFERENCES districts (id),
    name         varchar(60) NOT NULL,
    UNIQUE (district_id, name),
    UNIQUE (district_id, id)          -- target of composite FKs (sector must be in district)
);

CREATE TABLE issuing_authorities (
    id       smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code     varchar(20)  NOT NULL UNIQUE CHECK (code ~ '^[A-Z_]{2,20}$'),
    name     varchar(120) NOT NULL
);

CREATE TABLE document_types (
    id                     smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                   varchar(40)  NOT NULL UNIQUE CHECK (code ~ '^[A-Z_]{2,40}$'),
    name_en                varchar(80)  NOT NULL,
    name_rw                varchar(80)  NOT NULL,
    name_fr                varchar(80)  NOT NULL,
    issuing_authority_id   smallint REFERENCES issuing_authorities (id),
    number_pattern         text,         -- regex the app applies after normalisation
    stores_full_number     boolean NOT NULL DEFAULT true,   -- false for bank cards (last 4 only)
    requires_four_eyes     boolean NOT NULL DEFAULT false,  -- 2 verifiers must approve recovery
    is_active              boolean NOT NULL DEFAULT true
);

-- -----------------------------------------------------------------------------
-- 4. Collection points (police stations, sector offices, HQ)
-- -----------------------------------------------------------------------------
CREATE TABLE collection_points (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code            varchar(30)  NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9-]{3,30}$'),
    name            varchar(120) NOT NULL,
    point_type      collection_point_type NOT NULL,
    district_id     smallint NOT NULL REFERENCES districts (id),
    sector_id       integer,
    address         varchar(300),
    opening_hours   varchar(200),
    public_phone    varchar(20),          -- the office's public line, not a person's
    is_active       boolean NOT NULL DEFAULT true,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (district_id, sector_id) REFERENCES sectors (district_id, id)
);
CREATE INDEX collection_points_district_idx ON collection_points (district_id) WHERE is_active;

-- -----------------------------------------------------------------------------
-- 5. Users (every person: citizens, finders, and the person behind each admin)
-- -----------------------------------------------------------------------------
CREATE TABLE users (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_hmac              bytea UNIQUE,             -- login lookup (blind index)
    phone_enc               bytea,                    -- for sending SMS
    phone_masked            varchar(20),              -- e.g. '+250 78* *** *12'
    mobile_operator         mobile_operator,          -- SMS routing MTN / Airtel
    full_name_enc           bytea,
    email_hmac              bytea UNIQUE,
    email_enc               bytea,
    preferred_language      language_code NOT NULL DEFAULT 'rw',
    status                  user_status   NOT NULL DEFAULT 'ACTIVE',
    privacy_notice_version  varchar(20),
    privacy_consent_at      timestamptz,
    phone_verified_at       timestamptz,
    last_seen_at            timestamptz,
    enc_key_version         smallint NOT NULL DEFAULT 1 CHECK (enc_key_version > 0),
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    deleted_at              timestamptz,

    CONSTRAINT users_hmac_len CHECK (octet_length(phone_hmac) = 32 AND octet_length(email_hmac) = 32),
    CONSTRAINT users_email_pair CHECK ((email_hmac IS NULL) = (email_enc IS NULL)),
    CONSTRAINT users_live_has_phone CHECK (
        status = 'DELETED'
        OR (phone_hmac IS NOT NULL AND phone_enc IS NOT NULL
            AND phone_masked IS NOT NULL AND mobile_operator IS NOT NULL)),
    CONSTRAINT users_live_has_consent CHECK (
        status = 'DELETED'
        OR (privacy_consent_at IS NOT NULL AND privacy_notice_version IS NOT NULL)),
    -- A deleted account is anonymised in place (rows referencing it must survive
    -- for audit), so every personal field must be gone.
    CONSTRAINT users_deleted_is_scrubbed CHECK (
        (status = 'DELETED') = (deleted_at IS NOT NULL)
        AND (status <> 'DELETED'
             OR (phone_hmac IS NULL AND phone_enc IS NULL AND phone_masked IS NULL
                 AND full_name_enc IS NULL AND email_hmac IS NULL AND email_enc IS NULL)))
);
CREATE INDEX users_inactivity_idx ON users (last_seen_at) WHERE status = 'ACTIVE';

-- -----------------------------------------------------------------------------
-- 6. Role-based access control for staff
-- -----------------------------------------------------------------------------
CREATE TABLE roles (
    id                          smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                        varchar(40)  NOT NULL UNIQUE CHECK (code ~ '^[A-Z_]{2,40}$'),
    name                        varchar(80)  NOT NULL,
    description                 text         NOT NULL,
    requires_collection_point   boolean NOT NULL DEFAULT false
);

CREATE TABLE permissions (
    id           smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code         varchar(60) NOT NULL UNIQUE CHECK (code ~ '^[a-z_]+:[a-z_]+$'),
    description  text        NOT NULL
);

CREATE TABLE role_permissions (
    role_id        smallint NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
    permission_id  smallint NOT NULL REFERENCES permissions (id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);
CREATE INDEX role_permissions_permission_idx ON role_permissions (permission_id);

-- -----------------------------------------------------------------------------
-- 7. Admins (staff). One-to-one specialisation of users: an admin IS a user,
--    with extra credentials, one role and (for agents) one collection point.
-- -----------------------------------------------------------------------------
CREATE TABLE admins (
    user_id               uuid PRIMARY KEY REFERENCES users (id) ON DELETE RESTRICT,
    staff_number          varchar(30) NOT NULL UNIQUE,
    role_id               smallint NOT NULL REFERENCES roles (id),
    collection_point_id   uuid REFERENCES collection_points (id),
    password_hash         text CHECK (password_hash LIKE '$argon2id$%'),
    totp_secret_enc       bytea,
    mfa_enrolled_at       timestamptz,
    status                admin_status NOT NULL DEFAULT 'INVITED',
    failed_login_count    smallint NOT NULL DEFAULT 0 CHECK (failed_login_count BETWEEN 0 AND 100),
    locked_until          timestamptz,
    last_login_at         timestamptz,
    password_changed_at   timestamptz,
    invited_by_admin_id   uuid REFERENCES admins (user_id),
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    revoked_at            timestamptz,

    CONSTRAINT admins_active_needs_mfa CHECK (
        status <> 'ACTIVE'
        OR (password_hash IS NOT NULL AND totp_secret_enc IS NOT NULL AND mfa_enrolled_at IS NOT NULL)),
    CONSTRAINT admins_revoked_at CHECK ((status = 'REVOKED') = (revoked_at IS NOT NULL)),
    CONSTRAINT admins_not_self_invited CHECK (invited_by_admin_id IS DISTINCT FROM user_id)
);
CREATE INDEX admins_role_idx             ON admins (role_id);
CREATE INDEX admins_collection_point_idx ON admins (collection_point_id) WHERE collection_point_id IS NOT NULL;

-- Is this admin ACTIVE and does their role grant the permission?
CREATE FUNCTION admin_has_permission(p_admin uuid, p_permission text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
    SELECT EXISTS (
        SELECT 1
        FROM admins a
        JOIN role_permissions rp ON rp.role_id = a.role_id
        JOIN permissions p       ON p.id = rp.permission_id
        WHERE a.user_id = p_admin AND a.status = 'ACTIVE' AND p.code = p_permission);
$$;

CREATE FUNCTION assert_admin_permission(p_admin uuid, p_permission text, p_field text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
BEGIN
    IF p_admin IS NOT NULL AND NOT admin_has_permission(p_admin, p_permission) THEN
        RAISE EXCEPTION '% must be an ACTIVE admin holding permission %', p_field, p_permission
            USING ERRCODE = 'insufficient_privilege';
    END IF;
END $$;

CREATE FUNCTION admins_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
DECLARE
    v_needs_point boolean;
BEGIN
    SELECT requires_collection_point INTO v_needs_point FROM roles WHERE id = NEW.role_id;
    IF v_needs_point AND NEW.collection_point_id IS NULL THEN
        RAISE EXCEPTION 'This role must be assigned to a collection point' USING ERRCODE = 'check_violation';
    ELSIF NOT v_needs_point AND NEW.collection_point_id IS NOT NULL THEN
        RAISE EXCEPTION 'Only collection-point roles may have a collection point' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.invited_by_admin_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.invited_by_admin_id IS DISTINCT FROM OLD.invited_by_admin_id) THEN
        PERFORM assert_admin_permission(NEW.invited_by_admin_id, 'admin:manage', 'invited_by_admin_id');
    END IF;
    RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- 8. Lifecycle rules: allowed status transitions, enforced by trigger.
--    from_status = '' means "allowed initial status on INSERT".
-- -----------------------------------------------------------------------------
CREATE TABLE status_transitions (
    entity       varchar(30) NOT NULL
                 CHECK (entity IN ('lost_document', 'found_document', 'recovery_request', 'document_match')),
    from_status  varchar(40) NOT NULL,
    to_status    varchar(40) NOT NULL,
    PRIMARY KEY (entity, from_status, to_status),
    CHECK (from_status <> to_status)
);

CREATE FUNCTION enforce_status_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
DECLARE
    v_from text := CASE WHEN TG_OP = 'INSERT' THEN '' ELSE OLD.status::text END;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM status_transitions
                   WHERE entity = TG_ARGV[0] AND from_status = v_from AND to_status = NEW.status::text) THEN
        RAISE EXCEPTION 'Illegal % status transition: % -> %',
            TG_ARGV[0], COALESCE(NULLIF(v_from, ''), '(new)'), NEW.status
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END $$;

-- Reference-code sequences (human-friendly codes; NOT used for authorisation —
-- the API addresses records by UUID and checks ownership).
CREATE SEQUENCE lost_reference_seq;
CREATE SEQUENCE found_reference_seq;
CREATE SEQUENCE recovery_reference_seq;

-- -----------------------------------------------------------------------------
-- 9. Lost documents (reported by owners)
-- -----------------------------------------------------------------------------
CREATE TABLE lost_documents (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_code          varchar(20) NOT NULL UNIQUE
                            DEFAULT 'RGS-L-' || to_char(now() AT TIME ZONE 'Africa/Kigali', 'YYYY') || '-'
                                    || lpad(nextval('rangisha.lost_reference_seq')::text, 7, '0'),
    owner_user_id           uuid     NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    document_type_id        smallint NOT NULL REFERENCES document_types (id),

    doc_number_hmac         bytea,
    doc_number_enc          bytea,
    doc_number_last4        varchar(4),
    holder_name_enc         bytea,
    holder_name_tokens      bytea[],
    holder_dob_hmac         bytea,
    holder_dob_enc          bytea,

    lost_from               date NOT NULL,
    lost_to                 date NOT NULL,
    district_id             smallint REFERENCES districts (id),
    sector_id               integer,
    location_note           varchar(300),
    police_certificate_ref  varchar(60),

    status                  lost_document_status NOT NULL DEFAULT 'OPEN',
    expires_at              timestamptz NOT NULL DEFAULT now() + interval '6 months',
    renewal_count           smallint NOT NULL DEFAULT 0 CHECK (renewal_count BETWEEN 0 AND 4),
    closed_at               timestamptz,
    data_purged_at          timestamptz,
    enc_key_version         smallint NOT NULL DEFAULT 1 CHECK (enc_key_version > 0),
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),

    UNIQUE (id, document_type_id),        -- composite FK target (same-type matching)
    UNIQUE (id, owner_user_id),           -- composite FK target (request uses own report)
    FOREIGN KEY (district_id, sector_id) REFERENCES sectors (district_id, id),

    CONSTRAINT lost_reference_format CHECK (reference_code ~ '^RGS-L-[0-9]{4}-[0-9]{7,}$'),
    CONSTRAINT lost_sector_needs_district CHECK (sector_id IS NULL OR district_id IS NOT NULL),
    CONSTRAINT lost_number_pair CHECK ((doc_number_hmac IS NULL) = (doc_number_enc IS NULL)),
    CONSTRAINT lost_dob_pair    CHECK ((holder_dob_hmac IS NULL) = (holder_dob_enc IS NULL)),
    CONSTRAINT lost_name_pair   CHECK ((holder_name_enc IS NULL) = (holder_name_tokens IS NULL)),
    CONSTRAINT lost_hmac_len CHECK (octet_length(doc_number_hmac) = 32 AND octet_length(holder_dob_hmac) = 32),
    CONSTRAINT lost_last4_format CHECK (doc_number_last4 ~ '^[0-9A-Z]{1,4}$'),
    CONSTRAINT lost_dates CHECK (lost_from <= lost_to AND lost_to - lost_from <= 366),
    CONSTRAINT lost_live_has_name CHECK (data_purged_at IS NOT NULL OR holder_name_enc IS NOT NULL),
    -- closed_at is set exactly when the report leaves the active states
    -- (renewing an EXPIRED report back to OPEN clears it again).
    CONSTRAINT lost_closed_at CHECK (
        (closed_at IS NOT NULL) = (status IN ('RECOVERED', 'CLOSED', 'EXPIRED'))),
    CONSTRAINT lost_purge_only_when_finished CHECK (
        data_purged_at IS NULL OR status IN ('RECOVERED', 'CLOSED', 'EXPIRED')),
    CONSTRAINT lost_purged_is_empty CHECK (
        data_purged_at IS NULL
        OR (doc_number_hmac IS NULL AND doc_number_enc IS NULL AND doc_number_last4 IS NULL
            AND holder_name_enc IS NULL AND holder_name_tokens IS NULL
            AND holder_dob_hmac IS NULL AND holder_dob_enc IS NULL
            AND location_note IS NULL AND police_certificate_ref IS NULL))
);

CREATE INDEX lost_owner_idx ON lost_documents (owner_user_id, created_at DESC);
-- One active report per owner per document.
CREATE UNIQUE INDEX lost_one_active_per_document ON lost_documents (owner_user_id, document_type_id, doc_number_hmac)
    WHERE status IN ('OPEN', 'POSSIBLE_MATCH', 'RECOVERY_REQUESTED') AND doc_number_hmac IS NOT NULL;
-- Matching engine lookups (only active reports are candidates).
CREATE INDEX lost_match_number_idx ON lost_documents (document_type_id, doc_number_hmac)
    WHERE status IN ('OPEN', 'POSSIBLE_MATCH') AND doc_number_hmac IS NOT NULL;
CREATE INDEX lost_match_name_idx ON lost_documents USING gin (holder_name_tokens)
    WHERE status IN ('OPEN', 'POSSIBLE_MATCH');
CREATE INDEX lost_match_dob_idx ON lost_documents (document_type_id, holder_dob_hmac)
    WHERE status IN ('OPEN', 'POSSIBLE_MATCH') AND holder_dob_hmac IS NOT NULL;
-- Retention jobs.
CREATE INDEX lost_expiry_idx ON lost_documents (expires_at) WHERE status IN ('OPEN', 'POSSIBLE_MATCH');
CREATE INDEX lost_purge_idx  ON lost_documents (closed_at)  WHERE data_purged_at IS NULL AND closed_at IS NOT NULL;
CREATE INDEX lost_district_idx ON lost_documents (district_id);

-- -----------------------------------------------------------------------------
-- 10. Found documents (submitted by finders or logged by collection-point agents)
-- -----------------------------------------------------------------------------
CREATE TABLE found_documents (
    id                           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_code               varchar(20) NOT NULL UNIQUE
                                 DEFAULT 'RGS-F-' || to_char(now() AT TIME ZONE 'Africa/Kigali', 'YYYY') || '-'
                                         || lpad(nextval('rangisha.found_reference_seq')::text, 7, '0'),
    finder_user_id               uuid     NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    document_type_id             smallint NOT NULL REFERENCES document_types (id),

    doc_number_hmac              bytea,
    doc_number_enc               bytea,
    doc_number_last4             varchar(4),
    holder_name_enc              bytea,
    holder_name_tokens           bytea[],
    holder_dob_hmac              bytea,
    holder_dob_enc               bytea,

    found_on                     date     NOT NULL,
    district_id                  smallint NOT NULL REFERENCES districts (id),
    sector_id                    integer,
    location_note                varchar(300),

    custody                      custody_status NOT NULL DEFAULT 'WITH_FINDER',
    collection_point_id          uuid REFERENCES collection_points (id),  -- where it is / will be dropped
    received_at_point_at         timestamptz,
    received_by_admin_id         uuid REFERENCES admins (user_id),

    status                       found_document_status NOT NULL DEFAULT 'SUBMITTED',
    reviewed_by_admin_id         uuid REFERENCES admins (user_id),
    reviewed_at                  timestamptz,
    rejection_reason             varchar(500),
    available_until              timestamptz,       -- set to +90 days when it becomes AVAILABLE

    transferred_to_authority_id  smallint REFERENCES issuing_authorities (id),
    transferred_at               timestamptz,
    transferred_by_admin_id      uuid REFERENCES admins (user_id),
    returned_at                  timestamptz,

    data_purged_at               timestamptz,
    enc_key_version              smallint NOT NULL DEFAULT 1 CHECK (enc_key_version > 0),
    created_at                   timestamptz NOT NULL DEFAULT now(),
    updated_at                   timestamptz NOT NULL DEFAULT now(),

    UNIQUE (id, document_type_id),
    FOREIGN KEY (district_id, sector_id) REFERENCES sectors (district_id, id),

    CONSTRAINT found_reference_format CHECK (reference_code ~ '^RGS-F-[0-9]{4}-[0-9]{7,}$'),
    CONSTRAINT found_number_pair CHECK ((doc_number_hmac IS NULL) = (doc_number_enc IS NULL)),
    CONSTRAINT found_dob_pair    CHECK ((holder_dob_hmac IS NULL) = (holder_dob_enc IS NULL)),
    CONSTRAINT found_name_pair   CHECK ((holder_name_enc IS NULL) = (holder_name_tokens IS NULL)),
    CONSTRAINT found_hmac_len CHECK (octet_length(doc_number_hmac) = 32 AND octet_length(holder_dob_hmac) = 32),
    CONSTRAINT found_last4_format CHECK (doc_number_last4 ~ '^[0-9A-Z]{1,4}$'),
    CONSTRAINT found_identifiable CHECK (
        data_purged_at IS NOT NULL OR doc_number_hmac IS NOT NULL OR holder_name_enc IS NOT NULL),
    CONSTRAINT found_at_point_details CHECK (
        custody <> 'AT_COLLECTION_POINT'
        OR (collection_point_id IS NOT NULL AND received_at_point_at IS NOT NULL
            AND received_by_admin_id IS NOT NULL)),
    CONSTRAINT found_reviewed CHECK (
        status IN ('SUBMITTED', 'UNDER_REVIEW')
        OR (reviewed_by_admin_id IS NOT NULL AND reviewed_at IS NOT NULL)
        OR (status = 'REJECTED' AND reviewed_by_admin_id IS NULL AND reviewed_at IS NULL)),  -- auto-rejected by scanner
    CONSTRAINT found_rejected_reason CHECK ((status = 'REJECTED') = (rejection_reason IS NOT NULL)),
    CONSTRAINT found_available_until CHECK (
        status NOT IN ('AVAILABLE', 'MATCHED') OR available_until IS NOT NULL),
    CONSTRAINT found_transferred CHECK (
        (status = 'TRANSFERRED_TO_AUTHORITY')
        = (custody = 'TRANSFERRED_TO_AUTHORITY' AND transferred_to_authority_id IS NOT NULL
           AND transferred_at IS NOT NULL AND transferred_by_admin_id IS NOT NULL)),
    CONSTRAINT found_returned CHECK (
        (status = 'RETURNED') = (custody = 'RETURNED_TO_OWNER' AND returned_at IS NOT NULL)),
    CONSTRAINT found_purge_only_when_finished CHECK (
        data_purged_at IS NULL OR status IN ('RETURNED', 'REJECTED', 'TRANSFERRED_TO_AUTHORITY')),
    CONSTRAINT found_purged_is_empty CHECK (
        data_purged_at IS NULL
        OR (doc_number_hmac IS NULL AND doc_number_enc IS NULL AND doc_number_last4 IS NULL
            AND holder_name_enc IS NULL AND holder_name_tokens IS NULL
            AND holder_dob_hmac IS NULL AND holder_dob_enc IS NULL AND location_note IS NULL))
);

CREATE INDEX found_finder_idx ON found_documents (finder_user_id, created_at DESC);
CREATE INDEX found_review_queue_idx ON found_documents (created_at) WHERE status IN ('SUBMITTED', 'UNDER_REVIEW');
CREATE INDEX found_match_number_idx ON found_documents (document_type_id, doc_number_hmac)
    WHERE status IN ('AVAILABLE', 'MATCHED') AND doc_number_hmac IS NOT NULL;
CREATE INDEX found_match_name_idx ON found_documents USING gin (holder_name_tokens)
    WHERE status IN ('AVAILABLE', 'MATCHED');
CREATE INDEX found_match_dob_idx ON found_documents (document_type_id, holder_dob_hmac)
    WHERE status IN ('AVAILABLE', 'MATCHED') AND holder_dob_hmac IS NOT NULL;
CREATE INDEX found_point_inventory_idx ON found_documents (collection_point_id, status)
    WHERE collection_point_id IS NOT NULL;
CREATE INDEX found_unclaimed_idx ON found_documents (available_until) WHERE status IN ('AVAILABLE', 'MATCHED');
CREATE INDEX found_purge_idx ON found_documents (updated_at)
    WHERE data_purged_at IS NULL AND status IN ('RETURNED', 'REJECTED', 'TRANSFERRED_TO_AUTHORITY');
CREATE INDEX found_district_idx ON found_documents (district_id);
CREATE INDEX found_reviewer_idx ON found_documents (reviewed_by_admin_id) WHERE reviewed_by_admin_id IS NOT NULL;

-- Document-type rules shared by lost and found documents.
CREATE FUNCTION enforce_document_type_rules() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
DECLARE
    v_type document_types%ROWTYPE;
BEGIN
    SELECT * INTO v_type FROM document_types WHERE id = NEW.document_type_id;
    IF TG_OP = 'INSERT' AND NOT v_type.is_active THEN
        RAISE EXCEPTION 'Document type % is not active', v_type.code USING ERRCODE = 'check_violation';
    END IF;
    IF NOT v_type.stores_full_number AND (NEW.doc_number_hmac IS NOT NULL OR NEW.doc_number_enc IS NOT NULL) THEN
        RAISE EXCEPTION 'Full numbers must not be stored for %; keep only the last 4 characters', v_type.code
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END $$;

CREATE FUNCTION found_documents_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
DECLARE
    v_agent_point uuid;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.reviewed_by_admin_id IS DISTINCT FROM OLD.reviewed_by_admin_id THEN
        PERFORM assert_admin_permission(NEW.reviewed_by_admin_id, 'found:review', 'reviewed_by_admin_id');
        IF NEW.reviewed_by_admin_id = NEW.finder_user_id THEN
            RAISE EXCEPTION 'Staff may not review a document they submitted' USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    IF NEW.received_by_admin_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.received_by_admin_id IS DISTINCT FROM OLD.received_by_admin_id
            OR NEW.collection_point_id IS DISTINCT FROM OLD.collection_point_id) THEN
        PERFORM assert_admin_permission(NEW.received_by_admin_id, 'custody:receive', 'received_by_admin_id');
        SELECT collection_point_id INTO v_agent_point FROM admins WHERE user_id = NEW.received_by_admin_id;
        IF v_agent_point IS DISTINCT FROM NEW.collection_point_id THEN
            RAISE EXCEPTION 'Agent can only receive documents at their own collection point'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    IF TG_OP = 'INSERT' OR NEW.transferred_by_admin_id IS DISTINCT FROM OLD.transferred_by_admin_id THEN
        PERFORM assert_admin_permission(NEW.transferred_by_admin_id, 'custody:transfer', 'transferred_by_admin_id');
    END IF;
    RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- 11. Document matches (output of the matching engine)
-- -----------------------------------------------------------------------------
CREATE TABLE document_matches (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lost_document_id      uuid     NOT NULL,
    found_document_id     uuid     NOT NULL,
    document_type_id      smallint NOT NULL,
    method                match_method NOT NULL,
    score                 numeric(4, 3) NOT NULL CHECK (score BETWEEN 0 AND 1),
    status                match_status NOT NULL DEFAULT 'PENDING_REVIEW',
    reviewed_by_admin_id  uuid REFERENCES admins (user_id),
    reviewed_at           timestamptz,
    owner_notified_at     timestamptz,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),

    -- Both sides must be the same document type (declarative, via composite FKs).
    FOREIGN KEY (lost_document_id, document_type_id)  REFERENCES lost_documents (id, document_type_id),
    FOREIGN KEY (found_document_id, document_type_id) REFERENCES found_documents (id, document_type_id),
    UNIQUE (lost_document_id, found_document_id),
    UNIQUE (id, lost_document_id, found_document_id),   -- composite FK target

    CONSTRAINT match_reviewed CHECK (
        (reviewed_by_admin_id IS NULL) = (reviewed_at IS NULL)),
    CONSTRAINT match_manual_reviewed CHECK (
        status = 'PENDING_REVIEW' OR method = 'EXACT_NUMBER' OR reviewed_by_admin_id IS NOT NULL),
    CONSTRAINT match_notify_only_confirmed CHECK (owner_notified_at IS NULL OR status <> 'PENDING_REVIEW')
);
CREATE INDEX matches_found_idx  ON document_matches (found_document_id);
CREATE INDEX matches_review_queue_idx ON document_matches (created_at) WHERE status = 'PENDING_REVIEW';

CREATE FUNCTION document_matches_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.reviewed_by_admin_id IS DISTINCT FROM OLD.reviewed_by_admin_id THEN
        PERFORM assert_admin_permission(NEW.reviewed_by_admin_id, 'match:review', 'reviewed_by_admin_id');
    END IF;
    RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- 12. Recovery requests (an owner's claim + verification + handover)
-- -----------------------------------------------------------------------------
CREATE TABLE recovery_requests (
    id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_code                varchar(20) NOT NULL UNIQUE
                                  DEFAULT 'RGS-R-' || to_char(now() AT TIME ZONE 'Africa/Kigali', 'YYYY') || '-'
                                          || lpad(nextval('rangisha.recovery_reference_seq')::text, 7, '0'),
    found_document_id             uuid NOT NULL REFERENCES found_documents (id) ON DELETE RESTRICT,
    requester_user_id             uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    lost_document_id              uuid,
    match_id                      uuid,

    -- Challenge answers: stored ONLY as HMACs and compared with the found document.
    submitted_doc_number_hmac     bytea,
    submitted_dob_hmac            bytea,
    submitted_name_tokens         bytea[],
    number_check_passed           boolean,       -- NULL = not comparable
    dob_check_passed              boolean,
    name_check_passed             boolean,
    police_certificate_ref        varchar(60),

    status                        recovery_request_status NOT NULL DEFAULT 'SUBMITTED',
    info_request_note             varchar(500),
    decided_by_admin_id           uuid REFERENCES admins (user_id),
    second_approver_admin_id      uuid REFERENCES admins (user_id),
    decided_at                    timestamptz,
    decision_reason               varchar(500),

    -- Handover at a collection point.
    handover_collection_point_id  uuid REFERENCES collection_points (id),
    pickup_code_hash              text,          -- argon2id of the 6-8 digit SMS code
    pickup_code_expires_at        timestamptz,
    pickup_failed_attempts        smallint NOT NULL DEFAULT 0 CHECK (pickup_failed_attempts BETWEEN 0 AND 5),
    handed_over_at                timestamptz,
    handed_over_by_admin_id       uuid REFERENCES admins (user_id),
    identity_check                identity_check_method,

    closed_at                     timestamptz,
    data_purged_at                timestamptz,
    created_at                    timestamptz NOT NULL DEFAULT now(),
    updated_at                    timestamptz NOT NULL DEFAULT now(),

    -- The linked lost report must belong to the requester.
    FOREIGN KEY (lost_document_id, requester_user_id) REFERENCES lost_documents (id, owner_user_id),
    -- The linked match must be for this exact lost/found pair.
    FOREIGN KEY (match_id, lost_document_id, found_document_id)
        REFERENCES document_matches (id, lost_document_id, found_document_id),

    CONSTRAINT rr_reference_format CHECK (reference_code ~ '^RGS-R-[0-9]{4}-[0-9]{7,}$'),
    CONSTRAINT rr_match_needs_lost CHECK (match_id IS NULL OR lost_document_id IS NOT NULL),
    CONSTRAINT rr_hmac_len CHECK (octet_length(submitted_doc_number_hmac) = 32
                                  AND octet_length(submitted_dob_hmac) = 32),
    CONSTRAINT rr_has_evidence CHECK (
        data_purged_at IS NOT NULL
        OR submitted_doc_number_hmac IS NOT NULL OR submitted_dob_hmac IS NOT NULL
        OR submitted_name_tokens IS NOT NULL),
    CONSTRAINT rr_info_note CHECK (status <> 'INFO_REQUESTED' OR info_request_note IS NOT NULL),
    CONSTRAINT rr_decision CHECK (
        status NOT IN ('APPROVED', 'COMPLETED', 'REJECTED')
        OR (decided_by_admin_id IS NOT NULL AND decided_at IS NOT NULL AND decision_reason IS NOT NULL)),
    CONSTRAINT rr_two_different_approvers CHECK (
        second_approver_admin_id IS NULL
        OR (decided_by_admin_id IS NOT NULL AND second_approver_admin_id <> decided_by_admin_id)),
    CONSTRAINT rr_approved_has_pickup CHECK (
        status <> 'APPROVED'
        OR (handover_collection_point_id IS NOT NULL AND pickup_code_hash IS NOT NULL
            AND pickup_code_expires_at IS NOT NULL)),
    CONSTRAINT rr_completed_handover CHECK (
        (status = 'COMPLETED')
        = (handed_over_at IS NOT NULL AND handed_over_by_admin_id IS NOT NULL AND identity_check IS NOT NULL)),
    CONSTRAINT rr_code_cleared_when_done CHECK (
        status IN ('APPROVED') OR pickup_code_hash IS NULL),
    CONSTRAINT rr_closed_at CHECK (
        (closed_at IS NOT NULL) = (status IN ('COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'))),
    CONSTRAINT rr_purge_only_when_closed CHECK (data_purged_at IS NULL OR closed_at IS NOT NULL),
    CONSTRAINT rr_purged_is_empty CHECK (
        data_purged_at IS NULL
        OR (submitted_doc_number_hmac IS NULL AND submitted_dob_hmac IS NULL
            AND submitted_name_tokens IS NULL AND police_certificate_ref IS NULL))
);

CREATE INDEX rr_found_idx     ON recovery_requests (found_document_id);
CREATE INDEX rr_requester_idx ON recovery_requests (requester_user_id, created_at DESC);
CREATE INDEX rr_lost_idx      ON recovery_requests (lost_document_id) WHERE lost_document_id IS NOT NULL;
CREATE INDEX rr_review_queue_idx ON recovery_requests (created_at) WHERE status IN ('SUBMITTED', 'UNDER_REVIEW');
CREATE INDEX rr_pickup_idx    ON recovery_requests (handover_collection_point_id, pickup_code_expires_at)
    WHERE status = 'APPROVED';
CREATE INDEX rr_purge_idx     ON recovery_requests (closed_at) WHERE data_purged_at IS NULL AND closed_at IS NOT NULL;
-- At most one approved/completed request per found document.
CREATE UNIQUE INDEX rr_one_winner_per_document ON recovery_requests (found_document_id)
    WHERE status IN ('APPROVED', 'COMPLETED');
-- At most one open request per requester per found document.
CREATE UNIQUE INDEX rr_one_open_per_requester ON recovery_requests (found_document_id, requester_user_id)
    WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'APPROVED');

CREATE FUNCTION recovery_requests_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
DECLARE
    v_found     found_documents%ROWTYPE;
    v_type      document_types%ROWTYPE;
    v_lost_type smallint;
    v_agent_pt  uuid;
BEGIN
    SELECT * INTO v_found FROM found_documents WHERE id = NEW.found_document_id;
    SELECT * INTO v_type  FROM document_types  WHERE id = v_found.document_type_id;

    IF NEW.requester_user_id = v_found.finder_user_id THEN
        RAISE EXCEPTION 'The finder cannot request recovery of a document they found'
            USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.lost_document_id IS NOT NULL THEN
        SELECT document_type_id INTO v_lost_type FROM lost_documents WHERE id = NEW.lost_document_id;
        IF v_lost_type <> v_found.document_type_id THEN
            RAISE EXCEPTION 'Lost and found documents are of different types' USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    IF TG_OP = 'INSERT' OR NEW.decided_by_admin_id IS DISTINCT FROM OLD.decided_by_admin_id THEN
        PERFORM assert_admin_permission(NEW.decided_by_admin_id, 'recovery:decide', 'decided_by_admin_id');
        -- Four-eyes: the verifier who published the found document cannot also decide the claim.
        IF NEW.decided_by_admin_id IS NOT NULL
           AND NEW.decided_by_admin_id IN (v_found.reviewed_by_admin_id, NEW.requester_user_id) THEN
            RAISE EXCEPTION 'The deciding verifier must differ from the publishing verifier and the requester'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    IF TG_OP = 'INSERT' OR NEW.second_approver_admin_id IS DISTINCT FROM OLD.second_approver_admin_id THEN
        PERFORM assert_admin_permission(NEW.second_approver_admin_id, 'recovery:decide', 'second_approver_admin_id');
        IF NEW.second_approver_admin_id IN (v_found.reviewed_by_admin_id, NEW.requester_user_id) THEN
            RAISE EXCEPTION 'The second approver must differ from the publishing verifier and the requester'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    IF NEW.status = 'APPROVED' AND v_type.requires_four_eyes AND NEW.second_approver_admin_id IS NULL THEN
        RAISE EXCEPTION '% recovery requires a second approver', v_type.code USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.handed_over_by_admin_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.handed_over_by_admin_id IS DISTINCT FROM OLD.handed_over_by_admin_id) THEN
        PERFORM assert_admin_permission(NEW.handed_over_by_admin_id, 'handover:complete', 'handed_over_by_admin_id');
        SELECT collection_point_id INTO v_agent_pt FROM admins WHERE user_id = NEW.handed_over_by_admin_id;
        IF v_agent_pt IS DISTINCT FROM NEW.handover_collection_point_id THEN
            RAISE EXCEPTION 'Handover must be completed by an agent of the handover collection point'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- 13. Document images — METADATA ONLY. Bytes live in private object storage.
-- -----------------------------------------------------------------------------
CREATE TABLE document_images (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    found_document_id     uuid REFERENCES found_documents (id) ON DELETE RESTRICT,
    recovery_request_id   uuid REFERENCES recovery_requests (id) ON DELETE RESTRICT,
    purpose               image_purpose NOT NULL,
    uploaded_by_user_id   uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,

    storage_area          storage_area NOT NULL DEFAULT 'QUARANTINE',
    storage_key           varchar(200) UNIQUE,    -- server-generated, e.g. 'f/3c/<uuid>.webp'
    thumbnail_key         varchar(200) UNIQUE,
    mime_type             varchar(20) NOT NULL
                          CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
    byte_size             integer NOT NULL CHECK (byte_size BETWEEN 1 AND 8388608),   -- max 8 MiB
    width_px              integer CHECK (width_px  BETWEEN 1 AND 10000),
    height_px             integer CHECK (height_px BETWEEN 1 AND 10000),
    sha256                bytea   NOT NULL CHECK (octet_length(sha256) = 32),
    scan_status           image_scan_status NOT NULL DEFAULT 'PENDING',
    scanned_at            timestamptz,
    exif_stripped         boolean NOT NULL DEFAULT false,
    created_at            timestamptz NOT NULL DEFAULT now(),
    purged_at             timestamptz,

    CONSTRAINT img_exactly_one_parent CHECK (num_nonnulls(found_document_id, recovery_request_id) = 1),
    CONSTRAINT img_purpose_matches_parent CHECK (
        (purpose = 'RECOVERY_EVIDENCE') = (recovery_request_id IS NOT NULL)),
    CONSTRAINT img_key_format CHECK (
        storage_key ~ '^[a-z]/[0-9a-f]{2}/[0-9a-f-]{36}\.(jpg|png|webp|heic)$'
        AND thumbnail_key ~ '^[a-z]/[0-9a-f]{2}/[0-9a-f-]{36}_t\.webp$'),
    -- Nothing reaches the private bucket unless scanned clean and EXIF-stripped.
    CONSTRAINT img_private_is_clean CHECK (
        storage_area <> 'PRIVATE' OR (scan_status = 'CLEAN' AND exif_stripped AND scanned_at IS NOT NULL)),
    CONSTRAINT img_live_has_key CHECK (purged_at IS NOT NULL OR storage_key IS NOT NULL),
    CONSTRAINT img_purged_has_no_key CHECK (purged_at IS NULL OR (storage_key IS NULL AND thumbnail_key IS NULL))
);
CREATE INDEX img_found_idx    ON document_images (found_document_id)   WHERE found_document_id IS NOT NULL;
CREATE INDEX img_recovery_idx ON document_images (recovery_request_id) WHERE recovery_request_id IS NOT NULL;
CREATE INDEX img_scan_queue_idx ON document_images (created_at) WHERE scan_status = 'PENDING';
CREATE INDEX img_sha256_idx   ON document_images (sha256);       -- duplicate / spam detection
CREATE INDEX img_uploader_idx ON document_images (uploaded_by_user_id);

-- -----------------------------------------------------------------------------
-- 14. Audit log — append-only, hash-chained, gapless ids
-- -----------------------------------------------------------------------------
CREATE TABLE audit_logs (
    id              bigint PRIMARY KEY,          -- assigned by trigger: gapless chain position
    occurred_at     timestamptz NOT NULL,
    actor_type      actor_type  NOT NULL,
    actor_user_id   uuid REFERENCES users (id) ON DELETE RESTRICT,
    action          varchar(80) NOT NULL CHECK (action ~ '^[a-z_]+(\.[a-z_]+)+$'),  -- e.g. 'image.view_original'
    entity_type     varchar(40),
    entity_id       uuid,
    request_id      uuid,
    ip_address      inet,
    user_agent      varchar(300),
    details         jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'
                                                       AND octet_length(details::text) <= 4000),
    prev_hash       bytea CHECK (octet_length(prev_hash) = 32),
    row_hash        bytea NOT NULL CHECK (octet_length(row_hash) = 32),

    CONSTRAINT audit_actor_consistent CHECK (
        (actor_type IN ('SYSTEM', 'ANONYMOUS')) = (actor_user_id IS NULL)),
    CONSTRAINT audit_entity_pair CHECK ((entity_type IS NULL) = (entity_id IS NULL))
);
CREATE INDEX audit_entity_idx   ON audit_logs (entity_type, entity_id, id);
CREATE INDEX audit_actor_idx    ON audit_logs (actor_user_id, id) WHERE actor_user_id IS NOT NULL;
CREATE INDEX audit_action_idx   ON audit_logs (action, id);
CREATE INDEX audit_time_brin    ON audit_logs USING brin (occurred_at);

-- Canonical digest of a row: jsonb text output is deterministic (sorted keys).
CREATE FUNCTION audit_row_digest(r audit_logs) RETURNS bytea
LANGUAGE sql IMMUTABLE SET search_path = rangisha, pg_catalog AS $$
    SELECT sha256(convert_to(jsonb_build_object(
        'id', r.id,
        'at', to_char(r.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'actor_type', r.actor_type, 'actor', r.actor_user_id,
        'action', r.action, 'entity_type', r.entity_type, 'entity_id', r.entity_id,
        'request_id', r.request_id, 'ip', host(r.ip_address), 'ua', r.user_agent,
        'details', r.details, 'prev', encode(r.prev_hash, 'hex'))::text, 'UTF8'));
$$;

CREATE FUNCTION audit_logs_chain() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = rangisha, pg_catalog AS $$
DECLARE
    v_prev_id   bigint;
    v_prev_hash bytea;
BEGIN
    -- Serialise appends so the chain is linear. Write audit rows at the END of
    -- a transaction to keep this lock short. Requires READ COMMITTED.
    PERFORM pg_advisory_xact_lock(hashtextextended('rangisha.audit_logs.chain', 0));
    SELECT id, row_hash INTO v_prev_id, v_prev_hash FROM audit_logs ORDER BY id DESC LIMIT 1;
    NEW.id          := COALESCE(v_prev_id, 0) + 1;
    NEW.occurred_at := clock_timestamp();
    NEW.prev_hash   := v_prev_hash;
    NEW.row_hash    := audit_row_digest(NEW);
    RETURN NEW;
END $$;

CREATE FUNCTION audit_logs_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    -- Only rows past the 5-year retention period may be deleted (oldest first,
    -- by the rangisha_retention role, which alone holds DELETE).
    IF TG_OP = 'DELETE' THEN
        IF OLD.occurred_at < now() - interval '5 years' THEN
            RETURN OLD;
        END IF;
    END IF;
    RAISE EXCEPTION 'audit_logs is append-only: % is not allowed', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END $$;

-- Returns the id of the first broken link, or NULL when the chain is intact.
CREATE FUNCTION verify_audit_chain() RETURNS bigint
LANGUAGE plpgsql STABLE SET search_path = rangisha, pg_catalog AS $$
DECLARE
    r           audit_logs%ROWTYPE;
    v_prev      audit_logs%ROWTYPE;
    v_first     boolean := true;
BEGIN
    FOR r IN SELECT * FROM audit_logs ORDER BY id LOOP
        IF audit_row_digest(r) <> r.row_hash
           OR (NOT v_first AND (r.id <> v_prev.id + 1 OR r.prev_hash IS DISTINCT FROM v_prev.row_hash)) THEN
            RETURN r.id;
        END IF;
        v_prev := r;
        v_first := false;
    END LOOP;
    RETURN NULL;
END $$;

-- -----------------------------------------------------------------------------
-- 15. Retention policies (configurable by SUPER_ADMIN within legal bounds)
-- -----------------------------------------------------------------------------
CREATE TABLE retention_policies (
    data_category   varchar(60) PRIMARY KEY CHECK (data_category ~ '^[a-z_]+$'),
    retain_days     integer NOT NULL,
    min_days        integer NOT NULL,
    max_days        integer NOT NULL,
    description     text    NOT NULL,
    updated_by_admin_id uuid REFERENCES admins (user_id),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CHECK (min_days >= 0 AND min_days <= max_days AND retain_days BETWEEN min_days AND max_days)
);

-- -----------------------------------------------------------------------------
-- 16. Trigger wiring
-- -----------------------------------------------------------------------------
CREATE TRIGGER collection_points_updated BEFORE UPDATE ON collection_points FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_updated             BEFORE UPDATE ON users             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER admins_updated            BEFORE UPDATE ON admins            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER lost_updated              BEFORE UPDATE ON lost_documents    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER found_updated             BEFORE UPDATE ON found_documents   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER matches_updated           BEFORE UPDATE ON document_matches  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER rr_updated                BEFORE UPDATE ON recovery_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER retention_updated         BEFORE UPDATE ON retention_policies FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER admins_guard BEFORE INSERT OR UPDATE ON admins FOR EACH ROW EXECUTE FUNCTION admins_guard();

CREATE TRIGGER lost_status  BEFORE INSERT OR UPDATE OF status ON lost_documents
    FOR EACH ROW EXECUTE FUNCTION enforce_status_transition('lost_document');
CREATE TRIGGER lost_type_rules BEFORE INSERT OR UPDATE ON lost_documents
    FOR EACH ROW EXECUTE FUNCTION enforce_document_type_rules();

CREATE TRIGGER found_status BEFORE INSERT OR UPDATE OF status ON found_documents
    FOR EACH ROW EXECUTE FUNCTION enforce_status_transition('found_document');
CREATE TRIGGER found_type_rules BEFORE INSERT OR UPDATE ON found_documents
    FOR EACH ROW EXECUTE FUNCTION enforce_document_type_rules();
CREATE TRIGGER found_guard BEFORE INSERT OR UPDATE ON found_documents
    FOR EACH ROW EXECUTE FUNCTION found_documents_guard();

CREATE TRIGGER match_status BEFORE INSERT OR UPDATE OF status ON document_matches
    FOR EACH ROW EXECUTE FUNCTION enforce_status_transition('document_match');
CREATE TRIGGER match_guard BEFORE INSERT OR UPDATE ON document_matches
    FOR EACH ROW EXECUTE FUNCTION document_matches_guard();

CREATE TRIGGER rr_status BEFORE INSERT OR UPDATE OF status ON recovery_requests
    FOR EACH ROW EXECUTE FUNCTION enforce_status_transition('recovery_request');
CREATE TRIGGER rr_guard BEFORE INSERT OR UPDATE ON recovery_requests
    FOR EACH ROW EXECUTE FUNCTION recovery_requests_guard();

CREATE TRIGGER audit_chain BEFORE INSERT ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION audit_logs_chain();
CREATE TRIGGER audit_no_update_delete BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_immutable();

COMMIT;
