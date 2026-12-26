# Public website: launch plan

Status: **waiting for approval. Nothing here is built yet.**

## Goal
Job seekers sign up, see only their own applications, and get follow-up reminders by email.

## Services

| Part | Choice | Why | Free allowance (checked 26 Dec 2026) |
| --- | --- | --- | --- |
| Hosting | Vercel | Runs the current Express server and React interface, so no rewrite. HTTPS included. | Hobby plan: personal, **non-commercial** use only |
| Database | Neon Postgres | Works with Vercel. Replaces the single SQLite file. | 1 GB storage, 100 compute hours a month, 6 hours of restore history |
| Accounts | Better Auth | Open source, and runs in our app, so user records stay in our own database. | No fee |
| Email | Resend | Sign-up confirmation, password reset, reminders. | 100 emails a day, 3,000 a month |
| Code history | Git and a private GitHub repository | Undo changes, and publish automatically after tests pass. | Free |

Limits and prices change, so check them again before launch.

## The main choice: domain name or not
Sending email to other people reliably needs a domain name you own, such as `mytracker.com`, usually paid yearly.

| | A. With a domain | B. Free start |
| --- | --- | --- |
| Address | Your own | `something.vercel.app` |
| Sign-in | Google, or email and password | Google only |
| Email reminders | Yes | No; calendar export only |
| Moving on later | n/a | Can move to A without losing data |

## Build stages
Each stage ends with something you can try. The online version is built in a separate folder, so your current tracker keeps working.

### 1. Foundations
- Start Git, and save the current version as a restore point.
- Move the database from SQLite to Postgres, with versioned schema changes.
- Run all tests automatically on every change.

### 2. Accounts and separate data
- Sign up, sign in, sign out; password reset (A only).
- Every application, reminder, status date and CV belongs to one user, checked on the server for every request.
- Tests that try to read and change another user's data, and must fail.
- Import tool to move your current data into your own account.

### 3. Reminders
- Use each person's time zone. "Today" currently comes from the server's clock, which would be wrong for people elsewhere.
- One daily email listing due follow-ups, with an unsubscribe link (A only).

### 4. Security and privacy
- Limits on sign-in attempts, uploads and requests.
- Browser security headers, and secrets kept out of the code.
- CVs: keep only the extracted text, never the file (as now), and never write it to logs.
- "Download my data" and "Delete my account" buttons.
- Privacy policy and terms pages. I can draft them, but someone qualified should review them.

### 5. Launch
- Welcome page explaining the tracker to new visitors.
- Private test address first, then a few trusted testers, then public.
- Error alerts, uptime checks, and a tested database restore.

## Changes to today's behaviour
- CV uploads drop from 10 MB to 4 MB, because Vercel limits request size.
- The tracker needs an internet connection.

## Risks
- **CVs are sensitive.** A leak would harm real people, so stages 2 and 4 must both be finished before anyone else signs up.
- **Six hours of restore history is short.** Add a daily backup, or move to a paid database plan once people rely on it.
- **Making money** from the site (including adverts) means moving off Vercel's free plan.
- **Privacy law** depends on where your users live. Check it before opening to the public.

## What only you can do
I can't create accounts, enter passwords or pay for things. When each is needed, I'll tell you exactly what to click.
1. Create or sign in to GitHub and Vercel; the database is added through Vercel.
2. Create a Google sign-in key (stage 2).
3. For A: buy a domain and create a Resend account.

## Not in the first version
Several CVs per person, AI suggestions, payments, mobile app, teams.
