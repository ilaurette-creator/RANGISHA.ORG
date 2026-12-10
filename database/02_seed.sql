-- =============================================================================
-- Rangisha — reference & RBAC seed data
-- File 2 of 3. Idempotent where practical; run after 01_schema.sql.
-- =============================================================================

BEGIN;
SET LOCAL search_path = rangisha, pg_catalog;

-- -----------------------------------------------------------------------------
-- Geography: 5 provinces, 30 districts. The 416 sectors are loaded separately
-- from the official NISR administrative list (sectors table).
-- -----------------------------------------------------------------------------
INSERT INTO provinces (id, code, name_en, name_rw) VALUES
    (1, 'KGL', 'Kigali City',       'Umujyi wa Kigali'),
    (2, 'STH', 'Southern Province', 'Intara y''Amajyepfo'),
    (3, 'WST', 'Western Province',  'Intara y''Iburengerazuba'),
    (4, 'NTH', 'Northern Province', 'Intara y''Amajyaruguru'),
    (5, 'EST', 'Eastern Province',  'Intara y''Iburasirazuba');

INSERT INTO districts (id, province_id, name) VALUES
    (11, 1, 'Nyarugenge'), (12, 1, 'Gasabo'),   (13, 1, 'Kicukiro'),
    (21, 2, 'Nyanza'),     (22, 2, 'Gisagara'), (23, 2, 'Nyaruguru'), (24, 2, 'Huye'),
    (25, 2, 'Nyamagabe'),  (26, 2, 'Ruhango'),  (27, 2, 'Muhanga'),   (28, 2, 'Kamonyi'),
    (31, 3, 'Karongi'),    (32, 3, 'Rutsiro'),  (33, 3, 'Rubavu'),    (34, 3, 'Nyabihu'),
    (35, 3, 'Ngororero'),  (36, 3, 'Rusizi'),   (37, 3, 'Nyamasheke'),
    (41, 4, 'Rulindo'),    (42, 4, 'Gakenke'),  (43, 4, 'Musanze'),   (44, 4, 'Burera'),
    (45, 4, 'Gicumbi'),
    (51, 5, 'Rwamagana'),  (52, 5, 'Nyagatare'),(53, 5, 'Gatsibo'),   (54, 5, 'Kayonza'),
    (55, 5, 'Kirehe'),     (56, 5, 'Ngoma'),    (57, 5, 'Bugesera');

-- -----------------------------------------------------------------------------
-- Issuing authorities and document types
-- -----------------------------------------------------------------------------
INSERT INTO issuing_authorities (code, name) VALUES
    ('NIDA',  'National Identification Agency'),
    ('DGIE',  'Directorate General of Immigration and Emigration'),
    ('RNP',   'Rwanda National Police'),
    ('RSSB',  'Rwanda Social Security Board'),
    ('CIVIL_REGISTRY', 'Civil Registration Office (Sector)'),
    ('INSTITUTION', 'Issuing school / employer / institution'),
    ('BANK',  'Issuing bank');

INSERT INTO document_types
    (code, name_en, name_rw, name_fr, issuing_authority_id, number_pattern, stores_full_number, requires_four_eyes)
SELECT v.code, v.name_en, v.name_rw, v.name_fr, ia.id, v.pattern, v.full_number, v.four_eyes
FROM (VALUES
    ('NATIONAL_ID',      'National ID',           'Indangamuntu',            'Carte d''identité nationale', 'NIDA',  '^[0-9]{16}$',      true,  false),
    ('PASSPORT',         'Passport',              'Pasiporo',                'Passeport',                   'DGIE',  '^[A-Z0-9]{6,9}$',  true,  true),
    ('DRIVING_LICENCE',  'Driving licence',       'Uruhushya rwo gutwara',   'Permis de conduire',          'RNP',   NULL,               true,  false),
    ('HEALTH_INSURANCE', 'Health insurance card', 'Ikarita y''ubwishingizi', 'Carte d''assurance maladie',  'RSSB',  NULL,               true,  false),
    ('BIRTH_CERTIFICATE','Birth certificate',     'Icyemezo cy''amavuko',    'Acte de naissance',           'CIVIL_REGISTRY', NULL,      true,  false),
    ('STUDENT_CARD',     'Student card',          'Ikarita y''umunyeshuri',  'Carte d''étudiant',           'INSTITUTION', NULL,         true,  false),
    ('WORK_ID',          'Work ID card',          'Ikarita y''akazi',        'Carte professionnelle',       'INSTITUTION', NULL,         true,  false),
    ('BANK_CARD',        'Bank card',             'Ikarita ya banki',        'Carte bancaire',              'BANK',  '^[0-9]{4}$',       false, false),
    ('OTHER',            'Other document',        'Indi nyandiko',           'Autre document',              NULL,    NULL,               true,  false)
) AS v(code, name_en, name_rw, name_fr, authority, pattern, full_number, four_eyes)
LEFT JOIN issuing_authorities ia ON ia.code = v.authority;

-- -----------------------------------------------------------------------------
-- Allowed status transitions ('' = initial status on insert)
-- -----------------------------------------------------------------------------
INSERT INTO status_transitions (entity, from_status, to_status) VALUES
    -- lost_document
    ('lost_document', '',                   'OPEN'),
    ('lost_document', 'OPEN',               'POSSIBLE_MATCH'),
    ('lost_document', 'OPEN',               'RECOVERY_REQUESTED'),
    ('lost_document', 'OPEN',               'CLOSED'),
    ('lost_document', 'OPEN',               'EXPIRED'),
    ('lost_document', 'POSSIBLE_MATCH',     'OPEN'),                -- match dismissed
    ('lost_document', 'POSSIBLE_MATCH',     'RECOVERY_REQUESTED'),
    ('lost_document', 'POSSIBLE_MATCH',     'CLOSED'),
    ('lost_document', 'RECOVERY_REQUESTED', 'RECOVERED'),
    ('lost_document', 'RECOVERY_REQUESTED', 'OPEN'),                -- request rejected / expired
    ('lost_document', 'RECOVERY_REQUESTED', 'CLOSED'),
    ('lost_document', 'EXPIRED',            'OPEN'),                -- renewed
    -- found_document
    ('found_document', '',                   'SUBMITTED'),
    ('found_document', 'SUBMITTED',          'UNDER_REVIEW'),        -- images scanned clean
    ('found_document', 'SUBMITTED',          'REJECTED'),            -- infected / invalid upload
    ('found_document', 'UNDER_REVIEW',       'AVAILABLE'),
    ('found_document', 'UNDER_REVIEW',       'REJECTED'),
    ('found_document', 'AVAILABLE',          'MATCHED'),
    ('found_document', 'AVAILABLE',          'RECOVERY_REQUESTED'),
    ('found_document', 'AVAILABLE',          'TRANSFERRED_TO_AUTHORITY'),
    ('found_document', 'MATCHED',            'AVAILABLE'),           -- all matches dismissed
    ('found_document', 'MATCHED',            'RECOVERY_REQUESTED'),
    ('found_document', 'MATCHED',            'TRANSFERRED_TO_AUTHORITY'),
    ('found_document', 'RECOVERY_REQUESTED', 'AWAITING_HANDOVER'),
    ('found_document', 'RECOVERY_REQUESTED', 'AVAILABLE'),           -- request rejected
    ('found_document', 'RECOVERY_REQUESTED', 'MATCHED'),             -- rejected, other matches remain
    ('found_document', 'AWAITING_HANDOVER',  'RETURNED'),
    ('found_document', 'AWAITING_HANDOVER',  'AVAILABLE'),           -- pickup expired / approval revoked
    -- recovery_request
    ('recovery_request', '',               'SUBMITTED'),
    ('recovery_request', 'SUBMITTED',      'UNDER_REVIEW'),
    ('recovery_request', 'SUBMITTED',      'CANCELLED'),
    ('recovery_request', 'UNDER_REVIEW',   'INFO_REQUESTED'),
    ('recovery_request', 'UNDER_REVIEW',   'APPROVED'),
    ('recovery_request', 'UNDER_REVIEW',   'REJECTED'),
    ('recovery_request', 'UNDER_REVIEW',   'CANCELLED'),
    ('recovery_request', 'INFO_REQUESTED', 'UNDER_REVIEW'),
    ('recovery_request', 'INFO_REQUESTED', 'CANCELLED'),
    ('recovery_request', 'INFO_REQUESTED', 'EXPIRED'),
    ('recovery_request', 'APPROVED',       'COMPLETED'),
    ('recovery_request', 'APPROVED',       'CANCELLED'),
    ('recovery_request', 'APPROVED',       'EXPIRED'),
    -- document_match
    ('document_match', '',               'PENDING_REVIEW'),
    ('document_match', '',               'CONFIRMED'),                -- exact number match
    ('document_match', 'PENDING_REVIEW', 'CONFIRMED'),
    ('document_match', 'PENDING_REVIEW', 'DISMISSED'),
    ('document_match', 'CONFIRMED',      'DISMISSED');

-- -----------------------------------------------------------------------------
-- Staff roles and permissions (citizens are not in RBAC: they are authorised
-- by ownership, enforced in the API and by row-level security).
-- -----------------------------------------------------------------------------
INSERT INTO roles (code, name, description, requires_collection_point) VALUES
    ('SUPER_ADMIN',      'Super administrator', 'Manages staff, roles, collection points, reference data and retention. Deliberately cannot view document images or decide recovery requests (separation of duties).', false),
    ('VERIFIER',         'Verifier',            'Reviews found documents, matches and recovery requests; may view original images and decrypted fields.', false),
    ('COLLECTION_AGENT', 'Collection point agent', 'Police station / sector office staff: receives documents, completes handovers and transfers at ONE collection point. Sees masked data only.', true),
    ('AUDITOR',          'Auditor',             'Read-only access to audit logs and anonymised statistics.', false);

INSERT INTO permissions (code, description) VALUES
    ('found:review',             'Approve or reject found-document submissions'),
    ('found:edit_fields',        'Correct the extracted fields of a found document'),
    ('image:view_original',      'View original document images (audited, watermarked, 60s URL)'),
    ('pii:view_decrypted',       'See decrypted document numbers, names and dates of birth'),
    ('match:review',             'Confirm or dismiss candidate matches'),
    ('recovery:review',          'Open recovery requests and request more information'),
    ('recovery:decide',          'Approve or reject recovery requests'),
    ('custody:receive',          'Log a document received at own collection point'),
    ('custody:transfer',         'Record transfer of an unclaimed document to its issuing authority'),
    ('handover:complete',        'Verify pickup code and hand a document to its owner'),
    ('inventory:view_point',     'List documents held at own collection point (masked)'),
    ('admin:manage',             'Invite, suspend and revoke staff; assign roles'),
    ('collection_point:manage',  'Create and edit collection points'),
    ('reference_data:manage',    'Manage document types and issuing authorities'),
    ('retention:configure',      'Change retention periods within legal bounds'),
    ('audit:read',               'Read the audit log'),
    ('report:read',              'Read anonymised statistics');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM (VALUES
    ('VERIFIER',         'found:review'),
    ('VERIFIER',         'found:edit_fields'),
    ('VERIFIER',         'image:view_original'),
    ('VERIFIER',         'pii:view_decrypted'),
    ('VERIFIER',         'match:review'),
    ('VERIFIER',         'recovery:review'),
    ('VERIFIER',         'recovery:decide'),
    ('VERIFIER',         'report:read'),
    ('COLLECTION_AGENT', 'custody:receive'),
    ('COLLECTION_AGENT', 'custody:transfer'),
    ('COLLECTION_AGENT', 'handover:complete'),
    ('COLLECTION_AGENT', 'inventory:view_point'),
    ('SUPER_ADMIN',      'admin:manage'),
    ('SUPER_ADMIN',      'collection_point:manage'),
    ('SUPER_ADMIN',      'reference_data:manage'),
    ('SUPER_ADMIN',      'retention:configure'),
    ('SUPER_ADMIN',      'audit:read'),
    ('SUPER_ADMIN',      'report:read'),
    ('AUDITOR',          'audit:read'),
    ('AUDITOR',          'report:read')
) AS m(role_code, permission_code)
JOIN roles r       ON r.code = m.role_code
JOIN permissions p ON p.code = m.permission_code;

-- -----------------------------------------------------------------------------
-- Retention policy (days). min/max are the bounds a SUPER_ADMIN may not cross.
-- -----------------------------------------------------------------------------
INSERT INTO retention_policies (data_category, retain_days, min_days, max_days, description) VALUES
    ('found_images_after_return',     30,   14,   90,   'Delete found-document images after successful return'),
    ('rejected_submission_images',     7,    1,   30,   'Delete images of rejected/spam submissions'),
    ('found_unclaimed_on_platform',   90,   60,  180,   'Days AVAILABLE before transfer to issuing authority'),
    ('found_images_after_transfer',   30,   14,   90,   'Delete images after transfer to authority'),
    ('lost_report_active',           183,   90,  365,   'Lost report lifetime before expiry (renewable)'),
    ('lost_report_after_close',       30,    7,   90,   'Purge sensitive fields after report closes/expires'),
    ('recovery_evidence_after_close', 30,   14,   90,   'Purge recovery-request evidence after closure'),
    ('inactive_account',             730,  365, 1095,   'Delete citizen accounts inactive this long (after SMS warning)'),
    ('audit_log',                   1825, 1825, 1825,   'Audit log retention (fixed, 5 years)');

COMMIT;
