# Five of Me

A game for a booth, played with nothing but a mouse. You have five rounds of 12 seconds to take a site
from its guards. In every round the members you have already played come back and do exactly what you did. By the fifth
round you are your own team.

Made for the Cloud9 x JetBrains hackathon, Category 3. It is a fan project: neither company has endorsed it,
and everything in it, from the rules to the sounds, is original.

![The main menu: one soldier in the light, four shadows behind](docs/pictures/menu.jpg)

**[Play it in the browser](https://muhsin2007.github.io/five-of-me/)**

<!-- Add the address of the video here. -->

## How to play

- Your member walks to the mouse. Hold the left button to stand still and shoot towards it.
- Stand on the site until the ring is full. On the last level two sites have to be held at the same time.
- Die, or run out of time, and the next member starts. The earlier ones repeat their moves, so let one of
  them distract the guard that you want to pass.
- Keys are shortcuts only: Esc pauses, R starts the run again, arrows and Enter work in every menu.

Nine levels, four kinds of guards: Sentry, Shield, Sniper and Scout.

| | |
|---|---|
| ![Round 5: earlier members fight beside the player against a Shield](docs/pictures/shield-wall.jpg) | ![The last level: two sites are held at the same time](docs/pictures/two-places.jpg) |
| ![The replay of a win with the routes of all members](docs/pictures/replay.jpg) | ![The result: won with three members, two stars](docs/pictures/results.jpg) |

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

More about it: [architecture](docs/ARCHITECTURE.md) and [methodology](docs/METHODOLOGY.md).

## Who made what

The project is edited in WebStorm. Junie wrote the tests of the fixed-step clock, the CSV export and the statistics per
level. Claude Code wrote most of the code and tests, and modelled the artwork with Blender. A person set the rules
and accepted every milestone. The [log](docs/AI_WORKFLOW.md) tells honestly which tool did what, and
[this story](docs/AI_SHOWCASE.md) is about the work with Junie.

## Publish it

`npm run build` makes a `dist` folder that works at any address, also in a folder. For GitHub Pages, set
Settings > Pages > Source to "GitHub Actions" and start the workflow "Publish the game" by hand. It never runs by itself.

## What's next

- **A weekly modifier.** One changed rule for a week, such as shorter rounds, with a list of its own.
- **Unlockable looks.** Other armour for the five members, earned with stars and titles, never bought.

## Licence

[MIT](LICENSE), for the code, the artwork and the sounds. The typeface Barlow Condensed has the SIL Open Font License
(`art/v2/fonts/OFL.txt`). The game contains Phaser (MIT), idb (ISC) and Workbox (MIT). Their licences are in
`licences.txt` of every build.
