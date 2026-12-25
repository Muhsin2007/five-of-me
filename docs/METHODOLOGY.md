# Methodology

## The problem

Category 3 asks for a mini game for an event. A booth is a hard place for a game. People arrive without knowing it,
stay for a minute or two, and leave in the middle. The next person must not find what the last one left behind. Nobody
wants to read a tutorial, and the Wi-Fi may be gone.

## The idea

One person at a mouse cannot play a team game. Five of Me makes one person the whole team: every attempt stays, and the
next one has to work with it. A lost round is not a failure but the first half of a plan. That gives a short session
the feeling of teamwork without a second player, an account or a server.

| Need at a booth | Answer |
|---|---|
| Nobody reads instructions | One mouse, one button. Two short prompts beside the member disappear once they are done |
| Short sessions | At most five rounds of 12 seconds |
| A clear end | A win or a loss, then a result, a name and a place on the leaderboard |
| People who walk away | Every screen returns to the menu by itself, and an abandoned run is not saved |
| Many players in a row | Every start builds everything anew. A test plays 50 runs and counts what is left over |
| No Wi-Fi | The whole game, the leaderboard included, works offline after the first load |
| A reason to come back | Stars, titles, races, a level of the day and links for friends |
| People who watch | The winning round is shown again with the routes of all members |

## How it was built

1. **Rules before pictures.** The simulation came first, without any drawing, with tests that prove that the same
   inputs give the same run. Everything after that builds on it.
2. **One milestone at a time.** Each ended with all checks, a local commit and a decision by a person: accept or change.
3. **Numbers before features.** If something felt wrong, a number in `src/config.ts` changed first.
4. **Bots for comparing, not for predicting.** Three bots of different skill played every level thousands of times. That
   showed levels that were too hard, could be won along one route only, or were won in the first round. The layouts
   were changed until that was gone.
5. **Reviews that try to break it.** Tests were written from the rules, not from the code. Links from friends are
   treated as hostile.
6. **An honest log.** `AI_WORKFLOW.md` says which tool did what, what went wrong and what is still not known.

## Tools

- **WebStorm** is the editor of the project.
- **Junie** wrote three small modules with clear borders: the tests of the fixed-step clock, the CSV export of the
  leaderboard, and the statistics per level on the Admin screen.
- **Claude Code** wrote most of the code and tests, and with Blender the artwork.
- **A person** set the goal, the rules and the limits, chose between the options and accepted every milestone.

## What is not known yet

- No playtest with visitors has been measured. How hard the levels are for people is a guess based on bots.
- Sound was measured for clipping, not judged by a group of listeners, and never tested in Safari.
- The leaderboard belongs to one computer. A shared one would need a server.
