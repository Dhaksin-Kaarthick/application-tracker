# Job application tracker

See where you applied, when to follow up, and how your CV compares with each job description. See [PLAN.md](PLAN.md) for the design.

## Run it
Needs Node.js 24 or later.

    npm install
    npm run build
    npm start

Then open http://localhost:4173. While changing the code, use `npm run dev` instead of the last two commands.

Your data is saved in `data/tracker.db`. Copy that file while the tracker is stopped to back it up.

## Check it
    npm test
    npm run typecheck
