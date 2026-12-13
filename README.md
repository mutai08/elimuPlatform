# Effective 40 — KCSE results analysis (v3)

Effective 40 lets Kirinyaga sub-county education officers enter each school's KCSE grade
distributions (overall, boys, girls and every subject offered). From those it gives
candidate-weighted county analysis, gender and zone comparisons, and a one-page
report card for each school.

v3 replaces the eight static pages from v2 (kept in `legacy/` for reference) with a single
Vite app. Plan, defect list and mockups: see the project docs.

## What changed from v2

| v2 problem | v3 |
|---|---|
| Analytics mixed every year; a school could appear twice | Every view is filtered by an explicit **exam year**; each school appears once |
| Exam year came from today's date | Exam year chosen in the top bar (default: last released KCSE) |
| A subject form could pre-fill with another school's results | Drafts are stored per year **and** per school; they sync when back online |
| Subject saves could fail without telling the user | Every save shows *Saving / Saved / Offline / Not saved* |
| Subject codes disagreed between files | One list: `public/subjects.json` |
| County mean was an average of school means | Means are **weighted** by candidates |
| Anyone could sign up | Invite-only: admins invite by institutional email; school heads see only their school |
| School names rendered as raw HTML | All output goes through lit-html templates, which escape text |
| Chatbot claimed it had "saved" messages | Removed |
| Service worker never updated | Workbox precache with an "Update available" prompt |
| 23 screens per school | 4-step wizard: School → Grades → Subjects → Review |

## Run it

```bash
npm ci
npm run dev          # http://localhost:5173  (add ?demo for sample data, no Firebase)
npm test             # grading maths, checks, paste parsing, migration planner
npm run build        # → dist/
```

Requires Node 22.12+ (`.nvmrc`).

**Demo mode:** add `?demo` to the URL, or build with `VITE_DEMO=1`. Any email and password
sign you in. All data is generated sample data held in memory.

## Data model (Firebase Realtime Database)

```
schools/{knec}            name, zone, category, type, gender, offeredSubjects{code:true}
results/{year}/{knec}     status (draft|submitted|approved), overall{A..Z}, boys, girls,
                          subjects/{code}{A..Z}, updatedAt, updatedBy, returnNote
history/{knec}/{year}     means imported from v2 (overall, boys, girls, subjects/{code})
users/{uid}               name, email, role (admin|officer|viewer)
examYears/{year}          optional; adds a year to the switcher
```

v3 does **not** write to the v2 nodes (`overallPerformance`, `boysPerformance`,
`girlsPerformance`, `subjectsPerformance`, `institutions`). To roll back, redeploy v2.

## Who can do what

| Role | Sees | Can |
|---|---|---|
| **Admin** | Every school, analytics, Users & invites, Audit log | Everything; invite/disable people; approve and reopen results |
| **Sub-county officer** | Every school, analytics | Enter, submit and approve results |
| **School head** | Only the school(s) they were invited for (+ county averages) | Enter and submit their school's results; download results (CSV) and the report card (PDF) |
| **Viewer** | Every school, analytics | Read only |

Access is stored in `members/{email}` (email lower-cased, `.` → `,`) and enforced by
`database.rules.json`. An account gets **nothing** unless its email is in `members`, the email is
verified, and the member isn't disabled.

**Inviting someone:** Admin → *Users & invites* → name, institutional email, role (and school for
heads) → *Send invite*. Firebase emails a one-time sign-in link; the person opens it, confirms
their email and creates a password. After that they use the normal sign-in page.

**Audit log:** Admin → *Audit log* shows sign-ins, invites and role changes, every save
(grouped per school), submissions/approvals/returns, school detail changes and downloads.
Entries are append-only (the rules refuse edits and deletes). They are written by the app, so
they cover normal use. A tamper-proof log needs server-side Cloud Functions (planned for Phase 4).

## Going live — in this order

1. **Get a service-account key**: Firebase console → Project settings → Service accounts →
   *Generate key*. Keep it outside the repo; set `GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json`.
2. **Make yourself admin**, plus any existing officers. This also marks their email as verified,
   which the rules require:
   ```bash
   npm run set-role -- you@example.com admin "Your Name"
   npm run set-role -- officer@example.com officer "Officer Name"
   ```
   Invite everyone else from the app.
3. **Turn on email-link sign-in**: Authentication → Sign-in method → Email/Password → enable
   *Email link (passwordless sign-in)*. Keep **user sign-up enabled**: invite links create the
   account on first click, and the rules give an un-invited account no access.
   Optional: in Authentication → Templates, set the project's public name, e.g. "Effective 40
   Kirinyaga", so invite emails don't show the project ID.
4. **Authorise your hosting domains** (Authentication → Settings → Authorized domains):
   `elimuplatform.pages.dev`, `effective-40.vercel.app`, any custom domain.
5. **Copy the v2 data** (dry run first, then apply):
   ```bash
   npm run migrate                              # prints the years found and what it would write
   npm run migrate -- --apply --year-shift 1    # data typed in 2026 → KCSE 2025
   ```
6. **Publish the rules**: `npx firebase-tools deploy --only database`, or paste
   `database.rules.json` into the console. Check first that `npm run set-role` has run for you,
   or you will lock yourself out.
7. **Restrict the browser API key** to your domains (Google Cloud → APIs & Services → Credentials).

The rules are tested against the Firebase emulator on every push
(`scripts/rules.test.mjs`, GitHub Actions → CI).

## Deploy

Both hosts build from GitHub. Every branch gets a preview URL.

| | Cloudflare Pages | Vercel |
|---|---|---|
| Framework preset | Vite (or None) | Vite (`vercel.json`) |
| Build command | `npm run build` | `npm run build` |
| Output directory | `dist` | `dist` |
| Node version | env `NODE_VERSION=22` | 22.x (Project → Settings) |
| Headers | `public/_headers` | `vercel.json` |

Routing uses `#/…` URLs, so neither host needs rewrite rules.

The Content-Security-Policy ships as **Report-Only**. After a release, sign in and use the app
with the browser console open. If nothing is reported, rename the header to
`Content-Security-Policy` in both `public/_headers` and `vercel.json`.

## Layout

```
src/core/      grading.js (all KCSE maths) · model.js (cohorts, checks, progress) · access.js (roles) · years.js
src/data/      firebase-repo.js · memory-repo.js (demo) · config.js
src/state/     store.js — app state and the single write path (debounced, offline-safe)
src/ui/        shell.js · components.js
src/pages/     login · welcome (invites) · overview · school-home · entry (wizard) · analytics · report · admin-users · admin-audit
scripts/       migrate-legacy.mjs · migration-plan.mjs · set-role.mjs · rules.test.mjs (emulator)
legacy/        v2 pages, for reference only (not deployed)
```
