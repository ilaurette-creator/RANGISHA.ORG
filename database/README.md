# Rangisha — PostgreSQL Database Design

PostgreSQL 16 · schema `rangisha` · no image bytes in the database

| File | Run as | Purpose |
|---|---|---|
| `00_roles.sql` | DBA (superuser), once per cluster | Database login roles, connect rights, timeouts |
| `01_schema.sql` | `rangisha_owner` | Types, tables, keys, constraints, indexes, integrity triggers, audit chain |
| `02_seed.sql` | `rangisha_owner` | Provinces/districts, document types, status transitions, roles & permissions, retention |
| `03_security.sql` | `rangisha_owner` | Grants, row-level security, masked agent view, anonymised reporting views |
| `04_images_and_matching.sql` | `rangisha_owner` | Scored matching (reasons, strength, human-only decisions), spelling-normalised name hashes, image duplicate detection, audit-log row-level security |
| `tests/run_tests.sh` | DBA, **throwaway DB only** | Builds a fresh DB and runs `tests/lifecycle_test.sql` |

```bash
PGHOST=localhost PGUSER=postgres ./tests/run_tests.sh
```

The test walks one National ID through the whole lifecycle (report → submission → scan →
review → match → recovery request → approval → custody → handover → purge → audit). Along
the way it attempts 26 mistakes and attacks, and the database refuses every one of them.

---

## 1. Entity-relationship diagram

```mermaid
erDiagram
    provinces ||--o{ districts : contains
    districts ||--o{ sectors : contains
    districts ||--o{ collection_points : "located in"
    issuing_authorities ||--o{ document_types : issues

    users ||--o| admins : "is staff (1:1 subtype)"
    roles ||--o{ admins : "assigned to"
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : "granted by"
    collection_points ||--o{ admins : "agent works at"

    users ||--o{ lost_documents : reports
    users ||--o{ found_documents : finds
    document_types ||--o{ lost_documents : "type of"
    document_types ||--o{ found_documents : "type of"
    collection_points |o--o{ found_documents : "holds"
    admins |o--o{ found_documents : "reviews / receives"

    lost_documents ||--o{ document_matches : "candidate"
    found_documents ||--o{ document_matches : "candidate"

    found_documents ||--o{ recovery_requests : "claimed by"
    users ||--o{ recovery_requests : requests
    lost_documents |o--o{ recovery_requests : "supports"
    document_matches |o--o{ recovery_requests : "based on"
    admins |o--o{ recovery_requests : "decides / hands over"
    collection_points |o--o{ recovery_requests : "handover at"

    found_documents |o--o{ document_images : "photos of"
    recovery_requests |o--o{ document_images : "evidence for"
    users ||--o{ document_images : uploads

    users |o--o{ audit_logs : "actor in"

    users {
        uuid id PK
        bytea phone_hmac UK "blind index for login"
        bytea phone_enc "AES-GCM"
        varchar phone_masked
        mobile_operator mobile_operator "MTN or AIRTEL"
        bytea full_name_enc
        bytea email_hmac UK
        bytea email_enc
        language_code preferred_language
        user_status status
        timestamptz privacy_consent_at
        timestamptz deleted_at
    }
    admins {
        uuid user_id PK,FK
        varchar staff_number UK
        smallint role_id FK
        uuid collection_point_id FK "agents only"
        text password_hash "argon2id"
        bytea totp_secret_enc
        admin_status status
        uuid invited_by_admin_id FK
    }
    roles {
        smallint id PK
        varchar code UK
        boolean requires_collection_point
    }
    permissions {
        smallint id PK
        varchar code UK "e.g. recovery:decide"
    }
    role_permissions {
        smallint role_id PK,FK
        smallint permission_id PK,FK
    }
    lost_documents {
        uuid id PK
        varchar reference_code UK "RGS-L-2026-0000001"
        uuid owner_user_id FK
        smallint document_type_id FK
        bytea doc_number_hmac "blind index"
        bytea doc_number_enc
        varchar doc_number_last4
        bytea holder_name_enc
        bytea_array holder_name_tokens "HMAC per name word"
        bytea holder_dob_hmac
        date lost_from
        date lost_to
        smallint district_id FK
        integer sector_id FK
        lost_document_status status
        timestamptz expires_at
        timestamptz data_purged_at
    }
    found_documents {
        uuid id PK
        varchar reference_code UK "RGS-F-2026-0000001"
        uuid finder_user_id FK
        smallint document_type_id FK
        bytea doc_number_hmac
        bytea doc_number_enc
        bytea holder_name_enc
        bytea_array holder_name_tokens
        date found_on
        smallint district_id FK
        custody_status custody
        uuid collection_point_id FK
        found_document_status status
        uuid reviewed_by_admin_id FK
        timestamptz available_until
        smallint transferred_to_authority_id FK
        timestamptz data_purged_at
    }
    document_matches {
        uuid id PK
        uuid lost_document_id FK
        uuid found_document_id FK
        smallint document_type_id FK "same type both sides"
        match_method method
        numeric score
        match_status status
        uuid reviewed_by_admin_id FK
    }
    recovery_requests {
        uuid id PK
        varchar reference_code UK "RGS-R-2026-0000001"
        uuid found_document_id FK
        uuid requester_user_id FK
        uuid lost_document_id FK
        uuid match_id FK
        bytea submitted_doc_number_hmac "challenge answer"
        bytea submitted_dob_hmac
        recovery_request_status status
        uuid decided_by_admin_id FK
        uuid second_approver_admin_id FK
        uuid handover_collection_point_id FK
        text pickup_code_hash "argon2id"
        uuid handed_over_by_admin_id FK
        identity_check_method identity_check
    }
    document_images {
        uuid id PK
        uuid found_document_id FK "exactly one parent"
        uuid recovery_request_id FK "exactly one parent"
        image_purpose purpose
        uuid uploaded_by_user_id FK
        storage_area storage_area "QUARANTINE or PRIVATE"
        varchar storage_key UK "object key, not bytes"
        varchar mime_type
        integer byte_size "max 8 MiB"
        bytea sha256
        image_scan_status scan_status
        boolean exif_stripped
        timestamptz purged_at
    }
    audit_logs {
        bigint id PK "gapless chain position"
        timestamptz occurred_at
        actor_type actor_type
        uuid actor_user_id FK
        varchar action "e.g. image.view_original"
        varchar entity_type
        uuid entity_id
        inet ip_address
        jsonb details "no PII"
        bytea prev_hash
        bytea row_hash "SHA-256 chain"
    }
    collection_points {
        uuid id PK
        varchar code UK
        collection_point_type point_type "POLICE_STATION or SECTOR_OFFICE or HQ"
        smallint district_id FK
        integer sector_id FK
    }
    document_types {
        smallint id PK
        varchar code UK
        smallint issuing_authority_id FK
        boolean stores_full_number "false for bank cards"
        boolean requires_four_eyes "true for passports"
    }
```

Supporting tables that are not in the diagram: `status_transitions` (lifecycle rules),
`retention_policies` and the `sectors` geography table.

---

## 2. Tables and normalisation

The design is in **third normal form**. Every non-key column depends only on its table's key.
Vocabularies are either lookup tables (document types, authorities, geography, roles) or
`ENUM` types (statuses).

| Table | Purpose | Key relationships |
|---|---|---|
| `users` | Every person: owners, finders and the human behind each staff account | — |
| `admins` | Staff credentials and role. A **1:1 subtype of `users`** (`user_id` is both the PK and an FK) | `users`, `roles`, `collection_points` |
| `roles`, `permissions`, `role_permissions` | Staff RBAC (many-to-many) | — |
| `lost_documents` | A report by an owner | `users` (owner), `document_types`, `districts`/`sectors` |
| `found_documents` | A submission by a finder, or a walk-in logged by an agent | `users` (finder), `collection_points`, `admins` (reviewer, receiver, transferrer) |
| `document_matches` | Output of the matching engine (lost ↔ found, many-to-many) | `lost_documents`, `found_documents` |
| `recovery_requests` | An ownership claim, its verification and its handover | `found_documents`, `users`, optional `lost_documents` and `document_matches` |
| `document_images` | **Metadata only.** The bytes live in private MinIO storage | exactly one of `found_documents` or `recovery_requests` |
| `audit_logs` | Append-only, hash-chained record of privileged actions | `users` (actor) |

Two deliberate, constraint-protected redundancies:
- **`document_matches.document_type_id`.** This lets two composite foreign keys enforce declaratively that a match pairs documents of the *same type*.
- **`district_id` next to `sector_id`.** A citizen may know only the district. The composite FK `(district_id, sector_id) → sectors(district_id, id)` guarantees that a given sector really lies in that district.

Other relationship rules that are enforced declaratively:
- `recovery_requests (lost_document_id, requester_user_id) → lost_documents (id, owner_user_id)`. You can only support a claim with **your own** lost report.
- `recovery_requests (match_id, lost_document_id, found_document_id) → document_matches (...)`. A cited match must be for exactly this pair.
- `document_images`: `num_nonnulls(found_document_id, recovery_request_id) = 1` (exactly one parent).

No business table is ever hard-deleted (`ON DELETE RESTRICT`, and no `DELETE` grant).
Personal data is removed by **purging fields**, which keeps referential integrity and the
audit trail intact.

---

## 3. Status values and lifecycle

Statuses are PostgreSQL `ENUM`s. **Allowed transitions** live in the `status_transitions`
table and are enforced by a trigger. Each status also carries CHECK constraints for the
columns it requires: for example, `APPROVED` requires a decision, a reason, a pickup code
and a handover point.

### `lost_document_status`
| Status | Meaning | Next |
|---|---|---|
| `OPEN` | Reported, searching | POSSIBLE_MATCH, RECOVERY_REQUESTED, CLOSED, EXPIRED |
| `POSSIBLE_MATCH` | A found document may be this one | OPEN, RECOVERY_REQUESTED, CLOSED |
| `RECOVERY_REQUESTED` | Owner filed a recovery request | RECOVERED, OPEN, CLOSED |
| `RECOVERED` | Returned (terminal) | — |
| `CLOSED` | Closed by owner (terminal) | — |
| `EXPIRED` | Not renewed after 6 months | OPEN (renewal) |

### `found_document_status`
| Status | Meaning | Next |
|---|---|---|
| `SUBMITTED` | Uploaded; images being scanned | UNDER_REVIEW, REJECTED |
| `UNDER_REVIEW` | Waiting for a verifier | AVAILABLE, REJECTED |
| `AVAILABLE` | Verified; eligible for matching (90 days) | MATCHED, RECOVERY_REQUESTED, TRANSFERRED_TO_AUTHORITY |
| `MATCHED` | Linked to one or more lost reports | AVAILABLE, RECOVERY_REQUESTED, TRANSFERRED_TO_AUTHORITY |
| `RECOVERY_REQUESTED` | An owner has claimed it | AWAITING_HANDOVER, AVAILABLE, MATCHED |
| `AWAITING_HANDOVER` | Approved; pickup code issued | RETURNED, AVAILABLE |
| `RETURNED` | Handed to owner (terminal) | — |
| `REJECTED` | Spam, not a document, or an infected file (terminal) | — |
| `TRANSFERRED_TO_AUTHORITY` | Unclaimed; sent to NIDA/DGIE/RNP… (terminal) | — |

### `recovery_request_status`
`SUBMITTED → UNDER_REVIEW → (INFO_REQUESTED ↔ UNDER_REVIEW) → APPROVED → COMPLETED`.
Terminal alternatives: `REJECTED`, `CANCELLED`, `EXPIRED`.

### Other enums
| Enum | Values |
|---|---|
| `custody_status` | `WITH_FINDER`, `AT_COLLECTION_POINT`, `RETURNED_TO_OWNER`, `TRANSFERRED_TO_AUTHORITY` |
| `match_status` | `PENDING_REVIEW`, `CONFIRMED`, `DISMISSED` |
| `image_scan_status` | `PENDING`, `CLEAN`, `INFECTED`, `INVALID` |

---

## 4. Key constraints and indexes

**Primary keys.**
- UUID (`gen_random_uuid()`) for every entity, so ids are not guessable or enumerable.
- `smallint` identities for lookup tables.
- A gapless `bigint` for `audit_logs`.

**Business rules enforced by the database (not only by the API):**

| Rule | How |
|---|---|
| One active lost report per owner per document | partial unique index `lost_one_active_per_document` |
| Only one winning claim per found document | partial unique index `rr_one_winner_per_document` |
| One open claim per requester per document | partial unique index `rr_one_open_per_requester` |
| Finder can't claim what they found | trigger `recovery_requests_guard` |
| Four-eyes: the publishing verifier can't decide the claim; passports need 2 approvers | trigger + `document_types.requires_four_eyes` |
| Staff columns (`reviewed_by`, `decided_by`, `handed_over_by`…) must name an **ACTIVE admin holding the right permission** | `assert_admin_permission()` in triggers |
| An agent can only receive or hand over at **their own** collection point | triggers |
| Bank cards: never the full number | trigger `enforce_document_type_rules` (`stores_full_number = false`) |
| Nothing enters the PRIVATE bucket unless scanned clean and EXIF-stripped | CHECK `img_private_is_clean` |
| Object keys are server-generated (no path traversal, no user filenames) | CHECK `img_key_format` |
| Only JPEG/PNG/WebP/HEIC, max 8 MiB | CHECKs |
| Purged rows really are empty | CHECKs `*_purged_is_empty` |
| Deleted users are fully anonymised | CHECK `users_deleted_is_scrubbed` |
| Staff can't be ACTIVE without a password and MFA | CHECK `admins_active_needs_mfa` |

**Indexes** are designed around the actual queries:
- **Matching:** partial B-tree indexes on `(document_type_id, doc_number_hmac)` and `(document_type_id, holder_dob_hmac)`, plus GIN indexes on `holder_name_tokens`. All are restricted to *active* rows, so they stay small.
- **Work queues:** partial indexes for the review queue, the match-review queue, the image-scan queue and pickups at a collection point.
- **Retention jobs:** partial indexes on `expires_at`, `available_until`, `closed_at` and `last_seen_at`.
- **Audit:** `(entity_type, entity_id, id)`, `(actor_user_id, id)`, `(action, id)`, and a BRIN index on `occurred_at`.

---

## 5. Role-based permissions

### 5.1 Application roles (staff). Citizens are authorised by *ownership*, not by role.

| Permission | SUPER_ADMIN | VERIFIER | COLLECTION_AGENT | AUDITOR |
|---|:-:|:-:|:-:|:-:|
| `found:review`, `found:edit_fields` | | ✔ | | |
| `image:view_original` | | ✔ | | |
| `pii:view_decrypted` | | ✔ | | |
| `match:review` | | ✔ | | |
| `recovery:review`, `recovery:decide` | | ✔ | | |
| `custody:receive`, `custody:transfer` | | | ✔ (own point) | |
| `handover:complete` | | | ✔ (own point) | |
| `inventory:view_point` | | | ✔ (masked) | |
| `admin:manage`, `collection_point:manage` | ✔ | | | |
| `reference_data:manage`, `retention:configure` | ✔ | | | |
| `audit:read` | ✔ | | | ✔ |
| `report:read` | ✔ | ✔ | | ✔ |

The **Super Admin deliberately cannot view images or decide claims** (separation of duties).
If a Super Admin account is compromised, it still can't be used to release documents.

### 5.2 Database roles (least privilege)

| DB role | Used by | Can | Cannot |
|---|---|---|---|
| `rangisha_owner` | migrations only | own objects | — (never used at runtime) |
| `rangisha_app` | Flask API | SELECT/INSERT/UPDATE business tables, subject to **RLS** | DELETE anything; UPDATE audit rows |
| `rangisha_worker` | Celery | process, match, purge | read staff credentials (column-level grant) |
| `rangisha_auditor` | compliance | read `audit_logs` and `rangisha_reporting` views | read any table with personal data |
| `rangisha_retention` | yearly job | delete audit rows **older than 5 years** | anything else |

### 5.3 Row-level security (second line of defence)

The API runs, at the start of each transaction:

```sql
SELECT set_config('rangisha.actor_id', '<uuid>', true),
       set_config('rangisha.actor_kind', 'citizen' | 'staff' | 'agent' | 'auth', true);
```

What each actor can see:
- **Citizens** see their own reports, submissions and requests. They see a found document only if they found it, have claimed it, or it is a confirmed match for their own report.
- **Citizens can never write a decision.** Even naming a real verifier's id is refused.
- **Agents** see only documents and handovers at their own collection point, through a masked view (`••••5678`). They see no lost reports and no images.
- The `staff` context is honoured **only** for an id that really is an ACTIVE, non-agent admin. An agent who sends `staff` sees nothing.
- If the context is missing, every policy matches nothing (**fail closed**).

---

## 6. Protecting personal information

### 6.1 How each kind of data is stored

| Data | Stored as | Why |
|---|---|---|
| Document number | `HMAC` (matching) + `AES-GCM` (verifier display) + last 4 (masked display) | Exact matching without plaintext |
| Holder name | `AES-GCM` + **array of HMAC'd name words** | Order-independent matching ("UWASE Marie" = "Marie Uwase"), no plaintext |
| Date of birth | `HMAC` + `AES-GCM` | Exact comparison only |
| Phone / email | `HMAC` (login lookup, uniqueness) + `AES-GCM` (sending SMS) + masked | Lookup without plaintext |
| Claim answers | **HMAC only** | Comparable, never readable |
| Pickup code | **argon2id hash only** | Can't be replayed from a DB leak |
| Staff password / TOTP | argon2id / AES-GCM | — |
| Bank card | **last 4 digits only** (enforced) | Stays out of PCI scope |
| Images | **Not in PostgreSQL.** A random object key into a private, encrypted MinIO bucket in the Rwandan data centre | Small DB, short-lived signed URLs, per-object access logging |
| Audit `details` | IDs and state changes only, max 4 KB | The 5-year log must not become a copy of the PII |

### 6.2 Contract for the Flask application

1. **Separate secret keys per purpose** in Vault: one each for the doc-number, name, DOB and phone HMACs, plus the encryption KEKs. This stops values being correlated across fields. Envelope-encrypt fields, and record `enc_key_version` so keys can be rotated.
2. **Normalise before HMAC:**
   - Uppercase, then strip spaces and dashes (`1 1990 8 0012345 6 78` → `1199080012345678`).
   - Names: strip diacritics, split on whitespace, drop words shorter than 2 letters.
   - Dates: ISO format (`1990-05-01`).
3. **Decrypt only in code paths** guarded by `pii:view_decrypted`. Log every decryption and every image view to `audit_logs`, for example `image.view_original`.
4. **Write audit rows at the end of the transaction.** The chain lock is held until commit. Use READ COMMITTED, which `00_roles.sql` sets.
5. **Never put PII in logs**, error trackers, SMS text or audit `details`.

### 6.3 Retention (enforced by nightly worker jobs, bounds in `retention_policies`)

| Data | Retention |
|---|---|
| Images after return | 30 days |
| Images of rejected submissions | 7 days |
| Unclaimed documents | 90 days → transfer; images deleted 30 days after transfer |
| Lost reports | 6 months active (renewable); sensitive fields purged 30 days after close |
| Claim evidence | 30 days after closure |
| Inactive accounts | 24 months → SMS warning → anonymised |
| Audit log | 5 years |
| Anonymised statistics | Kept indefinitely, cells under 5 suppressed |

### 6.4 Tamper evidence
- Each audit row stores `SHA-256(canonical row + previous hash)`, and ids are gapless.
- `rangisha.verify_audit_chain()` returns the first broken link.
- In the tests, a forged row edited by a superuser (with the triggers disabled) is detected.
- Run the check nightly and alert on failure. Also ship a copy of the log to a separate append-only store, so that even a superuser can't rewrite the history unnoticed.

---

## 7. Changes in `04_images_and_matching.sql`

Added with the Flask API's image uploads and matching engine (see `../backend/README.md`):

- **Matches are always decided by a person.** The old shortcut that let an exact-number match be
  created as `CONFIRMED` is removed. A match can only leave `PENDING_REVIEW` with a named reviewer
  (`match_human_decision`), and the reviewer can't be the report's owner or the document's finder.
- **Owners see only confirmed matches** (row-level security). Before, they could see pending
  candidates, which would let someone "fish" by filing fake lost reports.
- **Explainable scores:** `reasons` records which signals matched (codes and counts, never values),
  `strength` is derived from the score, and dismissals need a reason.
- **Spelling-normalised name hashes** (`holder_name_phonetic`) alongside the exact ones.
- **Images:** a 256-bit perceptual hash and `duplicate_of_image_id` flag re-uploaded photos, and only
  one live photo per side of a document is allowed.
- **Audit log:** the request-time role now reads only the signed-in actor's own audit rows.

## 8. Not in this schema (next steps)

- Auth sessions / refresh tokens: a `sessions` table with the auth module. OTPs live in Redis with a TTL.
- The 416 sectors: load from the official NISR administrative list.
- Mediated messaging (phase 2).
- Partitioning `audit_logs` by year, once volume justifies it.
