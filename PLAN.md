# Job application tracker: plan

## Problem
Applicants lose track of where they applied and when to follow up.

## What it does
1. **Status**: every application sits on one shared timeline, from saved to offer or rejection, so silence is visible.
2. **Reminders**: each new application gets a follow-up date (7 days by default). Due ones appear at the top, and any reminder can be exported to a calendar.
3. **CV comparison**: upload a CV (PDF, DOCX, TXT) or paste it. Each job description is checked for the skills it asks for: which the CV shows, and which are missing.

## Software
| Needed | Why |
| --- | --- |
| Node.js 24 or later | Runs the server and has SQLite built in |
| Express | Local API |
| React, Vite, TypeScript | Interface |
| unpdf, mammoth | Read text from PDF and Word CVs |

## Design decisions
- **Runs on your computer only.** The server listens on 127.0.0.1. Your CV and applications stay in `data/tracker.db`.
- **CV matching is rule-based**, with no AI service, key or cost. It finds skills from a built-in list and their common spellings. It cannot judge depth of experience.
- **One user, one CV.** No login.

## Structure
- `shared/`: types and dates used by both sides
- `server/`: database, API, CV reading, matching
- `src/`: interface
- `tests/`: matching and database tests

## Possible next steps
Several CV versions, email reminders, AI-written CV suggestions, online hosting with accounts.
