# Elevate LMS

## Project overview
Elevate LMS (by Axeno) is a multi-tenant, white-label learning platform: one Next.js web app deployed on Vercel, a Capacitor Android shell that loads the deployed site, and Supabase (Postgres, Auth, Storage, Realtime) behind both. See `README.md` for the full feature list and `BACKLOG.md` for where things stand and what to build next.

### Main folders
* `src/app/`: Next.js pages and API routes (learner pages, studio, admin, `/api/*` including the cron endpoints).
* `src/components/`: shared UI (`ui.tsx` has the shared `Modal`, `Select`, `Menu`, `Field`, `Tabs`), the app shell, quiz and SCORM players, and `explainer-host.tsx`.
* `src/lib/`: pure logic and server helpers (branding, gamification, workflow, SCORM, AI, explainer, Supabase clients). Unit-tested.
* `supabase/migrations/`: numbered SQL migrations (0001 to 0012 so far).
* `scripts/`: command-line scripts (`create-admin.ts`, `demo-content.ts`, seed scripts).
* `tests/`: `unit/` (Vitest, no database), `integration/` (needs Supabase), `ci/`, `fixtures/`.
* `mobile/`: the Capacitor Android shell.
* `docs/`: extra documentation (demo notes, explainer plan, deploy notes, screenshots).

### Commands
* `npm run verify`: runs typecheck, then test, then build. Run this before every push.
* `npm run typecheck`: TypeScript check only (`tsc --noEmit`).
* `npm test`: unit tests only (`vitest run tests/unit`).
* `npm run build`: production build (`next build`).
* `npm run db:admin`: create the first admin account on a real project (`scripts/create-admin.ts`; needs `CONFIRM_HOST`).
* `npm run db:demo`: manage the demo content kit (`scripts/demo-content.ts`), with `-- add`, `-- activity` or `-- reset`; needs `CONFIRM_HOST`.

## Working rules
* Never push to `main`. Work on a branch, open a pull request, wait for the **CI** check (type check, unit tests, all migrations on a clean Postgres 17, production build) and the Vercel preview, then merge.
* Run `npm run verify` before every push. The owner's Windows PC blocks native tools (Rollup, libcurl, the Supabase CLI), so verification happens in cloud sessions and CI, not on that PC.
* Database changes are always a **new** file in `supabase/migrations/` with a higher number (next is `20261201000013_…`). Never edit an applied migration. Prefer additive changes. Remember the history note in section 0.
* No secrets in the repo, in chat or in logs: `.env*` is ignored. Scripts that change a real project need `CONFIRM_HOST` (see `scripts/create-admin.ts`, `scripts/demo-content.ts`).
* Pure logic goes in `src/lib/…` with unit tests (Vitest, `tests/unit`). Tests that need Supabase go in `tests/integration`. The browser-only player code is `src/lib/explainer/runtime.ts` (plain JS in a string, tested by running it in a sandbox).
* UI follows the JLR brand guidelines: tokens in `src/lib/branding.ts`, Jost and Hanken Grotesk, outlined status chips, 3 px radius, WCAG 2.1 AA. Use the shared `Modal`, `Select`, `Menu`, `Field` and `Tabs` in `src/components/ui.tsx`; do not add native `<select>` or bespoke dialogs.
* Say what was **not** tested. Anything that needs a real browser, the real database, an LMS or a phone must be listed as untested in the pull request.
* Ask before encoding business rules (workflow SLAs, role meanings, reward amounts). The owner is a beginner developer: explain changes in plain language and give steps one at a time.
* User-visible text never uses the word 'explainer'. The feature is called Quick overview (its badge is Overview Watcher). Internal names still say explainer; renaming them is backlog item B13.
