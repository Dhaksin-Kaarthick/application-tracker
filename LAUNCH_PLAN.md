# Public website: launch plan

## Decisions
- Free start, no domain name: the address will be `something.vercel.app`.
- Supabase for the database and sign-in (Google, or email and password).
- Emails are sent from a Gmail account, because services such as Resend need a domain to email other people.

## Services

| Part | Choice | Free limits to know about (checked 26 Dec 2026) |
| --- | --- | --- |
| Hosting | Vercel | Personal, non-commercial use only |
| Database and sign-in | Supabase, in its own project | |
| Email | Gmail with an app password | Google doesn't publish an exact limit for this; user reports range from 100 to 500 a day. The tracker stops at 80 reminders a day. |

## Progress
- [x] Git, with the personal version saved as `personal-v1`
- [x] Postgres database, with each person's data kept separate
- [x] Sign up, sign in, password reset screens
- [x] Import and download data, delete account
- [x] Daily reminder email in each person's time zone, with an unsubscribe link
- [x] Works and tested offline
- [x] Supabase project created, database structure added, access rules checked
- [x] Turn on Google sign-in and Gmail sending
- [x] GitHub repository, with tests on every change
- [x] Online on Vercel, tested with real Google sign-in, password email and reminder email
- [x] Bot check built into the sign-in forms
- [x] Bot check switched on and enforced
- [x] Google sign-in open to everyone
- [ ] Request limits
- [x] Privacy policy and terms published
- [ ] Privacy policy and terms reviewed by someone qualified
- [ ] Daily database backup, and a practice restore
- [ ] Error alerts
- [ ] A few testers, then the public

## Known limits
- Gmail suits a small site. Before it grows past a few dozen active users, buy a domain and move to a proper email service. Only the email settings change.
- Emails from a personal Gmail address are more likely to land in spam.
- Making money from the site, including adverts, isn't allowed on Vercel's free plan.
- Privacy law depends on where users live. Check it before opening to the public.
