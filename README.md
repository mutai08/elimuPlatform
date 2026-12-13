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
| Anyone could sign up | Sign-in only; admins invite users (`npm run set-role -- … --create`) |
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

Requires Node 24.12+ (`.nvmrc`) — Firebase 13 needs it.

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

## Going live — in this order

1. **Get a service-account key.** In the Firebase console go to Project settings → Service accounts → Generate key.
   Save it outside the repo. Every command below assumes
   `GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json`.
2. **Give every current user a role.** Do this before publishing the rules, or users will lose write access:
   ```bash
   npm run set-role -- you@example.com admin "Your Name"
   npm run set-role -- officer@example.com officer "Officer Name"
   npm run set-role -- new@example.com officer "New Officer" --create   # invite: prints a set-password link
   ```
3. **Copy the v2 data** (dry run first, then apply):
   ```bash
   npm run migrate                              # prints the years found and what it would write
   npm run migrate -- --apply --year-shift 1    # data typed in 2026 → KCSE 2025
   ```
   Copied results arrive as **drafts** so officers can check them. The script never overwrites
   existing v3 data and never touches the v2 nodes.
4. **Publish the rules.** Run `npx firebase-tools deploy --only database`, or paste
   `database.rules.json` into the console. The v2 nodes become read-only for everyone except admins.
5. **Turn off public sign-up.** v3 has no sign-up form, but the Firebase API still allows sign-ups.
   To close that, go to Authentication → Settings → User actions and untick "Enable create (sign-up)".
6. **Authorise your hosting domains** under Authentication → Settings → Authorized domains:
   the Vercel and Cloudflare Pages domains, plus any custom domain.
7. **Restrict the browser API key** to those domains (Google Cloud → APIs & Services → Credentials).

## Deploy

Both hosts build from GitHub. Every branch gets a preview URL.

| | Cloudflare Pages | Vercel |
|---|---|---|
| Framework preset | Vite (or None) | Vite (`vercel.json`) |
| Build command | `npm run build` | `npm run build` |
| Output directory | `dist` | `dist` |
| Node version | `.nvmrc` (24) or env `NODE_VERSION=24` | 24.x (Project → Settings) |
| Headers | `public/_headers` | `vercel.json` |

Routing uses `#/…` URLs, so neither host needs rewrite rules.

The Content-Security-Policy ships as **Report-Only**. After a release, sign in and use the app
with the browser console open. If nothing is reported, rename the header to
`Content-Security-Policy` in both `public/_headers` and `vercel.json`.

## Layout

```
src/core/      grading.js (all KCSE maths) · model.js (cohorts, checks, progress) · years.js
src/data/      firebase-repo.js · memory-repo.js (demo) · config.js
src/state/     store.js — app state and the single write path (debounced, offline-safe)
src/ui/        shell.js · components.js
src/pages/     login · overview · entry (wizard) · analytics · report
scripts/       migrate-legacy.mjs · migration-plan.mjs · set-role.mjs
legacy/        v2 pages, for reference only (not deployed)
```
