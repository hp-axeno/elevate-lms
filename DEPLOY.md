# Deploying Elevate LMS (GitHub, Supabase, Vercel)

```
Your PC  ->  GitHub (private repo)  ->  Vercel (builds and hosts the website)  ->  Supabase (database, sign-in, files)
```
Two environments, kept strictly apart:

| | Branch | Vercel | Supabase project | Data |
|---|---|---|---|---|
| **Staging** | `staging` and any feature branch | Preview deployment | `elevate-staging` | Demo/test data is fine |
| **Production** | `main` | Production deployment | `elevate-prod` | Real people only. **Never run the demo seed here.** |

Allow 2 to 3 hours the first time. Do the steps in order and tick them off.

## 0. What you need
- A GitHub account, a Vercel account, a Supabase account (use your company ones if you have them).
- An email sender for invitations and password resets (Resend, SendGrid or your own SMTP).
- Node 20.6+ and Docker Desktop on your PC (already set up).
- A password manager to keep the two database passwords and the service keys. **Never paste keys into chat, email or the code.**

## 1. Check the app builds on your PC
In Command Prompt, in the project folder:
```cmd
npm install
npm run verify
```
`verify` runs the type check, the unit tests and a production build. Fix anything red before going further. (GitHub runs the same checks for you in step 2.)

## 2. Put the code on GitHub
1. Install **GitHub Desktop** and sign in.
2. **File > Add local repository** and choose the folder that contains `package.json` (for example `C:\dev\elevate-lms-1\elevate-lms`). If it offers to create a repository, accept.
3. Before the first commit, look at the list of changed files. It must **not** contain `node_modules`, `.next`, `.env.local` or `supabase/.temp`. (The `.gitignore` in this folder excludes them. If you see them, stop and ask.)
4. Commit with the message "Initial commit", then **Publish repository**. Tick **Keep this code private**.
5. On github.com open the repo, click **Actions**, and wait for the **CI** run to finish. It must be green: type check, tests, "migrations apply cleanly", build. If it is red, open it and send me the log.
6. Create the staging branch: in GitHub Desktop **Branch > New branch** named `staging`, then **Publish branch**.
7. Protect `main`: GitHub > Settings > Branches > Add rule for `main`: require a pull request and require the **CI** check to pass.

## 3. Create the two Supabase projects
Create **`elevate-staging`** and **`elevate-prod`**, both in region **Mumbai (ap-south-1)**. For each:
1. Choose a strong database password and store it in your password manager.
2. **Project Settings > API**: note the **Project URL**, the **anon key** and the **service_role key** (secret).
3. Apply the database schema (pick one):
   * **Command line.** In Command Prompt in the project folder:
     ```cmd
     npx supabase login
     npx supabase link --project-ref <the project ref, the part before .supabase.co>
     npx supabase projects list
     npx supabase db push
     ```
     Run `projects list` first and check that the **linked** project (the marked row) is the one you intend. Then answer `Y` to `db push`.
   * **Browser.** Supabase > SQL editor: paste the files in `supabase/migrations/` one by one, in numeric order (0001 ... 0010), and run each.
4. **Authentication > URL Configuration**
   * *Production:* Site URL = your production address; Redirect URLs = `https://<your-domain>/**`.
   * *Staging:* Site URL = your staging address; Redirect URLs = `https://<staging-address>/**` and the preview wildcard `https://*-<your-vercel-team>.vercel.app/**`.
5. **Authentication > Providers > Email**: keep email and password enabled.
6. **Authentication > SMTP Settings**: enter your email sender so invitations and resets come from your domain. (Supabase's built-in sender is only for testing and is heavily rate limited.)
7. Storage buckets (`branding`, `content`, `sources`, `avatars`) are created by the migrations.

## 4. Create the Vercel project
1. Vercel > **Add New > Project > Import** your GitHub repo. Framework preset: **Next.js**. Leave the build settings as they are.
2. Add **Environment Variables** before the first deploy. Add each one twice, once for **Production** and once for **Preview**, with the matching Supabase project:

| Name | Production | Preview (staging) |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | prod project URL | staging project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | prod anon key | staging anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | prod service key | staging service key |
| `NEXT_PUBLIC_SITE_URL` | `https://<your production address>` | the stable staging address (see note) |
| `NEXT_PUBLIC_DEFAULT_ORG_SLUG` | `jlr-india` | `jlr-india` |
| `CRON_SECRET` | a long random string (different per environment) | another long random string |
| `NEXT_PUBLIC_SHOW_SAMPLE_ACCOUNTS` | `false` | `true` is fine on staging |

   *Staging address:* each Preview deployment has its own address. For a stable one, add the Preview variables with **"Select a custom Preview branch" = `staging`** and use the branch address Vercel shows (`<project>-git-staging-<team>.vercel.app`).
   Variables starting `NEXT_PUBLIC_` are fixed at build time: after changing one, redeploy.
3. Click **Deploy**. When it finishes, open the address.
4. If the build fails on **cron schedules**, see section 5. If it fails on **regions** (`bom1`), tell me the message.

## 5. Scheduled jobs (pick one)
The app has three background jobs: reminders (daily), notification dispatch (every 10 minutes) and competitions (every 5 minutes).

* **Option A: Vercel Pro.** Keep `vercel.json` as it is. Vercel calls the jobs and sends `CRON_SECRET` automatically.
* **Option B: free Hobby plan.** Vercel Hobby only allows daily jobs, so the 5- and 10-minute schedules in `vercel.json` are not accepted there.
  1. Replace the contents of `vercel.json` with `docs/deploy/vercel.hobby.json` (keeps only the daily reminders job). Commit and push.
  2. In Supabase (each project) > **Database > Extensions**, enable **pg_cron** and **pg_net**.
  3. Open `supabase/optional_pg_cron.sql`, replace the address and the secret with that environment's site address and `CRON_SECRET`, and run it in the SQL editor. **Do not commit the edited file.**
  4. Check it ran: `select jobname, status, start_time from cron.job_run_details order by start_time desc limit 5;`

Note: Vercel Hobby is for non-commercial use. For a client project, plan for Pro.

## 6. Create the first admin (production only)
Do **not** run `npm run db:seed` against production. It loads demo people and a shared password. (The seed now refuses to run if the organisation already has real users, as a safeguard.)

In a **new** Command Prompt in the project folder, using the **production** project's values:
```cmd
set "NEXT_PUBLIC_SUPABASE_URL=https://<prod-ref>.supabase.co"
set "SUPABASE_SERVICE_ROLE_KEY=<prod service_role key>"
set "CONFIRM_HOST=<prod-ref>.supabase.co"
set "ORG_NAME=JLR India"
set "ORG_SLUG=jlr-india"
set "ADMIN_EMAIL=<your real email>"
set "ADMIN_NAME=<your name>"
set "ADMIN_PASSWORD=<a long password>"
npm run db:admin
```
`ORG_SLUG` must equal `NEXT_PUBLIC_DEFAULT_ORG_SLUG` in Vercel. Close the window afterwards (the values disappear with it). Sign in, then change the password via **Forgot password**. Staging can use the demo data: the same steps with `npm run db:seed` instead.

Then, in the Admin console: Branding, Hierarchy (create your units), Roles, Users (invite or import), Connectors (email, AI), Workflows, Notifications.

## 7. Go-live checklist (production)
- [ ] The site opens on HTTPS and shows the login page **without** sample-account buttons
- [ ] You can sign in as the admin; "Forgot password" email arrives from your domain
- [ ] Admin > Users: invite a test user; the invitation arrives and the link signs them in
- [ ] Create a unit, assign the user, open **My team**
- [ ] Studio: create a course, submit it for review, approve it, open it as a learner (full-screen player, quiz)
- [ ] Live sessions: schedule one virtual and one classroom session, register as the test user
- [ ] Admin > Certificates: upload a template; complete a course and download the certificate
- [ ] Scheduled jobs ran (Vercel > Logs, or `cron.job_run_details`)
- [ ] Delete the test user and test content
- [ ] Supabase backups are enabled for your plan, and the production service key is stored only in Vercel and your password manager
- [ ] Optional: add your custom domain in Vercel, then update the Site URL in Supabase and `NEXT_PUBLIC_SITE_URL` in Vercel, and redeploy

## 8. Troubleshooting
| Symptom | Likely cause |
|---|---|
| Login works locally, "Invalid redirect" on Vercel | Site URL / Redirect URLs in Supabase do not include the Vercel address |
| Invitation or reset emails never arrive | SMTP not configured in Supabase, or the email connector is not set in Admin > Connectors |
| Pages show errors after a deploy | A required variable is missing in that environment; check Vercel > Settings > Environment Variables, then redeploy |
| Build fails on cron | Section 5, Option B |
| Preview site hits the wrong database | The Preview variables point at production; they must be the staging project |
| `db:admin` says "admin role not found" | The migrations were not applied to that project |
