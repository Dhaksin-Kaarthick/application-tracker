# Job application tracker (online version)

Job seekers sign up, track their own applications, and get follow-up reminders by email. See [LAUNCH_PLAN.md](LAUNCH_PLAN.md) for progress.

## Run it on your computer
Needs Node.js 24 or later. Works offline: it uses a built-in database and a stand-in for Supabase sign-in.

    npm install
    npm run dev

Open http://localhost:5180. New accounts are confirmed straight away. "Continue with Google" only works on the real site.
To see the reminder emails without sending them: `curl -X POST http://localhost:5180/dev/send-reminders`

## Check it
    npm test
    npm run typecheck

## How it fits together
- `src/`: interface
- `server/`: API, CV reading, matching, reminder emails
- `api/`: what Vercel runs (the API, and an hourly private job)
- `supabase/migrations/`: database structure
- `dev/`: offline stand-ins; never used on the real site

## How data stays private
- The server checks the sign-in token on every request.
- The database applies row level security, so a query for one user can't return another's rows even if the code has a mistake.
- Tables are in a private `tracker` schema that Supabase's public API doesn't expose. Don't add it to "Exposed schemas".
- Logs never contain CV text or email addresses.

## Settings
See [.env.example](.env.example). Real values belong in Vercel, never in this folder.
