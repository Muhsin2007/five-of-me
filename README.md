# Five of Me

A game for a booth, played with nothing but a mouse. You have five rounds of 12 seconds to take a site
from its guards. In every round the members you have already played come back and do exactly what you did. By the fifth
round you are your own team.

Made for the Cloud9 x JetBrains hackathon, Category 3. It is a fan project: neither company has endorsed it,
and everything in it, from the rules to the sounds, is original.

## How to play

- Your member walks to the mouse. Hold the left button to stand still and shoot towards it.
- Stand on the site until the ring is full. On the last level two sites have to be held at the same time.
- Die, or run out of time, and the next member starts. The earlier ones repeat their moves, so let one of
  them distract the guard that you want to pass.
- Keys are shortcuts only: Esc pauses, R starts the run again, arrows and Enter work in every menu.

Nine levels, four kinds of guards: Sentry, Shield, Sniper and Scout.

## Reasons to play again

- **Stars.** One for a win, two for a win with three members, three for a win with two or one.
- **Titles.** Lone Wolf, Perfect Team, Mastermind, Pacifist and Ghost. A level only offers a title that a
  recorded run has really earned there.
- **Races.** Play against the outlines of your own best run or of the best run on the level.
- **Today's level.** The same one for everybody on that date, with its own list.
- **Challenge a friend.** A link holds the whole run after the `#`, so it is never sent to a server. The game
  that opens it plays the run again and believes only what comes out. "Save picture" makes a picture of a win.

## Run it

You need Node 22 (newer versions were not tried).

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:e2e` | Browser tests in Chromium, Firefox and WebKit. Stop `npm run dev` first |
| `npm run build` | Type check and production build in `dist` |
| `npm run balance` | Lets three bots play every level and prints how often they win |
| `npm run demos` | Records the demo runs and the winning run of every level again |
| `npm run titles` | Searches for a run for every title |

The browser tests need the browsers of Playwright once: `npx playwright install`.

## At a booth

The game installs as an app and works offline. Hold the bottom left corner of the main menu for three seconds
to open the Admin screen. Booth mode there forgets the progress and the name of a visitor who has walked away,
and hides the link and the picture for a friend. The leaderboard stays on the computer and can be saved as CSV.

## How it works

- `src/sim` is a pure simulation at 60 steps per second: no clock, no randomness, no drawing. The same inputs
  give the same run in every browser, and tests check that.
- A run is stored as its mouse inputs, never as positions. Copies, replays, races, titles, links and the
  leaderboard all play the inputs again.
- All numbers are in `src/config.ts`. There is no backend, no account and no analytics.
- `docs/AI_WORKFLOW.md` tells honestly which AI tool did what.

Built with TypeScript, Phaser and Vite. The typeface is Barlow Condensed (SIL Open Font License, in
`art/v2/fonts`).

## What's next

- **A weekly modifier.** One changed rule for a week, such as shorter rounds, with a list of its own.
- **Unlockable looks.** Other armour for the five members, earned with stars and titles, never bought.
