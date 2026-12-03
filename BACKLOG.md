# Elevate LMS: build backlog for Claude Code
Updated 3 Dec 2026. Put this file at the repo root. Copy section 1 into `CLAUDE.md` so every session starts with the same rules.

## 0. Where things stand
* **Live site:** https://elevate-lms-psi.vercel.app (Vercel Hobby, branch `main`). One database: Supabase project `elevate-staging` (Free plan, Mumbai). It is the only database for now.
* **Repo:** github.com/hp-axeno/elevate-lms. Branch `demo-explainer` holds the animated quick overview and the demo content kit. **CI is green and the Vercel preview is Ready, but it is not merged into `main` yet.**
* **Database:** migrations 0001 to 0011 were applied by pasting each file into the Supabase SQL editor, so Supabase's migration history table is empty. Do not run `supabase db push` against it without first marking 0001 to 0011 as applied (`supabase migration repair`).
* **Data:** 46 demo users imported (`@elevatelms.com`, one shared temporary password), 28 units, demo content loaded (171 items via `npm run db:demo -- add`). Sample activity not loaded yet (`-- activity`). The admin account is a real address, not a demo one.
* **Quick overview:** plays on the preview, saves progress, and the server gives +25 XP at 90% watched (confirmed in the database). The big "+25 XP" banner and the live XP in the header are now built (item B2) but have not yet been checked in a real browser.
* **Scheduled jobs:** reminders run daily from Vercel (`vercel.json` is the Hobby-safe version). Dispatch (every 10 min) and competitions (every 5 min) run from Supabase `pg_cron` calling the `/api/cron/*` endpoints with `CRON_SECRET`.
* **Supabase keys** are the new `sb_publishable_…` and `sb_secret_…` keys. They live in the Vercel variables `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` (names unchanged).

## 1. Working rules (paste into CLAUDE.md)
* Never push to `main`. Work on a branch, open a pull request, wait for the **CI** check (type check, unit tests, all migrations on a clean Postgres 17, production build) and the Vercel preview, then merge.
* Run `npm run verify` before every push. The owner's Windows PC blocks native tools (Rollup, libcurl, the Supabase CLI), so verification happens in cloud sessions and CI, not on that PC.
* Database changes are always a **new** file in `supabase/migrations/` with a higher number (next is `20261201000013_…`). Never edit an applied migration. Prefer additive changes. Remember the history note in section 0.
* No secrets in the repo, in chat or in logs: `.env*` is ignored. Scripts that change a real project need `CONFIRM_HOST` (see `scripts/create-admin.ts`, `scripts/demo-content.ts`).
* Pure logic goes in `src/lib/…` with unit tests (Vitest, `tests/unit`). Tests that need Supabase go in `tests/integration`. The browser-only player code is `src/lib/explainer/runtime.ts` (plain JS in a string, tested by running it in a sandbox).
* UI follows the JLR brand guidelines: tokens in `src/lib/branding.ts`, Jost and Hanken Grotesk, outlined status chips, 3 px radius, WCAG 2.1 AA. Use the shared `Modal`, `Select`, `Menu`, `Field` and `Tabs` in `src/components/ui.tsx`; do not add native `<select>` or bespoke dialogs.
* Say what was **not** tested. Anything that needs a real browser, the real database, an LMS or a phone must be listed as untested in the pull request.
* Ask before encoding business rules (workflow SLAs, role meanings, reward amounts). The owner is a beginner developer: explain changes in plain language and give steps one at a time.
* User-visible text never uses the word 'explainer'. The feature is called Quick overview (its badge is Overview Watcher). Internal names still say explainer; renaming them is backlog item B13.

## 2. Backlog at a glance
| ID | Item | Priority | Size | Depends on |
|---|---|---|---|---|
| B1 | Merge `demo-explainer` to `main` and check production | P0 | S | none |
| B2 | "+25 XP" reward animation and live XP in the header | P0 | S | B1 |
| B3 | Load sample activity, rehearse the demo, fix what the rehearsal finds | P0 | M | B1 |
| B4 | Quick overviews for **every** course (generate, review, publish) | P1 | L | B1 |
| B5 | Real-browser QA (Playwright, screenshots, Lighthouse) | P1 | M | B1 |
| B6 | Android app | P1 | L | B1, B5 |
| B7 | Production environment | P1 | M | B1 |
| B8 | Email that really sends | P1 | S | none |
| B9 | Security and clean-up | P2 | M | none |
| B10 | CI hardening | P2 | M | none |
| B11 | Documentation refresh | P2 | S | none |
| B12 | Decisions to confirm | P2 | S | owner |
| B13 | Rename internal "explainer" code names to "overview" (optional) | P2 | M | none |

## 3. Details

### B1. Merge `demo-explainer` to `main` (P0)
Open a pull request from `demo-explainer` into `main`, check CI is green, merge, and wait for the production deployment. Then check on the live site: login, a course page, Live sessions, My team, Admin > Workflows. Migration 0011 and the demo content are already in the database, so nothing else is needed.
**Done when:** the live site shows the quick overview on the Data Privacy course.

### B2. Reward animation (P0)
When `explainer_save` returns `rewarded: true`, show a large "+25 XP" animation in the middle of the quick overview panel (with the badge name), about 4 seconds, announced to screen readers (`role="status"`), a still banner when "Reduce motion" is on. Update the XP/level pill in the top bar immediately without a reload (a small shared store or an event the shell listens to). Keep the existing small toast as a backup. Fire at 90% watched (current server rule); make the threshold a single constant if the owner later wants "at the very end".
Code: `src/components/explainer-host.tsx`, the shell in `src/components/shell.tsx`.
**Done when:** with `npm run db:demo -- reset`, Arjun watches the quick overview and sees the animation and the header update with no reload. Add a unit test for the pure formatting/decision logic.

### B3. Sample activity and rehearsal (P0)
Run `npm run db:demo -- activity`, then walk through `Elevate_LMS_Demo_Runsheet.docx` as the owner would. File every problem found as its own item. Check especially: the Compete page for Arjun, Rohit's Assign button, the session Join window, the Workflow Test run, certificate public verification.
**Done when:** the run-sheet's rehearsal checklist is all ticked and `reset` returns the demo to a clean start.

### B4. Quick overviews for every course (P1)
The owner's decision: every course gets a quick overview like the Data Privacy one, and **the wording must be reviewed by a person before learners see it**.
* **Source:** the course's published scenes and sources (page or scene references). Generated captions cite them.
* **Generation:** with the AI connector (rules: 6 to 8 scenes following the source order, 2 to 4 caption lines each, 8 to 25 words per line, plain words, never add a fact, rule or number that is not in the source, a visible placeholder for anything the source leaves out). A deterministic offline fallback when no AI key is set (lower quality, flagged).
* **Automatic checks before a human sees it:** the existing `ExplainerSchema`, the layout audit (`auditLayout`), and a faithfulness check (every number, percentage, currency amount and capitalised term in a caption must appear in the source text).
* **Review and publish:** a "Quick overview" tab in the course editor: generate, edit captions and the visual spec in a form, preview with the real player, then status `draft` > `in review` > `approved`. Only `approved` quick overviews show to learners (add a `status` column; today there is only `enabled`). Consider reusing the approval workflow engine with a new entity type.
* **Staleness:** when a course gets a new published version, mark its quick overview "may be out of date".
* **Bulk:** an admin action "Generate drafts for all courses without a quick overview".
* **Per course:** reward XP and badge settings (defaults 25 XP, `explainer_watcher`).
**Done when:** a course author can create, edit, preview, get approval for and publish a quick overview for any course without a developer, and the SCORM downloads still work (`/api/scorm/explainer/[moduleId]`).

### B5. Real-browser QA (P1)
Add Playwright (CI on Linux). Cover: the quick overview on every scene (final-frame screenshot per scene, no clipped text or overlaps, replacing the estimated layout audit), keyboard control, reduced-motion slide mode, resume after reload, completion and reward once. Screenshots of the player, the editor and the workflow editor at 360x640, 894x521 and 1440x900. Lighthouse accessibility score of 95 or more on the main learner and admin pages. Validate both SCORM packages in SCORM Cloud (1.2 and 2004) and check the manifests against the schemas.
**Done when:** these run in CI, and the earlier acceptance criteria of the "full-screen player and editor" change are demonstrated with before/after screenshots.

### B6. Android app (P1)
The `mobile/` folder is a Capacitor shell that loads the deployed site. Build a signed APK in CI (a GitHub Actions workflow exists), set the app URL per environment, add push (FCM, project and `google-services.json` from the owner), offline screen, safe areas, and deep links. Test the quick overview in the WebView (autoplay, `speechSynthesis` availability, scrubbing by touch, SCORM host messaging). Keep the Play Store release for later.
**Done when:** an installable APK signs in, plays a course and the quick overview, receives a test push, and shows the offline screen without a network.

### B7. Production environment (P1)
A second Supabase project on a paid plan (backups, no pausing) in Mumbai; Vercel Pro; separate variables for Production and Preview; a unique `CRON_SECRET` per environment; `pg_cron` jobs for dispatch and competitions; migrations applied through CI or a baseline-then-push so history is recorded; first admin with `npm run db:admin` (never the demo seed); `NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS=false`; custom domain only when the owner is ready (then update Supabase Site URL and redirect URLs and `NEXT_PUBLIC_SITE_URL`). Keep `elevate-staging` as staging.
**Done when:** the go-live checklist in `DEPLOY.md` section 7 passes on production.

### B8. Email (P1)
Supabase: Authentication > SMTP with a company mailbox so invitations and password resets reach real addresses (the built-in sender is for testing and heavily limited). App: the email connector in Admin > Connectors with a Test that delivers. No DNS or new domain is needed if the company mailbox supports SMTP.
**Done when:** a real invitation and a password reset arrive from the company address, and notification templates can be test-sent.

### B9. Security and clean-up (P2)
Review `npm audit --omit=dev` (13 reported, 4 critical); fix what runs in production. Branch protection on `main` (pull request and CI required). Rotate the Supabase secret key and `CRON_SECRET` if either was ever shown. Remove the shared demo password and the `@elevatelms.com` accounts before real users arrive. Keep the quick overview reward server-side (it is client-reported flags, so it suits a gamification reward, not an assessment).

### B10. CI hardening (P2)
Run the integration tests (`tests/integration`, including `sessions` and `explainer`) in CI against a local Supabase. Add an ESLint config (the repo has none, so `next build` skips linting). Cache Playwright browsers. Make Preview deployments use a staging-only database once production exists.

### B11. Documentation refresh (P2)
`DEPLOY.md` and `.env.example`: describe the new publishable and secret keys. `supabase/optional_pg_cron.sql`: schedule only dispatch and competitions (it also schedules reminders, which Vercel already runs, so reminders would be duplicated) and use a 60-second timeout. `CHANGING.md`: add the migration-history note from section 0 and the cloud-session workflow.

### B12. Decisions to confirm with the owner (P2)
* Add user: required fields are Email, Full name, Unit, Role.
* Live sessions: phone optional; registration allowed until the session ends; cancelling a registration allowed until it starts.
* Workflow Save is blocked only when Available is on and checks fail.
* Certificate file limit is 4 MB.
* Brand: dark-mode accent `#78899A` instead of the guideline's `#738695` (the guideline value is 4.4:1 on dark panels). The Charcoal navigation bar from the guidelines is not applied yet.
* Existing tenants keep their saved fonts and colours until changed in Admin > Branding.
* Quick overview reward threshold (90% now) and whether the XP amount should be per course.

### B13. Rename internal "explainer" code names to "overview" (optional, P2)
Today only the text people can see says "Quick overview"; the code still says "explainer". Renaming the internals is optional and needs a **new** migration (never edit an applied one), so do it only if the owner wants it. It would cover:
* tables `module_explainers` and `explainer_progress`
* the database function `explainer_save`
* the routes `/api/explainer` and `/api/scorm/explainer`
* the folder `src/lib/explainer`
* the component `explainer-host`
* the badge key `explainer_watcher`
**Done when:** no internal name says "explainer", the migration is applied to staging first, and `npm run verify` and the integration tests pass.

## 4. Known untested or open (from earlier work)
Never run in a real browser by me: the full-screen player, the studio editor, the workflow editor, dropdowns, drag and drop, the certificate upload. The Application Control policy on the owner's PC also blocks local test runs, so rely on CI. The seed script (`npm run db:seed`) refuses to run when real users exist; never use it on production.
