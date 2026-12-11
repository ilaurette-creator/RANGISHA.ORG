# Rangisha citizen website

The public site where people report a lost document, hand in one they found, and follow their reports until the document is back in their hands. It is built with React, TypeScript and Vite, and works in **Kinyarwanda and English**.

Staff work in a separate app, [`../admin-dashboard`](../admin-dashboard/README.md). The API is in [`../backend`](../backend/README.md).

## Run it

```bash
npm install
npm run dev          # http://localhost:5174, uses the in-browser demo API
```

Demo sign-in:
- Phone `0788 123 456` shows sample reports: a National ID with a confirmed match, a returned student card and a driving licence you found. Any other MTN (078, 079) or Airtel (072, 073) number starts with an empty account.
- The SMS code is always `246810`.

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Unit tests (validation, phone numbers, the demo API's rules) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build. It talks to `/api/v1` and contains no demo API, sample data or demo hints. |
| `npm run build:demo` | Build that keeps the demo API, for showing the site without a backend |
| `npm run preview` | Serves the last build with the production security headers |

Demo changes are kept in the browser tab's session storage and disappear when the tab closes.

## Languages: Kinyarwanda and English

Every page, message and error is available in both languages. People switch with the **RW | EN** button in the header (it stays visible on phones, outside the menu).

- **Which language opens first:** a `?lang=rw` or `?lang=en` link wins (useful in SMS links), then the choice saved on that phone or computer, then Kinyarwanda if the browser lists it, otherwise English.
- **SMS follow the choice:** the language is sent with the code request and saved on the account (`users.preferred_language`), so the code and later updates arrive in that language. Switching while signed in updates it (`PATCH /me/preferences`).
- **Server text:** every request carries `Accept-Language`, so the API can word its own text (collection point names, opening hours, messages from reviewers) in the same language. The demo API does this for collection points.
- **Dates** use Kinyarwanda month names (`11 Ukuboza 2026`).
- **Errors are codes, not sentences.** Checks in `lib/validation.ts` return codes such as `NAME_TWO_WORDS` or `TEXT_TOO_LONG:300`, and the page words them in the reader's language. The API should return the same codes in its field errors.

All text lives in `src/i18n/en.tsx` and `src/i18n/rw.tsx`. TypeScript and a test check that both files have exactly the same entries, so a missing translation fails the build.

> **The Kinyarwanda text is a draft.** It must be reviewed by a native speaker, ideally someone who knows the words used by Irembo, NIDA and the Rwanda National Police, before launch. Pay special attention to legal wording on the privacy page.

To add French later: copy `en.tsx` to `fr.tsx`, translate it, and add `'fr'` to `LANGS` in `src/i18n/lang.ts` (the database already allows `fr`).

## What people can do

| Page | Who | What happens |
|---|---|---|
| Home `/` | Everyone | Explains how it works, which documents are covered, how privacy is protected, and where the collection points are. |
| Sign in `/sign-in` | Everyone | Phone number and an SMS code. No password and no account form. |
| Report a lost document `/report-lost` | Signed in | 4 steps: type of document, details, when and where, then a review. |
| Hand in a found document `/report-found` | Signed in | 5 steps: type, details, where it was found, photos, then choosing a collection point. |
| My Rangisha `/my` | Signed in | Your lost reports and found documents. When a reviewer confirms a match, you can ask for the document back, follow the request, and see where to collect it. |
| Collection points `/collection-points` | Everyone | Partner police stations and sector offices, with search and province filters. |
| Privacy `/privacy` | Everyone | Privacy notice and how long each kind of data is kept. |

## Privacy rules built into the site

- **Nothing private is public.** Public pages show only statistics and collection points.
- **Owners never see the finder's photos or details**, and finders never see the owner. The site only tells an owner that a reviewer confirmed a possible match. Matches are never confirmed automatically, and confirming a match does not prove ownership: the owner still asks for the document back and a reviewer checks the answers.
- **The pickup code is sent by SMS only.** The API never returns it, so it can't leak through the browser.
- **Numbers are masked** (`•••• 7766`, `+250 78* *** *56`). A bank card accepts only its last 4 digits. Free-text fields refuse long numbers, so nobody types a full ID number into a description.
- **Photos** are checked in the browser (JPEG, PNG or WebP, at most 8 MB). The server checks them again, strips location data, scans them for viruses and stores them privately. Citizens can't open stored photos; the preview they see is their own local copy.
- **Sign-in tokens are kept in memory**, not in local storage. The session is renewed through an httpOnly cookie and requests carry a CSRF header.
- **Security headers:** a strict Content Security Policy (no inline scripts, no outside hosts), no referrer, and no framing. See `deploy/nginx.conf`.

## Design

**Colours** come from the Rwandan flag and are checked for readability (WCAG AA):

| Token | Colour | Used for |
|---|---|---|
| Flag blue | `#00a1de` | Decoration only (too light for text) |
| Primary blue | `#0a5a9c` | Buttons, links (7.1:1 on white) |
| Green | `#1e6b43` | Finder actions, success (6.5:1) |
| Yellow | `#fad201` | Highlights, with navy `#0b2e4f` text (9.4:1) |

**Illustrations are hand-made SVG components** (`src/illustrations/`): terraced green hills, the flag sun, a phone, a SPECIMEN card with a silhouette, a police station, and small icons. We don't use photos from Google because:
- most of those images are copyrighted;
- a real ID card photo would break the privacy promise;
- SVGs are a few KB each, which matters on mobile data;
- they stay sharp on every screen and match the colours exactly.

If you want photos later (for example of a real collection point), use photos you own or have licensed, put them in `public/`, and keep them free of faces and documents.

**Fonts** (Inter and Poppins) are bundled with the site, so no request goes to Google Fonts.

### Motion

| Effect | Where |
|---|---|
| Sections slide and fade in as they scroll into view | Every page (`Reveal`) |
| Parallax: the hills, phone and cards move at different speeds | Home hero |
| A progress line fills along the steps as you scroll | Home, "How it works" |
| Numbers count up when they appear | Home, impact figures |
| The header turns solid once you scroll | Every page |
| Pages fade into each other (View Transitions API) | Navigation, in browsers that support it |
| The sun turns slowly, the cards float | Home hero |
| Each form step slides in | Report forms |

If the phone or computer is set to reduce motion, all of these are switched off and content simply appears. Scroll effects run on `requestAnimationFrame` and IntersectionObserver, so they don't slow scrolling.

## Folder structure

```
src/
├── app/            router (routes.tsx), providers, React Query client
├── auth/           AuthProvider (session in memory) and RequireAuth
├── config/         env.ts: API base URL, privacy notice version, photo size limit
├── api/            types.ts (API contract), client.ts (fetch + refresh + CSRF), endpoints.ts
│   └── mock/       in-browser demo API with fictional data (left out of production builds)
├── components/
│   ├── ui/         Button, Field, Alert, Icon, Stepper, Loading/Empty states
│   └── layout/     SiteHeader, SiteFooter, SiteLayout
├── illustrations/  SVG art: Hills, Sun, Phone, SpecimenCard, StationArt, PrivacyArt, SmallArt
├── motion/         Reveal, CountUp, scroll hooks (all respect reduced motion)
├── i18n/           en.tsx and rw.tsx (all text), I18nProvider (useI18n), lang.ts (choosing and saving the language)
├── features/       one folder per page: home, auth, lost, found, account, points, privacy, errors,
│                   and shared/ for form pieces used by both report forms
├── lib/            phone numbers, dates, validation, document types, districts, status labels
└── styles/         tokens, base, layout, components, motion, home, pages
```

Pages use the shared components; shared components never import from `features/`. Only `api/` talks to the server.

## Not done yet

- **A native-speaker review of the Kinyarwanda text**, and French if you want it.
- **The real API endpoints** for sign-in, lost reports, found documents, recovery requests and language preferences. The backend currently has the image upload and matching endpoints. This site follows the contract in `src/api/types.ts`.
- **Collection points and statistics** are sample data until the partner agreements are signed.
