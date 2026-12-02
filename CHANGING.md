# Making changes safely

## What kind of change is it?
| You want to change... | Where | Needs a deploy? |
|---|---|---|
| Courses, catalogues, paths, certificates, announcements, workflows, notification wording | The app: **Studio** and **Admin console** | No. Live immediately (workflows and some content go through review) |
| People, roles, units, branding, connectors, settings | **Admin console** | No |
| How the app looks or behaves | The code | Yes, via GitHub (below) |
| The database structure (new fields or tables) | A new **migration file** + the code | Yes, migration first |
| Keys, addresses, switches (environment variables) | **Vercel > Settings > Environment Variables** | Yes: redeploy after changing |

## The normal loop for a code change
1. **Branch.** In GitHub Desktop: *Current branch > New branch*, from `staging` (for example `feature/session-reminders`).
2. **Change and run it locally.** `start-elevate.bat` (local database), try it by hand, then `npm run verify` (type check, tests, build).
3. **Commit and push.** Write a one-line summary, *Commit*, then *Push origin*.
4. **Open a pull request** into `staging` (GitHub Desktop offers a button). The checklist in the template reminds you what to confirm.
5. **Wait for CI to go green.** Vercel adds a **preview link** to the pull request. Open it and test with staging data.
6. **Merge into `staging`**, check the staging site once more.
7. **Release:** open a pull request from `staging` into `main`. When CI is green and the preview looks right, **merge**. Vercel deploys production automatically (about two minutes).
8. Run through the relevant lines of the go-live checklist in `DEPLOY.md`.

**Hotfix** (something is broken in production): branch from `main`, make the smallest possible fix, pull request into `main`, check the preview, merge. Then merge `main` back into `staging`.

## Database changes (the one risky part)
* Add a **new** file in `supabase/migrations/` with a higher number, for example `20261215000011_add_session_reminders.sql`. **Never edit a migration that has already been applied anywhere.**
* Prefer **additive** changes (new column with a default, new table). Avoid renaming or dropping in the same release as the code that stops using them.
* Test locally: `npx supabase db reset` (rebuilds the local database from all migrations).
* Apply to **staging** first (`npx supabase link` to staging, check `npx supabase projects list`, then `npx supabase db push`). Test on the preview link.
* Apply to **production** *before* merging the code that needs it, again checking which project is linked.
* Before a risky migration, take a backup (Supabase > Database > Backups, plan permitting).
* Databases do not roll back automatically. If a migration was wrong, write a new migration that fixes it forward.

## Rolling back a bad release
Vercel > **Deployments**: open the last good production deployment and choose **Promote to Production** (instant rollback of the website). Then fix forward in a branch. If a database change was involved, see above.

## Asking Claude for changes
Describe the change in plain language, say which screen and which role, what you expect to see, and any rules. I will return changed files or a patch. To use it: extract over the project folder, then GitHub Desktop shows exactly which files changed. Review them, commit on a branch and follow the loop above. Please paste any error messages exactly.

## Good habits
* Never commit keys or `.env` files. If a key is ever exposed, rotate it in Supabase straight away.
* Keep staging and production on the same migration number.
* One purpose per pull request; small changes are easy to check and easy to undo.
* Run `npm run verify` before every push.
