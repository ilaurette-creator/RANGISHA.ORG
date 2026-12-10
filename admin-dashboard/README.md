# Rangisha Admin Dashboard

The React staff console for Rangisha. Staff use it to verify found documents, decide ownership claims and hand documents back to their owners at police stations and sector offices.

It runs against the Flask API (`/api/v1`). For development and demos it also includes an **in-browser mock API** with fictional data. The mock follows the same contract and enforces the same permission rules.

> **No real identity data is in this repository.** Every person, document number and image is generated. Images are SVG specimens marked "SAMPLE DOCUMENT · NOT VALID / SPECIMEN – FICTIONAL". National ID numbers in the demo data start with `0`, which no real Rwandan ID does. Passports start with `ZZ`. Staff emails use the reserved `.test` domain. No phone numbers are stored.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173 with the mock API (from .env)
npm test             # unit tests: permissions, masking, mock API security rules
npm run build        # PRODUCTION build: real API, no demo code or data
npm run build:demo   # demo build with the mock API (for presentations)
npm run preview      # serve the last build with the production CSP
```

Demo accounts (mock API only): password `Rangisha#Demo2026`, verification code `246810`.

| Role | Email |
|---|---|
| Super Admin | `super.admin@rangisha.test` |
| Document Reviewer | `reviewer@rangisha.test` (a second reviewer: `reviewer2@rangisha.test`) |
| Document Uploader | `uploader@rangisha.test` (Nyarugenge Police Station) |

Demo state lives in browser memory and resets when you reload.

## Roles and permissions

The permission matrix lives in `src/config/permissions.ts`. The UI uses it to hide what a role can't do. **The API enforces the same rules again**, so the UI is never the security boundary.

| Permission | Super Admin | Document Reviewer | Document Uploader |
|---|:-:|:-:|:-:|
| View dashboard statistics | ✓ (national) | ✓ (national) | ✓ (own point only) |
| View lost-document reports (masked) | ✓ | ✓ | – |
| View found documents (masked) | ✓ | ✓ | own point only |
| View pending submissions | ✓ | ✓ | own point only |
| Log a found document (`found:create`) | – | – | ✓ |
| Verify submissions (`found:review`) | – | ✓ | – |
| Open original images (`image:view_original`) | – | ✓ (reason, logged, 60 s) | – |
| Reveal personal data (`pii:view_decrypted`) | – | ✓ (reason, logged, 60 s) | – |
| Track recoveries | ✓ | ✓ | own point only |
| Decide recoveries (`recovery:decide`) | – | ✓ | – |
| Confirm drop-off / complete handover | – | – | ✓ |
| Manage staff (`users:manage`) | ✓ | – | – |
| Read audit log (`audit:read`) | ✓ | – | – |

These map to the database roles: Document Reviewer = `VERIFIER` and Document Uploader = `COLLECTION_AGENT` in `database/02_seed.sql`.

**Separation of duties:**
- The Super Admin controls *who* has access, but can't see document contents or decide cases. A single compromised admin account therefore can't both grant itself access and take a document.
- **Four-eyes rule:** the reviewer who published a document can't approve a claim on it.
- **Passports** need two approvals from different reviewers.
- **Uploaders** never see lost reports, so they can't learn which person a document belongs to before the handover.
- **Out-of-scope records:** an uploader asking for a record outside their collection point gets **404**, not 403, so the response doesn't confirm the record exists.

## Security measures in the client

| Area | Measure |
|---|---|
| Login | Email + password, then a 6-digit TOTP code. The error message is the same for an unknown email and a wrong password. Lockout after 5 failures (enforced by the API). |
| Tokens | Access token kept **in memory only**, never in localStorage or sessionStorage. The refresh token is an `HttpOnly; Secure; SameSite=Strict` cookie set by the API. One refresh at a time, then the request is retried once. |
| CSRF | Double-submit: the `rangisha_csrf` cookie is sent back as the `X-CSRF-Token` header on every request. |
| Idle timeout | Signs out after 15 minutes without activity, with a warning 2 minutes before. Sign-out and activity are shared across tabs (`BroadcastChannel`). Signing out clears all cached data. |
| Personal data | Lists only ever show masked values (`•••• 5678`, `M. U****`, `••/••/1990`). Seeing full values requires a reason. Each reveal is audited, and the values disappear after 60 seconds. They are never put in URLs, logs or browser storage. |
| Images | Never in lists. Opened only on request, with a reason, through a 60-second presigned URL. The image is overlaid with the viewer's staff number and the time. Right-click and drag are disabled, and images are hidden when printing. The upload form shows no preview. |
| Uploads | Type and size are checked in the browser. The API stores files in private object storage (never in PostgreSQL), scans them for malware and strips EXIF. |
| Headers | Strict CSP (`script-src 'self'`, no inline script, `frame-ancestors 'none'`), HSTS, `nosniff`, `no-referrer`, `noindex`. See `deploy/nginx.conf`. The preview server applies the same CSP. |
| Build | No source maps. A production build contains no mock API, demo accounts or sample data (checked by searching the bundle). |

## Folder structure

```
admin-dashboard/
├── deploy/nginx.conf         Production reverse proxy: TLS, CSP and security headers, rate limits, SPA fallback
├── .env / .env.example       Development settings (mock API on)
├── .env.production           Used by `npm run build`: mock API off
├── .env.demo                 Used by `npm run build:demo`: mock API on
└── src/
    ├── main.tsx              Entry point: mounts <App/>, loads the styles
    ├── app/                  Wiring only
    │   ├── App.tsx           Providers: React Query → Router → Toasts → Auth
    │   ├── routes.tsx        Every route and the permission it needs
    │   └── queryClient.ts    Caching and retry policy (4xx errors are not retried)
    ├── config/               Static configuration, no React
    │   ├── permissions.ts    Role → permission matrix (one source of truth)
    │   ├── navigation.ts     Sidebar items, each tied to a permission
    │   └── env.ts            Typed access to VITE_* variables
    ├── api/                  Everything that talks to the backend
    │   ├── types.ts          DTOs matching the Flask API contract
    │   ├── client.ts         fetch wrapper: auth header, CSRF, refresh, errors
    │   ├── endpoints.ts      One typed function per endpoint
    │   ├── queryKeys.ts      React Query keys
    │   └── mock/             Demo backend (left out of production builds)
    │       ├── server.ts     Routes with permission checks, scoping, masking, audit, business rules
    │       ├── db.ts         Deterministic fictional seed data
    │       ├── specimen.ts   Generated "SPECIMEN" document images
    │       └── random.ts     Seeded random generator + fictional names
    ├── auth/                 AuthProvider (session, idle timer, cross-tab), useAuth, route guards
    ├── components/           Reusable UI, no feature logic
    │   ├── ui/               Button, Badge, Card, StatCard, DataTable, Pagination, FilterBar,
    │   │                     Form fields, Modal/Drawer, Alert, Toast, Timeline, DescriptionList, States, Icon
    │   ├── charts/           LineChart, BarList, ChartCard (chart ⇄ table toggle)
    │   ├── documents/        SecureImageViewer, RevealFields, ReasonDialog, ChallengeChecks
    │   └── layout/           AppShell, Sidebar, Topbar, PageHeader, DemoBanner, Logo
    ├── features/             One folder per screen; a feature may use components/, api/, auth/
    │   ├── auth/             Login (2 steps) + demo accounts panel
    │   ├── dashboard/        Role-aware statistics and work lists
    │   ├── lost-documents/   Lost reports (list + detail drawer)
    │   ├── found-documents/  Found documents list, detail drawer, "Log a found document" form
    │   ├── submissions/      Pending submissions with review deadline
    │   ├── verification/     Verification queue + workspace (images, reveal, checklist, decision)
    │   ├── recovery/         Recovery pipeline + case page (review decisions, custody, handover)
    │   ├── users/            Staff accounts: invite, change role, suspend, reset 2-step, revoke
    │   ├── audit/            Audit log viewer
    │   └── errors/           403 and 404 pages
    ├── hooks/                useListParams (filters in the URL), useDebouncedValue
    ├── lib/                  Pure helpers: labels, formatting (Africa/Kigali), masking
    ├── styles/               tokens.css (colours, spacing), base, layout, components
    └── test/                 Vitest unit tests
```

Dependencies point one way: `features → components → lib`, and `features → api`. Components never import from features, and nothing outside `api/` calls `fetch`.

## Connecting the real Flask API

1. Build with `npm run build` (this uses `.env.production`, so `VITE_USE_MOCK_API=false`).
2. Serve `dist/` and proxy `/api/` to Flask on the same origin, using `deploy/nginx.conf`.
3. The Flask API must implement the contract in `src/api/types.ts` and `src/api/endpoints.ts`:
   - `POST /auth/login → { mfaToken }`
   - `POST /auth/mfa/verify → session` (sets the refresh and CSRF cookies)
   - `POST /auth/refresh`, `POST /auth/logout`
   - errors use the shape `{ status, code, message }`
4. Set the image store's host (e.g. `files.rangisha.rw`) in the CSP's `img-src`.

## Accessibility

- Every status badge has an icon and a text label, never colour alone.
- Charts have a legend or direct labels and a table view, and the tooltip can be reached by keyboard.
- Dialogs use native `<dialog>`, which traps focus, closes on Escape and restores focus afterwards.
- There is a skip link, table rows can be opened with the keyboard, and reduced-motion preferences are respected.
