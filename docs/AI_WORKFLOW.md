# AI workflow log

An honest record of which tool did what. Tools are logged only when they were really used.

| Date | Task | Tool | What worked | What had to be fixed |
|---|---|---|---|---|
| 2026-12-23 | Project brief and description | Person, with AI help (which tool: to be confirmed) | Clear rules and milestones | Guard distraction and shot range were underspecified, see below |
| 2026-12-23 | M1: simulation core, config, map, balance bots | Claude Code (lead, in the Claude desktop app) | Pure simulation separated from drawing from the start | First guard numbers were far too hard: bots won 0 to 5% of runs. Vision range went from 520 to 430 and aiming time from 0.4 s to 0.5 s |
| 2026-12-23 | M1: drawing, scene, mouse input | Claude Code subagent (`coder`) | Built in parallel against shared types | |
| 2026-12-23 | M1: unit, determinism and browser tests | Claude Code subagent (`tester`) | Written from the rules, not from the implementation. Found that guards could be shot from just outside their vision | Shot range went from 420 to 390, with a test that keeps it inside guard vision |
| 2026-12-23 | M1: code review of simulation and scene | Claude Code subagent (`reviewer`) | Confirmed the sniping bug on the real map and found three input bugs the tests had missed | On touch, the second finger never shot while the starting finger stayed down; a press after losing focus could be ignored; clicks on the black bars did nothing. All fixed, with tests |
| 2026-12-23 | Unit tests for the fixed-step clock (`tests/clock.test.ts`) | Junie | Four tests: normal speed, 3x speed, leftover time between frames, and the drawing position staying between 0 and 1 | One type error stopped the build; Claude Code fixed it by adding `as const` |
| 2026-12-23 | M2: input recording, verification, ranking, storage, screens, replay, demo runs, browser tests | Claude Code (lead, in the Claude desktop app) | A recorded run takes a few hundred bytes, and the replay uses the same simulation and drawing as the game | The first nick blocklist refused harmless nicks and was rewritten |
| 2026-12-23 | M2: unit tests for encoding, verification, ranking, board and nicks | Claude Code subagent (`tester`) | Written from the rules, then checked by putting deliberate bugs into a copy of the source. Found that A22 (reads as AZZ) passed the nick blocklist and that a hanging second attempt to open storage was silent | Both fixed, with tests |
| 2026-12-23 | M2: code review of the board, replay and screens | Claude Code subagent (`reviewer`) | Found two click bugs that the tests had missed | The pause that ignores leftover clicks after a fight did nothing, and a double click went through to the next screen. Both fixed, with a browser test |
| 2026-12-23 | Nicks of any length, a stronger nick filter, 10 demo runs | Claude Code (lead, in the Claude desktop app) | The filter finds bad words inside a nick, also with digits for letters. Every word on the list is tested | The first version also refused FIREBALL and DEBUT, and some exceptions let bad words through. Checked against 16,000 words from the documentation of the packages, then fixed. Browser tests found two more bugs: in Safari's engine Backspace left the page, and on a slow computer a leftover click could skip the nick screen. Both fixed, with browser tests |
| 2026-12-23 | CSV export of the leaderboard (`src/board/csv.ts`, `tests/csv.test.ts`) | Junie | A pure function and 8 tests, written from a task prepared by Claude Code. It does what the task asked, in leaderboard order and without ids or recordings | Nothing had to be changed. Nothing in the game calls it yet: the export button belongs to the Admin screen |
| 2026-12-23 | Review of the CSV export | Claude Code (in the Claude desktop app) | Read the code and the tests, ran all unit tests and the build | Known and left as is: a stored run with an impossible date, which only editing the browser database by hand can produce, would make the export fail |
| 2026-12-23 | M3: map validator, maps Crossfire and Timing, new Three Lanes layout, bot routes, balance numbers | Claude Code (lead, in the Claude desktop app) | A script tried many layouts with the bots, and the validator refused the broken ones | At first bots got stuck at walls, which made the maps look harder than they are. Fixed reaction times made win rates jump between settings. Both fixed before the final numbers |
| 2026-12-23 | M3: map picker, leaderboard per map, tuning panel, demo runs, winning runs, tests | Claude Code (lead, in the Claude desktop app) | The browser tests play, save and find a run on every map | The browser tests failed twice because of the tests themselves: one clicked the map that was already selected, which starts the game, and one losing spot on Timing was only deadly for some start delays. Both corrected without checking less |
| 2026-12-23 | M3: code review of the maps, picker and tuning panel | Claude Code subagent (`reviewer`) | Found no way to save a run with changed values, and showed that two new tests checked less than they claimed | Changing a value during a replay could stop the game, Save did nothing while values were changed, and the panel kept the keyboard after a click on the game. All fixed, with browser tests |
## Decisions made during M1
- After a kill or a lost target, a guard keeps watching that direction for 0.75 s. Without this,
  distraction would last only as long as the aiming time.
- Members shoot slightly less far than guards see, so guards cannot be sniped from safety.
- Bots compare settings, they do not predict people. With the current numbers they win 3%
  (novice), 25% (average) and 47% (strong) of runs, never alone.
- Known and left as is: a guard can be hit when only its edge shows around a corner, although it
  sees only members whose centre is in view.

## Decisions made during M2
- **The demo runs were played by a bot, not by people.** They are the "average" bot from
  `scripts/bots.ts`, picked by `npm run demos`: two middling wins for each team size from 2 to 5,
  and two lost runs. Their names all end in BOT. They pass the same verification as a player's run, carry the label DEMO,
  have no place number and never count in "of 43 today", so they show up only under "All time".
- Run `npm run demos` after every change to `SIM` or a map, together with a new `SIM.version`.
  Recordings of another version are left out of the board.
- A run is simulated again from its inputs before it is saved, and once more before its replay.
  This catches bugs and edited numbers. It does not stop someone who writes a program that plays
  well: there is no server, and everything happens on the player's own computer.
- For a lost run the board shows the best round, while the replay shows the last one. The replay
  therefore ends with the same line as the board, worked out from the whole run.
- Browser tests found that a slow Firefox was treated as having no storage at all, so runs were lost.
  Now the board warns after 3 s, keeps waiting, and saves everything once storage answers.
- Stored runs are checked for their shape when the board loads, and simulated again only when their
  replay is opened. Someone who edits the browser database by hand can still show a false number.
- Nicks can have any length since the person asked for it (the brief said 3 characters, and was
  updated). The board shortens a long nick on screen only. No word list is complete: the filter
  covers English, Russian and Uzbek in Latin letters, and a few words of other languages.

## Decisions made during M3
- **All 15 demo runs and the three winning runs were played by a bot, not by a person.** The winning
  runs are in `tests/winning-runs.json`, one per map, each won with 3 members. A test simulates them
  again and checks that they still win.
- `SIM.version` is 2. Runs of version 1 are no longer shown on the board. This is intended.
- Balance, measured with `npm run balance`: 1,500 bot runs per map and skill, share won by round 5.
  "Alone" means won in round 1.

| Map | | Novice (target 35-50%) | Average (55-70%) | Strong (75-90%) | Alone: novice / average / strong |
|---|---|---|---|---|---|
| Three Lanes | before | 5% | 21% | 59% | 0 / 0 / 4% |
| Three Lanes | after | 41.3% | 59.3% | 88.9% | 0 / 0 / 0.5% |
| Crossfire | first draft | 65% | 94% | 100% | 3 / 19 / 48% |
| Crossfire | after | 38.9% | 67.0% | 81.3% | 0 / 0 / 0% |
| Timing | first draft | 53% | 82% | 94% | 0 / 11 / 51% |
| Timing | after | 46.3% | 64.1% | 83.3% | 0.1 / 0.1 / 6.7% |

- "Before" is a guard aiming time of 30 ticks and a guard radius of 18. "After" is 36 ticks, a radius
  of 22, and new layouts. No single pair of numbers fitted all three maps without changing layouts.
- **These numbers say nothing about people.** The layouts were chosen with the same bots that measure
  them, so the bots fit the maps better than anyone else would. Only a playtest can show whether the
  target for real players is met.
- The bots follow fixed routes and never won Crossfire alone. A random search with perfect aim did
  find lone wins on every map, in fewer than 1 of 200 tries. So winning alone is possible but rare.
- The tuning panel (F2) exists in development builds only. A unit test makes a production build and
  checks that the panel and the test hook are not in it.
- A run becomes a practice run when a number differs from the shipped one for even one tick, or when a
  round is repeated from the panel. A practice run is never saved, also after "Reset to defaults".
