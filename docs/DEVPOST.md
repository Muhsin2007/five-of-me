# Draft for Devpost

Only the address of the video at the end is still missing. Everything else can be copied.

**Name:** Five of Me

**Tagline:** You have five rounds of 12 seconds. Every attempt comes back to fight beside you, until you are the whole
team.

**Category:** 3, Event Mini Game

## Inspiration

Team games are about five people doing the right thing at the same moment. At a booth there is one visitor, one mouse
and about a minute. We wanted that visitor to feel like a whole team anyway.

## What it does

You have 12 seconds to take a site from its guards. You will probably fail. In the next round your first attempt comes
back and does exactly what you did, so now you can use it: let it distract a guard while you walk past. By the fifth
round five of you are working together, and the winning round is shown again with every route.

- Nothing but the mouse. No tutorial, no account. A run has at most five rounds of 12 seconds.
- Nine levels and four kinds of guards: Sentry, Shield, Sniper and Scout. On the last level you have to hold two sites
  at the same time.
- Stars, titles, races against your own best run, and a level of the day.
- "Challenge a friend" packs a whole run into a link. The game that opens it plays the run again and believes only what
  comes out.
- Made for a booth: works offline, returns to the menu when somebody walks away, keeps nothing from the last player, and
  has a leaderboard that can be saved as CSV.

## How we built it

TypeScript, Phaser and Vite, with Vitest and Playwright for tests. The rules are a pure simulation with 60 steps per
second, without a clock, randomness or drawing. A run is stored as its mouse inputs, never as positions. That one
decision gives us the copies, replays, races, links and checked results.

**JetBrains tools.** WebStorm is the editor of the project. Junie wrote three modules with clear borders: the tests of
the fixed-step clock, the CSV export of the leaderboard and the statistics per level that the Admin screen shows. The
story of those tasks is in [AI_SHOWCASE.md](https://github.com/Muhsin2007/five-of-me/blob/main/docs/AI_SHOWCASE.md).

**Other AI.** Claude Code wrote most of the code and tests, and modelled the artwork with Blender. A person set the
rules, made the decisions and accepted every milestone. [AI_WORKFLOW.md](https://github.com/Muhsin2007/five-of-me/blob/main/docs/AI_WORKFLOW.md) records which
tool did what, mistakes included.

## Challenges we ran into

- **The same run in every browser.** Sines and cosines can differ between browsers, and one different digit is enough to
  send a copy into a wall. The simulation uses exact operations only, and a test compares it in three browser engines.
- **Fair levels without players.** Three bots of different skill played every level thousands of times. They showed
  which levels were too hard or had only one solution. They do not replace people, and we say so.
- **Links from strangers.** A link can contain anything. Sizes are limited, every field is checked, and the run has to
  win again before anything is shown.

## Accomplishments that we're proud of

- A lost round is useful. You do not start again, you add a member.
- A win can be sent to a friend and raced against without a server.
- After 50 runs in a row the number of objects in the game has hardly changed (66 before, 70 after), and the game keeps
  running when the network is gone.

## What we learned

- One strict rule at the start, "the same inputs give the same run", made most later features cheap.
- AI agents do best with small tasks that have a clear border and a test. An honest log of what they got wrong
  is more useful than a list of successes.

## What's next for Five of Me

- A playtest with real visitors, and new numbers for the levels after it.
- A weekly modifier, one changed rule with a leaderboard of its own.
- Unlockable looks for the five members, earned and never bought.

## Built with

typescript, phaser, vite, vitest, playwright, indexeddb, web-audio, pwa, webstorm, junie, claude-code, blender

## Links

- Game: https://muhsin2007.github.io/five-of-me/
- Code: https://github.com/Muhsin2007/five-of-me
- Methodology: https://github.com/Muhsin2007/five-of-me/blob/main/docs/METHODOLOGY.md
- Bonus prize, the story about AI: https://github.com/Muhsin2007/five-of-me/blob/main/docs/AI_SHOWCASE.md
- Video: (address on YouTube)

Five of Me is a fan project for the hackathon. Neither Cloud9 nor JetBrains has endorsed it. All names, rules, pictures
and sounds are original.
