# Demo content kit

Adds courses, quizzes, badges, catalogues, paths, workflows, certificates, a competition, sessions, announcements and the animated quick overview to the JLR India organisation, without touching users. Optional, clearly labelled sample activity for the `@elevatelms.com` demo accounts.

In Command Prompt, in the project folder:
```
set "NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co"
set "SUPABASE_SERVICE_ROLE_KEY=<secret key>"
set "CONFIRM_HOST=<project>.supabase.co"
npm run db:demo -- plan        (shows what is missing; changes nothing)
npm run db:demo -- add         (adds what is missing; safe to repeat; moves old sessions and competitions to the future)
npm run db:demo -- activity    (sample activity; refuses if the demo users already have some, unless FORCE=1)
npm run db:demo -- reset       (removes ALL activity of the demo accounts and refreshes dates; content, units and users are kept)
```
Prerequisites: migrations 0009 to 0011 applied, the units and roles script run, and the demo users imported. See `Elevate_LMS_Demo_Runsheet.docx` for the demo itself.
