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
