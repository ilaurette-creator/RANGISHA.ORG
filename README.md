# Rangisha

Rangisha is a lost-and-found platform for personal documents in Rwanda. People report lost documents, finders hand in documents they find, and authorised staff verify them and return them to their owners at partner police stations and sector offices.

| Folder | What it is |
|---|---|
| [`database/`](database/README.md) | PostgreSQL 16 schema: tables, status rules, role-based permissions, row-level security, a hash-chained audit log and retention rules. Includes an ER diagram and lifecycle tests. |
| [`backend/`](backend/README.md) | Python Flask API: secure document image uploads to private Supabase Storage, short-lived signed URLs, and the document matching engine with human review. |
| [`web/`](web/README.md) | React + TypeScript citizen website in Kinyarwanda and English: report a lost document, hand in a found one with photos, follow recovery requests, find collection points. Flag colours, SVG illustrations and scroll animations. Runs on an in-browser demo API until the remaining API endpoints exist. |
| [`admin-dashboard/`](admin-dashboard/README.md) | React + TypeScript staff console for the Super Admin, Document Reviewer and Document Uploader roles, with an in-browser mock API and fictional data. |

Still to build in the API: sign-in (OTP and staff password + TOTP), lost and found reports, recovery requests and SMS. Both React apps already follow that contract with their demo APIs.

**Privacy:** this repository contains no real personal data or identity-document images. All sample data is fictional.
