# Job application tracker

Applicants lose track of where they applied and when to follow up. This web app shows every application on one timeline, emails a reminder when a follow-up is due, and compares your CV with each job description.

![The landing page, with a flipping status board of example applications](docs/landing.jpg)

![Seven applications on a shared timeline, with two follow-ups due at the top](docs/timeline.jpg)

**[Try it live](https://application-tracker-beta-nine.vercel.app)**, or read the [launch plan](LAUNCH_PLAN.md).

## Features
- **Timeline:** see how long each application has been waiting and what stage it reached
- **Reminders:** a daily email in your own time zone when a follow-up is due, plus one-click adding to Google Calendar, or a file for other calendars
- **CV match:** upload a PDF or Word CV and see which skills a job asks for that your CV doesn't mention, split into required and nice to have
- **Accounts:** sign in with Google or email and password
- **Your data is yours:** download everything, or delete your account and all its data

| CV compared with a job | On a phone |
| --- | --- |
| ![The CV shows 7 of 9 skills, with Docker and GraphQL missing](docs/cv-match.jpg) | <img src="docs/mobile.jpg" alt="Due follow-ups on a phone screen" width="260"> |

The screenshots use made-up data.

## Built with
React, TypeScript, Vite, Three.js, Node.js, Express, PostgreSQL (Supabase), Vercel, GitHub Actions

## Engineering decisions
- **Privacy is enforced by the database.** Row level security limits each query to the signed-in user's rows, so a bug in the API can't leak someone else's CV. Tests sign in as one user and try to read, change and delete another's data.
- **Private by default.** Tables sit in a schema that Supabase's public API doesn't expose, and logs never include CV text or email addresses.
- **Reminders are never sent twice.** Each person is claimed in the database before sending, so overlapping runs are safe. If sending fails, the claim is released and it's tried again next time.
- **CV matching needs no AI service.** It uses a list of about 170 skills with common spellings, and understands cases like "Power BI or Tableau" (either is enough) and "excel in a fast-paced team" (not the spreadsheet). It looks for names, so it can't judge depth of experience.
- **Animated, but considerate.** The 3D background loads after the page, runs at about 140 frames a second on integrated laptop graphics, stops itself on slow computers, and respects the "reduce motion" setting.
- **Develops offline.** An embedded PostgreSQL and a stand-in for Supabase sign-in let the whole site and its tests run without any accounts.

## Run it
Needs Node.js 24 or later.

    npm install
    npm run dev

Open http://localhost:5180 and create an account. It's confirmed straight away in development. "Continue with Google" needs a hosted version.

To see the reminder emails without sending them:

    curl -X POST http://localhost:5180/dev/send-reminders

## Test it
    npm test
    npm run typecheck

## Where things are
| Folder | What's in it |
| --- | --- |
| `src/` | Interface |
| `server/` | API, CV reading, skill matching, reminder emails |
| `api/` | Entry points for Vercel, including the hourly reminder job |
| `supabase/migrations/` | Database structure and access rules |
| `dev/` | Offline stand-ins, never used on the hosted site |
| `tests/` | Automated tests |

An earlier single-user version that runs entirely on your own computer is tagged `personal-v1`.

## Credits
The flipping board, stacking cards and glowing border are from [React Bits](https://reactbits.dev) by David Haz, used under [their licence](src/react-bits/LICENSE.md). Built with help from [Claude Code](https://claude.com/claude-code).
