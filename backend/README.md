# Rangisha API (Flask)

This part of the API covers two things:

1. **Secure document image uploads** to private Supabase Storage, and short-lived signed URLs for viewing.
2. **The document matching engine**, which suggests possible matches between lost reports and found documents. A person always decides.

Python 3.11+, Flask 3, PostgreSQL 16 (schema in [`../database`](../database/README.md)), self-hosted Supabase Storage, ClamAV.

```
backend/
├── rangisha_api/
│   ├── __init__.py          create_app(): wiring, security headers, request ids
│   ├── config.py            settings from environment variables (checked at start-up)
│   ├── db.py                connection pools; sets the actor for row-level security
│   ├── auth.py              bearer tokens, loading the signed-in user, permission checks
│   ├── audit.py             writes to the hash-chained audit log
│   ├── pii.py               normalising names and numbers, keyed hashes (blind indexes)
│   ├── storage.py           Supabase Storage client (+ in-memory version for tests)
│   ├── uploads/
│   │   ├── validation.py    file type, size and content checks; re-encoding; metadata removal
│   │   ├── scanner.py       ClamAV malware scan
│   │   └── service.py       the upload pipeline and quarantine → private promotion
│   ├── matching/
│   │   ├── scoring.py       the scoring rules (pure functions, no database)
│   │   └── service.py       finds candidates in the database and stores them for review
│   ├── routes/
│   │   ├── images.py        upload, list, view endpoints
│   │   └── matches.py       review queue, confirm, dismiss
│   ├── notifications.py     SMS hook (currently a stub that logs the report id only)
│   └── cli.py               background jobs
├── supabase/storage_policies.sql   private buckets and deny-all client policies
└── tests/                    108 tests: unit tests + end-to-end against PostgreSQL
```

## Running it

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -e '.[dev]'
cp .env.example .env        # fill in the values; never commit .env
```

**1. Database.** Apply `../database/00_roles.sql` to `04_images_and_matching.sql` in order. The database README says which role runs each file.

**2. Storage.** Run `supabase/storage_policies.sql` once in the Supabase SQL editor. It creates two private buckets and blocks every browser and Supabase-Auth client from them:

| Bucket | Holds |
|---|---|
| `rangisha-quarantine` | Files waiting for the malware scan result |
| `rangisha-documents` | Cleaned, scanned images |

**3. Malware scanner.** Run ClamAV (`clamd`) next to the API and set `CLAMD_HOST`.

**4. Start the API.**

```bash
flask --app rangisha_api run
```

Run it behind nginx, with gunicorn, in production.

### Configuration (`.env.example`)

| Variable | Notes |
|---|---|
| `DATABASE_URL_APP` | Log in as `rangisha_app`. Every request runs as the signed-in user, so row-level security applies. |
| `DATABASE_URL_WORKER` | Log in as `rangisha_worker`, for system steps: promoting images and matching. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server-side only. The key never goes to a browser. Production requires `https`. |
| `SIGNED_URL_TTL_SECONDS` | Default 60. Values outside 10–300 are refused at start-up. |
| `JWT_SECRET` | At least 32 characters. Shared with the sign-in module, which issues the tokens. |
| `BLIND_INDEX_KEY` | 32 random bytes, base64. Keep it in a secrets manager. **If it changes, every stored hash must be recomputed**, or matching stops working. |
| `CLAMD_HOST`, `CLAMD_PORT` | The ClamAV daemon. |

The app refuses to start in production if any secret is missing.

## 1. Image uploads

### Who can do what

| Action | Finder (citizen) | Document Uploader (collection-point agent) | Document Reviewer | Super Admin | Lost-document owner / public |
|---|---|---|---|---|---|
| Upload a photo | ✅ own submission only | ✅ documents at **their** collection point | ❌ | ❌ | ❌ (404) |
| List image metadata | ❌ | ✅ | ✅ | ❌ | ❌ |
| View the original (signed URL) | ❌ | ❌ | ✅ reason required, audited | ❌ | ❌ |

Some details:

- A citizen gets **404**, not 403, for a document that isn't theirs, so the API never confirms that a document exists.
- Photos can only be added while a submission is `SUBMITTED` or `UNDER_REVIEW`.
- Each side (front or back) can have one live photo.
- There is a limit of 20 uploads per user per hour.

### The pipeline: `POST /api/v1/found-documents/{id}/images`

The request is multipart, with `file` and `side=FRONT|BACK`.

1. **Authorise** before reading the file.
2. **Size:** nginx (`client_max_body_size 10m`) and Flask refuse requests over 9 MiB with `413` before reading them. Files over 8 MiB are rejected.
3. **Type from the bytes, not the name.** Magic numbers must say JPEG, PNG, WebP or HEIC. The file name and the browser's content type are ignored. This rejects SVG, PDF, GIF and executables renamed `.jpg`.
4. **Content.** Pillow decodes the whole image, which rejects truncated and corrupt files. It also rejects:
   - images over 40 megapixels (decompression bombs)
   - sides over 10,000 px
   - images under 320×200
   - animations
   - near-blank photos
5. **Re-encode.** The image is rotated upright, then copied pixel by pixel into a brand-new image and saved as WebP (long side ≤ 2400 px), plus a 480 px thumbnail.
   - Nothing from the original file survives: no EXIF, GPS, camera serial, ICC/XMP, or data appended after the image (polyglots).
   - Only the clean copy is ever stored. The original bytes are never stored.
6. **Malware scan** with ClamAV.
   - If the scanner is down, the upload is refused with `503`.
   - Infected files are rejected and audited. The virus name is logged, never shown to the user.
7. **Quarantine.** The clean copy goes to `rangisha-quarantine`, with server-generated keys like `f/ab/<uuid>.webp` that users never choose.
   - A row is written to `document_images`: the storage key, size, dimensions, SHA-256 and perceptual hash. It never holds image bytes.
8. **Promote.** The worker moves the objects to `rangisha-documents` and marks the row `PRIVATE`/`CLEAN`.
   - A front photo moves the submission into the review queue.
   - Possible re-uploads are flagged for the reviewer:
     - the same SHA-256, or
     - a perceptual hash within 12 of 256 bits.

     This is a flag, never a block.
   - If storage is unavailable, the image stays in quarantine. `images promote-pending` retries it later, scanning it again first. A file that now fails the scan is deleted.

Every outcome (accepted, rejected, infected, promoted) is written to the audit log.

### Viewing: `POST /api/v1/images/{id}/view`

The body is `{"reason": "VERIFY_SUBMISSION" | "VERIFY_RECOVERY_REQUEST" | "RESOLVE_DISPUTE" | "REVIEW_MATCH"}`. Only roles with `image:view_original` (Document Reviewers) can call it.

The response is `{url, expiresAt, watermark}`:

- **`url`** is a Supabase signed URL that works for **60 seconds**. It is generated on demand and never stored.
- **The audit entry** is written before the URL is returned. It records who opened which image, why, and when.
- **The watermark** (staff number, time, CONFIDENTIAL) is drawn over the image by the dashboard, so a screenshot shows who took it.
- **Limits:** 120 views per reviewer per hour. Quarantined images can't be viewed.

Responses carry `Cache-Control: no-store`.

## 2. Document matching

The engine **suggests**, a reviewer **decides**, and ownership is proven **later**. That happens in the recovery request, through challenge questions, a second reviewer, the pickup code and an ID check at the collection point.

### What it compares

Only keyed hashes (HMAC-SHA-256 with `BLIND_INDEX_KEY`). The engine never sees a name, number or date of birth.

| Field | How it is prepared |
|---|---|
| Document number | Upper-cased, spaces and dashes removed, hashed together with the document type |
| Last 4 characters | Kept as-is (they are shown masked anyway) |
| Name | Split into words (accents and order ignored) and each word hashed. A second hash of each word's normalised spelling catches variants like Rukundo/Lukundo, Philomène/Filomene, Uwimana/Uwimanna. |
| Date of birth | Hashed |
| Place and date | Plain: district/sector ids and dates |

### Rules

**Dropped outright:**

- different document type
- found more than 1 day before the loss window, or more than 90 days after it
- both full numbers present and different, *unless* every name word and the date of birth match (kept and flagged `number: "conflict"`, a likely typo)
- last 4 characters different
- dates of birth different, unless the full number matches
- no identifying evidence. A pair needs the full number, the date of birth, or at least 2 shared name words. Place and date alone never produce a match.

**Points:**

| Signal | Points |
|---|---|
| Full number matches | +0.60 |
| Last 4 match (no full number) | +0.10 |
| Name words in common (any order) | up to +0.25 (shared ÷ words in the longer name) |
| Extra words matching only after spelling normalisation | up to +0.10 |
| Date of birth matches | +0.20 |
| Found within the window, or ≤ 7 days after | +0.05, falling to 0 at 90 days |
| Same sector / district / province | +0.05 / +0.03 / +0.01 |

**Result:**

- **≥ 0.60** STRONG
- **0.35–0.60** POSSIBLE
- **below 0.35** discarded

Each lost report keeps at most 5 pending candidates, the strongest.

Examples:

| Case | Score | Result |
|---|---|---|
| Number + name + date of birth + same sector | 1.00 (capped) | STRONG |
| Number only | 0.65 | STRONG |
| Full name + date of birth, no number | 0.55 | POSSIBLE |
| Two name words + same sector | 0.35 | POSSIBLE |
| Two name words + same district only | 0.33 | discarded |

### When it runs

- `flask --app rangisha_api matching found <id>`: after a reviewer publishes a found document
- `flask --app rangisha_api matching lost <id>`: after a lost report is filed or renewed
- `flask --app rangisha_api matching nightly`: every night, to catch late finds
- `flask --app rangisha_api images promote-pending`: every few minutes

### Review endpoints (Document Reviewers, `match:review`)

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/matches?status=&strength=&page=&pageSize=` | Queue, strongest first |
| `GET /api/v1/matches/{id}` | One candidate |
| `POST /api/v1/matches/{id}/confirm` | `{note?}` |
| `POST /api/v1/matches/{id}/dismiss` | `{reason, note?}` |

**What reviewers see:**

- They see references, `•••• 1234`, dates, districts, the collection point, the score and the *reasons*: which signals matched, as codes and counts.
- They never see names, hashes or encrypted fields.
- To compare photos, they open them through the view endpoint, which is audited.

**What confirming does:**

- It moves the lost report to `POSSIBLE_MATCH` and the found document to `MATCHED`.
- The owner gets a content-free SMS: "a document that may be yours has been found, sign in to Rangisha". **It does not approve anything.** The owner then files a recovery request, which is verified separately.

**Dismissing:**

- A reason is required.
- Dismissing a confirmed match reverses the status changes, unless a recovery request depends on it.

**Enforced by the database, not just the API:**

- Candidates are always created `PENDING_REVIEW`. A confirmed match must name a reviewer.
- The reviewer can't be the report's owner or the document's finder.
- Owners can see only confirmed matches. A pending match stays invisible to them, so fake lost reports can't be used to fish for other people's documents.
- The engine never pairs a lost report with a document the same person handed in.

## Tests

```bash
pytest
```

- **Unit tests** need nothing installed.
- **End-to-end tests** need a **throwaway** PostgreSQL server reachable as a superuser.
  - They default to the local socket on port 5544. Set `RANGISHA_TEST_PG_HOST` and `RANGISHA_TEST_PG_PORT` to point elsewhere.
  - Each run recreates a database called `rangisha_api_test`.
  - If no server is available, these tests are skipped.

What they cover:

- **Validation:** real JPEG/PNG/WebP/HEIC images generated on the fly, with "SPECIMEN" cards and no real documents.
  - GPS/EXIF stripping
  - polyglots, SVG/PDF/EXE renamed as photos
  - truncated files, decompression bombs, animations, blank photos
- **Scanner:** a fake `clamd` server returning clean, infected and error replies, plus an unreachable scanner.
- **Storage client:** exact Supabase requests, upload with no overwrite, signed-URL handling, and no secrets in errors.
- **Uploads end to end:** permissions for every role, the rate limit, duplicates, quarantine and retry.
- **Viewing:** the 60-second TTL and the audit entries.
- **Matching:** every rule and threshold; idempotency; the per-report cap; masking in the queue; the confirm and dismiss flows; conflict of interest; and that owners can't see pending matches.

## Not built yet

- **Sign-in endpoints** (phone OTP; staff password + TOTP). `auth.issue_access_token` is the function they will call. Until then, tests create tokens directly.
- **Real SMS sending** through MTN and Airtel. `notifications.py` is the hook.
- **Endpoints for filing lost and found reports.** These will compute the hashes with `pii.BlindIndexer` and encrypt the clear-text copies.
- **Connecting the dashboard** to these endpoints instead of its mock API.
