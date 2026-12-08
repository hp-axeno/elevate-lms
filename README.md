# Elevate LMS — Learning, Engagement & Competitive Excellence Platform

A multi-tenant, white-label learning platform: **one Next.js web app on Vercel**, a **Capacitor Android app** that wraps it, and **Supabase** (Postgres, Auth, Storage, Realtime) behind both. It ships with a fully seeded **JLR India** sample tenant built from the BRD (*JLR Learning, Engagement & Competitive Excellence Platform, v0.1*).

```
Learn. Apply. Challenge. Compete. Excel.
```

---

## 1. What's in the box

| Area | What it does | Where |
|---|---|---|
| **Learner experience** | Mandatory-first home, learning paths → catalogues → modules, resume anywhere, animated scene player, gamified quiz (8 question types, timer, combos, instant feedback, confetti), refresher + retry, certificates, transcript, skills, preferences | `src/app/(app)/home`, `learn`, `me` |
| **Gamification** | XP ledger, levels, data-driven badges, streaks, daily XP cap, leaderboards (period × individual/dealership × brand, normalised by headcount) | SQL `0003`, `0004`, `/admin/gamification` |
| **WYSIWYG template designer** | Design the quiz look & feel (theme, timer, combos, animations, celebration) with a live, playable preview; per-module template override | `/admin/gamification` |
| **Competitions** | 1:1 duels (blind, server-graded, anti-abuse limits), team / dealership / regional / open contests, live standings, auto start/close, recognition, void | `/compete`, `/compete/manage` |
| **Peer community** | Threaded comments per module, @mentions, helpful votes (XP), pin / answered, report, hide/restore, suspensions, banned words | module page, `/admin/moderation` |
| **Manager views** | Team table across every direct + indirect report (incl. dotted-line), compliance, at-risk filter, assign module/catalogue/path to people or whole units with due date + mandatory flag, individual drill-down (access is audited), CSV export | `/team`, `/insights` |
| **Mandatory training** | Reminders and escalations exactly as BRD §7.1 (configurable per policy), all linked managers + next level up, weekly digests, stop on completion, unmutable | SQL `run_reminders`, `/admin/settings` |
| **Authoring studio** | Course editor with 16 scene types (incl. interactive flip cards, accordions, process steps, timelines, image hotspots, knowledge checks, scenarios) and live preview, AI touch-ups, quiz editor for 8 question types, per-course gamification (quiz template, bonus XP, completion badge, points and time per question), versions (immutable once submitted) with restore, catalogue and learning-path editors, one-course-many-catalogues, scheduling, SCORM 1.2 / 2004 export per version | `/studio` |
| **Native SCORM player** | Import any SCORM 1.2 or 2004 (2nd–4th ed.) zip (Storyline, Rise, Captivate, iSpring…). Files are served same-origin behind an access check; the player implements the full run-time API (`API` / `API_1484_11`: data model, `_count` / `_children`, error codes, session/total time, resume, multi-SCO navigation, mastery score) and records completion, pass/fail, score, bookmark and question-level interactions into reports, XP, badges and certificates | `/studio` › Import SCORM, `src/lib/scorm/lms-api.ts` |
| **AI document → course** | Upload PDF / Word / PowerPoint / text → choose length (short / standard / in depth), interactivity and question formats → animated, interactive scenes + quiz (incl. match and ordering) with explanations, every fact linked to its source passage → gamified → draft for review → SCORM 1.2 / 2004 | `/studio/ai`, `src/lib/ai` |
| **Workflow engine** | Drag-and-drop designer (approval, condition, notify, action, parallel split/join, end), validation, simulation, versioned definitions, several workflows per item type with a default. Any item can be sent for review with a chosen workflow: courses, catalogues, learning paths, certificate, notification and gamification templates, competitions, announcements. Runtime with role/user/manager approvers, any/all rules, segregation of duties, comments, withdraw, escalation when no approver exists | `/admin/workflows`, `/approvals`, `src/lib/workflow` |
| **Notification templates** | Per event and per channel (email, SMS, WhatsApp, push) wording with `{{variables}}`, live previews, test sends, approval workflow; the approved copy keeps sending while edits are reviewed. Learners manage channels and WhatsApp consent | `/admin/notifications`, `/me` |
| **Certificate templates** | Design a certificate (text, colours, signatories, seal, logo) or upload your own PDF / PNG / JPG and place merge fields; PDF generated on demand; approval workflow; public verification page per certificate number | `/admin/certificates`, `/me/certificates`, `/certificate/verify/…` |
| **Global search** | Ctrl/⌘ + K from any page: courses, catalogues, paths, sessions, competitions, job aids, people, plus features, settings and configuration, all filtered by the viewer's access | header |
| **RBAC & hierarchy** | Any-depth hierarchy (closure table), effective-dated moves, multi-manager linkage, custom roles from a fixed permission list, scoped role grants | `/admin/hierarchy`, `/admin/roles`, `/admin/users` |
| **White-label branding** | Every colour token (light + dark), logos, favicon, sign-in image, fonts (any CSS font URL), heading style, radius, motion level, terminology, custom CSS; live preview + WCAG AA contrast checks; applied to web, Android and SCORM exports | `/admin/branding` |
| **Connectors** | Email (Resend, SendGrid, SMTP), SMS (Twilio, MSG91 with DLT templates), WhatsApp (Meta Cloud API, Twilio), push (Firebase FCM v1), Slack, Microsoft Teams, signed webhooks, xAPI LRS, HRIS/REST user sync, inbound SCIM 2.0 (Entra ID / Okta), AI providers (Anthropic, OpenAI, Azure OpenAI). Write-only secrets, test buttons, event subscriptions, run history | `/admin/connectors`, `src/lib/connectors` |
| **Audit** | Immutable trail on ~40 tables with before/after diffs, actor, IP, client; explicit events (login, export, AI generation, approvals, individual-record views); filter UI, detail diff, CSV export, retention purge (≥365 days, itself audited) | `/admin/audit` |
| **More (Adobe LM parity)** | Live/virtual sessions with capacity, wait-list, attendance; certifications with expiry; skills; job aids; targeted announcements; learning plans (auto-enrolment rules); module ratings; explainable recommendations | various |

### Coverage of the Adobe Learning Manager feature list

| Adobe LM feature | Status |
|---|---|
| Recommendations, learning paths, learning plans, personalised home, admin-recommended | ✅ (recommendations are explainable scoring on role, brand, history, weak topics, popularity — not an ML model) |
| Blended learning: sessions, setup, reporting | ✅ classroom & virtual sessions; ⚠️ web-conferencing is a meeting link, not a Zoom/Teams API integration |
| Gamification, social learning, micro-learning, push & alerts, mobile app, Teams integration | ✅ (Android only; Teams via webhook) |
| User & content management, certifications, skill matrix, LCMS (versions, assets), analytics, xAPI | ✅ (xAPI is outbound to an LRS) |
| Workday-style integration | ✅ generic HRIS/REST sync + SCIM (no Workday-specific connector) |
| Multi-tenant architecture, security | ✅ tenant isolation enforced in the database |
| Nested learning paths | ⚠️ paths contain catalogues; paths inside paths are not supported |
| Global search (content, people, features, settings) | ✅ keyword search with access filtering; ⚠️ not semantic / vector search |
| Peer-recommended widget, calendar widget, admin AI assistant | ❌ not built |
| Third-party SCORM content | ✅ import and native player for SCORM 1.2 and 2004 |
| Salesforce, AEM, Marketo, Adobe Commerce, content marketplace | ❌ not built (the webhook connector can feed them) |
| SSO, non-logged-in experience, per-tenant custom domain | ❌ SSO is out of scope per BRD §2.3 (Supabase Auth supports SAML/OIDC if you enable it later) |

---

## 2. Architecture

```
 Android (Capacitor shell) ─┐            ┌── Vercel cron: reminders (daily), dispatch (10 min), competitions (5 min)
                            ├─ Next.js 15 on Vercel (App Router, server components, route handlers)
 Browser (responsive web) ──┘        │  user JWT                      │  service key (only after a permission check)
                                     ▼                                ▼
                    Supabase: Postgres (RLS on every table) · Auth · Storage · Realtime
```

**Security is enforced in Postgres, not the UI.** Everything a client can do goes through Row Level Security policies or `SECURITY DEFINER` functions with explicit checks. The UI hides what you can't do; the database refuses it anyway.

* **Visibility** has one source of truth: `visible_user_ids_for(viewer)` = self ∪ everyone reporting to you through *any* manager link, recursively ∪ everyone in the unit subtrees your roles are scoped to ∪ (built-in org-wide roles only) the tenant.
* **Permission ceiling:** custom roles can never get org-wide scope or administrator-only permissions (trigger-enforced). Nobody can grant a permission or assign a role carrying permissions they don't hold. Built-in roles and the last administrator can't be removed.
* **Guards tell client writes from platform code** by the executing role, so XP, levels, streaks, grading and completions can only change through server functions.
* **Answer keys never reach the browser** before an answer is locked in. Grading, XP and completion are server-side; resubmission is rejected.
* **Secrets** (connector keys, SCIM tokens) live in a table with no client policies at all.
* **Audit rows** can't be updated or deleted by anyone, including the service role, except through the audited retention purge.

Source layout:

```
supabase/migrations/   0001 tenancy+RBAC · 0002 content · 0003 learning+gamification · 0004 engagement
                       0005 workflow+audit+connectors · 0006 RLS · 0007 reporting & service helpers
src/lib/               branding, session/permissions, ai/ (extract, generate, provider, job), scorm/,
                       workflow/ (pure engine + DB runtime), connectors/ (registry + dispatch), users/import
src/app/(app)/         learner, manager, studio, approvals, admin console
src/app/api/           ai, scorm, workflow, admin (users, import, connectors, audit), cron, scim/v2
mobile/                Capacitor Android project (env-driven config, offline screen)
scripts/seed.ts        JLR India sample tenant (Annex A catalogues, sample accounts, hierarchy, activity, templates, workflows)
tests/                 unit (engines), integration (security + workflow against a real Supabase stack)
```

---

## 3. Deploy

### 3.1 Supabase
1. Create a project (region **ap-south-1 Mumbai** fits NF-6 data residency).
2. Apply the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push`. Or paste each file in `supabase/migrations/` into the SQL editor, in order.
3. **Auth → URL configuration:** set Site URL to your Vercel URL and add `https://<app>/auth/callback` to redirect URLs. Keep email/password enabled.
4. **Auth → SMTP:** configure your sender so invitations and password resets come from your domain.
5. Storage buckets (`branding`, `content`, `sources`, `avatars`) and their policies are created by migration 0006.

### 3.2 Vercel
1. Import the repo and choose the Next.js preset.
2. Set the environment variables from `.env.example`:
   * `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only)
   * `NEXT_PUBLIC_SITE_URL` (your public address, e.g. `https://learn.elevatelms.com`; used for canonical URLs, the sitemap, email links and certificate verification), `NEXT_PUBLIC_DEFAULT_ORG_SLUG=jlr-india`, `CRON_SECRET` (any long random string)
   * Optional: `NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS=true` shows quick sign-in buttons for the seeded sample accounts. Leave it off in production.
3. Deploy. `vercel.json` registers the crons and pins the Mumbai region.
   * **Vercel Hobby only runs crons daily.** On Hobby, use `supabase/optional_pg_cron.sql` to drive the 5- and 10-minute jobs from Supabase instead.
4. Load the sample tenant (optional) from your machine:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… SEED_PASSWORD=… npm run db:seed
   ```
   All sample accounts use the password you pass as `SEED_PASSWORD` (there is no built-in default, and the seed stops if it is missing). To use the quick sign-in buttons on a demo site, set `NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS=true` and `NEXT_PUBLIC_SAMPLE_PASSWORD` to the same value. The integration tests read the password from `DEMO_PASSWORD`. Change or remove the sample accounts before real use.

**Addresses.** Learning content has readable, permanent addresses: `/learn/courses/the-art-of-the-luxury-handover`, `/learn/catalogues/product-knowledge`, `/learn/paths/sales-consultant-essentials`. Slugs are generated per organisation, can be edited by authors, and stay stable when a title changes. Old `/learn/module/<id>` links redirect. `robots.txt` and `sitemap.xml` are generated.

### 3.3 New tenant (selling to another organisation)
```sql
insert into organizations (name, slug) values ('Acme Corp', 'acme');   -- built-in roles, levels and branding are provisioned automatically
```
Then invite the first user with `user_metadata = {"org_slug":"acme"}` and grant them the `admin` role. Everything else is done in the Admin console: branding, hierarchy, roles, users, connectors, workflows and gamification.

### 3.4 Android app (APK)
The app is a Capacitor shell that loads your Vercel deployment, so web and Android always ship the same features and the same server-side security (NF-29/30). Native features: FCM push with deep links, a notification channel, haptics, back-button handling, an offline screen and banner, and the splash screen.

```bash
cd mobile && npm ci
ELEVATE_APP_URL=https://<your-app>.vercel.app ELEVATE_APP_NAME="JLR Excellence" npm run sync
npm run open          # opens Android Studio → Build APK
```
The Quick overview voice-over in the app uses the phone's own text-to-speech (Capacitor plugin `@capacitor-community/text-to-speech`), so an APK built before that plugin was added shows the sound button greyed out; rebuild the APK to get the voice.

Or run the **Android APK** GitHub Action (`.github/workflows/android.yml`) with your URL. It builds debug and release APKs and signs the release if you add the keystore secrets. For push notifications, add `google-services.json` (secret `GOOGLE_SERVICES_JSON`) and configure the **Firebase Cloud Messaging** connector with a service-account JSON.

---

## 4. Sample accounts (seeded)

| Persona | Email | Shows |
|---|---|---|
| Arjun — Sales Consultant | arjun@elevatelms.com | learner home, overdue mandatory, pending duel, resume |
| Kavya — Client Experience | kavya@elevatelms.com | learner, community posts |
| Meera — Service Advisor | meera@elevatelms.com | low engagement → escalations to Karan & Anand |
| Rohit — Sales Manager | rohit@elevatelms.com | team view; also a *dotted-line* report of Sunita |
| Anand — Dealer Principal | anand@elevatelms.com | whole dealership subtree |
| Sunita — Regional Manager | sunita@elevatelms.com | North region, live dealership cup |
| Vikram — National Head | vikram@elevatelms.com | everyone, national insights |
| Priya / Neha — Course Authors | priya@ / neha@elevatelms.com | studio, AI builder, peer review |
| Anita — Brand & Training Lead | anita@elevatelms.com | approvals, aggregate analytics, audit |
| Sanjay — Platform Admin | sanjay@elevatelms.com | full admin console |

Three long, interactive sample courses show every scene type and question format: **The Art of the Luxury Handover**, **Electrified Powertrains Explained** and **Data Privacy and Information Security**.

Suggested pitch run (about 10 minutes): Priya uploads a brochure in **AI course builder** (timer runs) → reviews scenes and quiz with source links → submits → Neha peer-reviews → Anita approves → it is published → Arjun takes it and earns XP and a badge → challenges Kavya → Rohit sees it on **My team** → Sanjay rebrands the tenant live in **Branding** and shows the **Audit log**.

---

## 5. Testing

```bash
npm run typecheck            # strict TypeScript, whole app
npm test                     # 42 unit tests: workflow engine, PDF/DOCX/PPTX extraction, course generation,
                             #   SCORM 1.2/2004 packaging, the native player's run-time API and manifest parser,
                             #   branding, CSV, xAPI
npm run test:integration     # 31 tests against a real Supabase stack (seeded): every persona's visibility,
                             #   privilege-escalation attempts, answer-key secrecy, quiz grading & SCORM data,
                             #   duels, leaderboards, moderation, audit immutability, tenant isolation,
                             #   workflow runtime incl. segregation of duties and no-approver escalation,
                             #   template approvals, publish guards, slugs, global search, SCORM run-time, certificates
npx tsx tests/audit-embeds.ts  # checks every embedded Supabase select in the code against the live schema
```
Integration tests need a seeded database: `supabase start`, apply the migrations, run `npm run db:seed`, and put the local keys in `.env.local`.

---

## 6. Known limits and decisions to confirm (from BRD §15)

* **AI provider:** without a configured Anthropic, OpenAI or Azure OpenAI connector, a built-in offline generator produces the draft (grounded, cited, but plainer). Data-residency and no-training terms depend on the provider you choose (Q-8, AC-11).
* **English only** at launch. Terminology is configurable, but full UI translation isn't implemented (NF-24).
* **Recommendations** are explainable heuristics, not a trained model.
* **Authors see aggregates only** by default (Q-6): the `author` role has `reports.aggregate`, not `reports.view`. Change it in Roles if JLR decides otherwise.
* **Cross-dealership name visibility** is set per competition (Q-4).
* **SCORM packages** are stored in the database by default, which suits packages up to a few hundred MB. Very large video-heavy packages are better hosted as video scenes.
* **WhatsApp** messages outside the 24-hour window need a Meta-approved template: put its name (or Twilio Content SID) on the notification template.
* **iOS** is out of scope. Capacitor can add it later (`npx cap add ios`).
* The sample courses are illustrative training content written for this platform, not official JLR material. Replace the compliance courses with the approved sources (Q-18 to Q-21). The default logo is a wordmark (BR-6); upload the official files in Branding.
