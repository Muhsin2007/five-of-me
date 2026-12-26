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
| 2026-12-23 | Statistics per map (`src/board/stats.ts`, `tests/stats.test.ts`) | Junie | Pure functions with tests, now shown on the Admin screen | Nothing had to be changed after the review by Claude Code |
| 2026-12-23 | M4, first part: intro, menu, pause, sound and music, screens after a run, champion outlines, Admin screen, offline use, tests | Claude Code (lead, in the Claude desktop app) | The rules of the simulation did not change, so old runs and demo runs stay valid. Sounds and music are synthesised from numbers | The pause button kept its hover colour after a pause. The line with the champion cut off the time and kept the nick; now it is the other way round. Several new tests were wrong at first, not the game, and were corrected without checking less |
| 2026-12-23 | M4, second part: settings module and idle timer with unit tests, settings screen, return to the menu when nobody plays, browser tests | Claude Code (lead, in the Claude desktop app) | The settings and the timer are small modules without Phaser or a clock, so every rule has a unit test. The browser tests wait the real 10, 15 and 60 seconds | Older browser tests leave the mouse still for longer than the game now allows. They got a visitor who counts as present; only the idle tests let that visitor walk away |
| 2026-12-23 | M5: artwork (heroes, enemies, floor, walls, site, title, logo) | Claude, with Blender | Modelled in Blender with Claude. The models are in `art/source` | |
| 2026-12-23 | M5, part A: pictures in the game, loading screen, movements, effects, intro, menu, portraits, tests | Claude Code (in the Claude desktop app) | Only the drawing changed, behind the interface prepared in M4. `SIM.version` is still 2, and old runs and demo runs stay valid | The browser tests found a result line that was cut off beside the portraits, and two mistakes from M4 in the timer that returns to the menu. All fixed |
| 2026-12-23 | M5, part B: Shield, Sniper and Scout with rules, drawing, sounds and tests | Claude Code (in the Claude desktop app) | New rules in the simulation, but the three present maps have Sentries only and give the same results as before. `SIM.version` is still 2 | The browser tests found that the longer tuning panel covered a button of the game. Fixed in the panel, not in the test |
| 2026-12-23 | M5, part C: two sites, nine levels, Challenge and Free Play, progress on the device, booth mode, tests | Claude Code (in the Claude desktop app) | Six new layouts, tuned with the bots. The bots walk every route of every level | A run in Firefox showed that the click that skips the introduction of an enemy also fired a shot, for as long as the button was held. Fixed in the input, with a unit test and a stricter browser test |
| 2026-12-23 | M5, part D: balance with three bots, `SIM.version` 3, new demo runs and winning runs, final checks | Claude Code (in the Claude desktop app) | The bots know the new enemies and the two sites. Old scores disappear, as intended | Some levels could first be won in round 1 or along one route only. Their layouts were changed, not the rules |
| 2026-12-25 | M6: version 2 pictures (one soldier, four shadows, larger figures) | Claude, with Blender | Modelled in Blender with Claude. The files are in `art/v2` | |
| 2026-12-25 | M6, parts A and B: updates at the first visit, new look of every screen, one menu component, Barlow Condensed, tests | Claude Code (in the Claude desktop app) | Nothing in `src/sim`, the maps or the numbers of `SIM` changed. `SIM.version` is still 3, and all old runs stay valid | The browser tests described the old look in many places. They were updated to the new menus and positions, without checking less |
| 2026-12-25 | M6, part C: instant restart, stars, near misses, targets, races, titles, level of the day, links for friends, picture of a win, tests | Claude Code (in the Claude desktop app) | Everything reads finished recordings. The rules are pure functions with unit tests. Opened links are treated as hostile and played again before anything is shown | Looking at screenshots found what the tests had missed: members who walk the same way hid each other in the picture, a long nick cut off the result on the screen of a friend, and a fix for that put dots behind every letter of the name screen. All fixed |
| 2026-12-26 | M7: MIT licence, licences of the packages in the build, workflow for GitHub Pages, test in a folder of a host, README with pictures, architecture, methodology, video script, draft for Devpost, story about Junie | Claude Code (in the Claude desktop app) | The build already used relative addresses and worked in a folder without a change. Nothing in `src` changed | Three browsers at the same time were too much for the laptop, and two time limits were too tight for it on battery, see below |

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

## Decisions made during M4
- `src/settings/settings.ts` and `src/booth/idle.ts` were planned as tasks for Junie. No work by Junie
  on them reached the project, so the person asked Claude Code to write them. Junie has no part in them.
- After 10 s without input every screen after a run, the leaderboard, the maps, the settings and the
  pause menu return to the main menu, and a round after 15 s. The replay of a win is never cut off.
  Added beyond the task: the Admin screen closes after 60 s, and a main menu left alone for 60 s
  selects the default map again. An idle reset saves nothing, also not a run that was just finished.
- Only a real movement of the mouse counts as input. Browsers also report a move when the page changes
  under a resting mouse.
- Fullscreen is not stored, because browsers allow it only after a click.
- A lost run is saved under the default nick when the player leaves the first screen after it, just
  as Skip does. A run left through the pause menu is never saved.
- The champion is simulated in a world of its own. A test plays the same inputs with and without it
  and compares the hashes of the state.
- The sound was measured, not judged by ear: with all sounds at once and full volume the peak was
  0.61 in Chromium, where 1 would clip. Whether it sounds good is for a person to decide.
- The WebKit that Playwright offers for Windows has no Web Audio. Two sound tests are therefore
  skipped there, with that reason, and sound in Safari has not been tested at all.
- The first full browser run gave 104 passed and 4 failed. Two failures were the missing Web Audio,
  two were tests that measured a busy browser too strictly or from outside the page. The tests were
  corrected, and the files concerned passed in all three browsers. A second full run was stopped
  after 67 passed and 2 failed tests. Both failures were mistakes in the tests: they measured from a
  later moment than the game does. No complete green run exists for the state at the end of M4; the
  full run is repeated with the artwork of M5.
- 50 runs in a row, 10 of them abandoned, left the number of objects unchanged. In Chromium the
  memory grew from 9.5 to 10.1 MB, which includes the 40 runs that were saved.
- The offline test uses a production build and plays a run after the server has been stopped. It
  also checks that a new version replaces the old one at the next visit.
- Places for the artwork of M5 are marked `ARTWORK (M5)`: `src/render/World.ts`,
  `src/render/TitleArt.ts` and the background in `src/scenes/MenuScene.ts`.

## Decisions made during M5, part A
- The run behind the menu of M4 moved to a small framed window at the bottom right, away from the heroes.
- Until part B every guard is drawn as a Sentry, because all guards still behave like one.
- The champion's team is drawn as pale broken rings without robot, colour or number, so that nobody
  takes it for the player's own copies.
- With reduced motion nothing bobs, hovers or recoils, and the pieces of a destroyed unit only fade.
- All pictures together take 2.47 MB. A unit test looks into the production build: only the 24 pictures
  of the game are in it, below 4 MB, without the 3D models and the preview.
- Measured in Chromium on the graphics chip of the development laptop (AMD Radeon) at 1600x900: 16.7 ms per
  frame on average and 16.8 ms at the 99th percentile, with 5 members, 6 guards and the champion. The
  sixth guard was added for the measurement only.
- The timer that returns to the menu compared positions on the screen, which the WebKit of Playwright
  always reports as 0. A movement of the mouse did not count there. It now compares positions on the
  page. It also counted the frame in which the input came, and so ended a little early.
- Browser tests in Chromium, Firefox and WebKit. First full run, 4 at a time: 139 passed, 15 failed,
  2 skipped. Three failures were the cut result line, others the idle timer or one of its tests, which looked
  too rarely to see every number. The rest passed when repeated with fewer tests at a time.
- The setup of the browser tests changed after that: 3 at a time instead of 4, and 90 instead of 60 seconds
  for each test. The second full run: 153 passed, 1 failed, 2 skipped. In the failed one the admin screen in
  WebKit closed after 71.5 s instead of at most 63 s. Repeated alone it passed twice. The likely cause is the
  busy computer, because the timer ignores gaps of more than a second, but this was not proven.

## Decisions made during M5, part B
- For the Shield it counts where the shooter stands, not the exact line of the shot. Otherwise somebody
  who touches the machine could fire past the edge of the shield. Exactly 75 degrees is still blocked.
- The alarm goes through walls. It also reaches guards that linger after losing a target, other Scouts,
  and guards that already watch the place of an earlier alarm.
- The 90 ticks of an alarm begin when the guard faces the place. The time to turn there comes on top.
- A Scout raises a new alarm each time it locks on again.
- The thin line of the Sniper shows where it looks, also without a target. While it aims, the usual
  strong line to the target is added.
- 60 scripted runs on the three present maps gave the same hashes before and after the change, so stored
  runs and demo runs stay valid.
- Measured as in part A, on a temporary map with six guards of all kinds: 16.7 ms per frame on average and
  16.8 ms at the 99th percentile, with 5 members. The champion was missing in this measurement, because
  no stored win fits that map.
- Browser tests in Chromium, Firefox and WebKit: 152 passed, 2 failed, 2 skipped (no Web Audio in the
  WebKit of Playwright). Both failures were the covered button. After the fix the tests of the panel
  passed in all three browsers. The full run was not repeated after this change to the panel.
- The new sounds have not been judged by ear.

## Decisions made during M5, part C
- With two sites the capture grows only while each of them holds somebody. It is as fast as with one site.
- A win opens the next level only when it is the present Challenge level. A win in Free Play counts as a
  best result, but opens nothing.
- Progress is kept in the browser and repaired when it is damaged. Best results belong to one version of
  the rules and are forgotten with it. The levels that were won stay.
- Booth mode forgets the progress of the visitor after the idle reset, never a leaderboard.
- An introduction lasts 2.4 s and waits while the player is in another window. An enemy counts as met on
  the device, so it is not introduced again after a reload.
- Two old maps changed a little: on Crossfire one guard stood too close to the timer, and on Three Lanes
  one guard looks another way, which makes the level easier.
- Browser tests in Chromium, Firefox and WebKit, 3 at a time: 171 passed, 4 failed, 2 skipped (no Web
  Audio in the WebKit of Playwright). One failure was the shot described above. The other three were in
  WebKit: two idle tests and the 50 runs. They passed when repeated alone with 2 at a time. The likely
  cause is the busy computer, but this was not proven.

## Decisions made during M5, part D
- Won by round 5 in 1500 runs per level and bot. Bots are not people: this says nothing certain about players.

  | Level | Novice | Average | Strong |
  |---|---|---|---|
  | 1 First Steps | 46.5% | 88.9% | 99.3% |
  | 2 Three Lanes | 52.9% | 75.7% | 95.4% |
  | 3 Crossfire | 39.3% | 65.6% | 81.3% |
  | 4 Shield Wall | 33.6% | 63.4% | 81.0% |
  | 5 Timing | 46.3% | 64.1% | 83.3% |
  | 6 Long Shot | 23.2% | 55.3% | 93.3% |
  | 7 Alarm | 20.8% | 50.1% | 91.2% |
  | 8 Full House | 31.5% | 46.2% | 73.2% |
  | 9 Two Places at Once | 4.9% | 39.5% | 79.4% |

- Timing is as hard as Shield Wall for the average bot. That was left alone, because the difference is small.
- The novice bot wins the last level in 5 of 100 runs only. Whether that is too hard for people is open.
- `SIM.version` went from 2 to 3 once, at the very end. There are 27 demo runs, 3 per level, and one
  winning run per level that a unit test plays again.
- Measured as in part A, on Full House with 5 members, 6 guards and the champion: 16.7 ms per frame on
  average and 16.8 ms at the 99th percentile.
- Final checks: 851 unit tests passed. Browser tests in Chromium, Firefox and WebKit, 2 at a time:
  175 passed, none failed, 2 skipped (no Web Audio in the WebKit of Playwright). The build succeeded.
- The new sounds have still not been judged by ear.

## Decisions made during M6

- A title is only offered on a level where a recorded run has earned it: 40 recordings, played again by a unit
  test. Lone Wolf is missing on Two Places at Once, because one member cannot hold two sites. For Ghost on
  Crossfire and Full House, and Pacifist on Alarm and Two Places at Once, a search of more than 100 tries each
  found no run. That does not prove that they are impossible.
- The bots win every level with two members or fewer, so the limits for stars are the same on every level.
- A restart takes between 10 and 71 ms in Chromium, from the loss, the pause and the results.
- Length of a link in characters, with an address of 37 characters. The bots walk in straight lines, which
  packs well. The imitated hand trembles on every tick, which is probably worse than a person. No run of a
  real person was measured.

  | Rounds | Runs | Bots: shortest, median, longest | Imitated hand: shortest, median, longest |
  |---|---|---|---|
  | 1 | 19 | 155, 281, 341 | 791, 1174, 1511 |
  | 2 | 3 | 466, 503, 530 | 2422, 2839, 2895 |
  | 3 | 20 | 243, 270, 550 | 1245, 1946, 3075 |
  | 5 | 25 | 258, 351, 817 | 1835, 3113, 4942 |

- 5 of the 25 imitated runs with five rounds were longer than 4000 characters. The game then offers only the
  picture and says why.
- A blocked nick in a link becomes YOU and the run stays playable. A nick that nobody could type damages the link.
- In the picture of a win, members who walk the same way have lines of different width, so all colours show.
- Measured as in M5, on Full House with 5 members, 6 guards and a ghost, at 1600 x 900: 16.7 ms per frame on
  average and 16.8 ms at the 99th percentile, the same as in M5. In the second of two measurements one frame
  took 33.3 ms.
- The offline package has 38 files and 3963 KiB. After M5 it had 35 files and 4145 KiB.
- 984 unit tests passed. They play the winning run of every level and all 40 recordings for the titles.
- Browser tests in Chromium, Firefox and WebKit, 2 at a time: 212 passed, 5 failed, 2 skipped (no Web Audio in
  the WebKit of Playwright). The computer went to sleep for almost four hours in the middle. Two tests in
  Firefox were cut off by that, and two more did not find the server right after it. All four passed twice
  when repeated.
- The fifth failure was real. The introduction of an enemy stayed for 3.0 s in WebKit instead of at most 2.5 s,
  and failed again in 2 of 8 repeats, by 11 and 28 ms. The screen closes with the first frame after its time,
  and a frame takes about 0.1 s there. It now lasts 2.2 s instead of 2.4 s, which changes only the pacing.
  After that the test passed 10 of 10 times in WebKit and 3 of 3 in each of the others, and all tests of
  the Challenge passed. The full run was not repeated after this change.
- 50 runs in a row: 66 objects before and 70 after in every browser. Memory in Chromium stayed at 11.5 MB.

## Decisions made during M7

- The workflow for GitHub Pages starts only by hand. A push publishes nothing. It has not run yet, because there is
  no repository on GitHub.
- `tests/e2e/pages.spec.ts` serves the production build from `/five-of-me/`. The game asks for nothing outside of
  that folder and works offline there, in all three browsers.
- Unit tests: 985 passed.
- Browser tests in Chromium, Firefox and WebKit, 225 in all. They ran in parts, because the first try with three
  browsers at once overloaded the laptop, and one test in Chromium could not open the page in 30 s. The full
  Chromium part was then run alone: 75 passed. Firefox and WebKit: 146 passed, 2 failed, 2 skipped (no Web Audio in
  the WebKit of Playwright).
- The failure in Firefox was `write UNKNOWN`, an error between the test program and the browser. The test passed 3 of 3
  times when repeated.
- The failure in WebKit came back in 3 of 3 repeats: 50 runs in a row did not end within 5 minutes. The laptop ran on
  battery, at about 70% of its processor speed, and nothing in `src` had changed since the test had passed in 4.5
  minutes. One unit test that plays every seeded run needed 6 to 7 s there instead of at most 5 s. Both got more
  time (8 minutes and 30 s). What they check is the same.
  With that WebKit passed in 5.2 minutes, with 66 objects before and 70 after.

### Published on 2026-12-26

- The user told Claude Code to create the public repository and to publish the game. Before that Claude Code replaced
  the e-mail address in all commits with the no-reply address of GitHub. No file, date or message changed.
- The workflow for GitHub Pages ran for the first time and passed, with 985 unit tests on the computer of GitHub.
- The published game was then opened in Chromium, Firefox and WebKit: a run with the mouse, a link of a friend, and a
  start without a network. No errors, nothing missing, no requests to other hosts.
