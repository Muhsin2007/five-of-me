# Architecture

One idea carries the whole game: **a run is a list of mouse inputs, and the simulation always turns the same inputs
into the same run.** Copies of the player, replays, races, titles, links for friends and the leaderboard are all the
same thing, a recording that is played again.

```mermaid
flowchart LR
  mouse[Mouse] --> play[PlayScene]
  play -->|one input per step| run[sim/run.ts]
  run --> sim[sim: members, guards, sites]
  sim --> render[render: World, Hud, Effects]
  sim --> audio[audio: sounds from numbers]
  run -->|inputs of every round| record[board/record.ts]
  record -->|verifyRun plays it again| store[(IndexedDB)]
  record -->|packLink| link[Link after the #]
  link -->|unpackLink plays it again| record
  store --> replay[Replay, race, leaderboard]
  replay --> run
```

## Folders

| Folder | Job | May use |
|---|---|---|
| `src/sim` | The rules: members, guards, sites, rounds | Nothing but `src/config.ts` and the types of the maps |
| `src/replay` | Encodes the inputs of a round, plays recordings again | `sim` |
| `src/board` | Ranking, storage, names, statistics, CSV | `sim`, `replay` |
| `src/goals`, `src/progress` | Stars, titles, near misses, level of the day, progress | Finished recordings |
| `src/share` | Links and pictures for friends | `board`, `replay` |
| `src/maps` | Nine levels as JSON, and a validator | |
| `src/booth`, `src/settings` | Idle timer, booth mode, settings | Browser storage |
| `src/render`, `src/audio`, `src/scenes` | Everything that is seen and heard, and the flow between screens | Phaser, Web Audio |
| `src/config.ts` | Every number. `SIM` changes the rules, `FLOW` only the pacing | |

## Determinism

- The simulation runs in fixed steps, 60 per second. A frame only decides how many steps are due.
- `src/sim` has no clock, no randomness, no Phaser and no DOM. From `Math` it uses only functions whose results are
  exact in every browser, such as `sqrt` and `floor`. Sines and cosines differ between browsers, so the few angles
  are numbers in `src/config.ts`. `tests/purity.test.ts` fails if anything else gets in.
- Inputs are whole numbers: `x`, `y` and `fire`.
- The order inside a step is part of the rules: members, guards, sites, result.
- `tests/e2e/determinism.spec.ts` plays the same seeded runs in Node and in three browser engines and compares a hash
  of the state.
- `SIM.version` is stored with every run. A run of another version is not shown and not accepted.

## One round

1. `createState` builds the start from the map and the number of members. Nothing is carried over from the last round.
2. In every step `stepRun` takes one input for each member: earlier members from their recordings, the last one from
   the mouse. A member whose recording has ended while it is alive holds its position and guards it.
3. If the round is lost, `nextRound` adds the recording and starts with one more member, up to five.

Guards see in a cone, need time to aim and lock on to one member. That is why a copy can draw a guard away from you.

## Storing and trusting runs

- `src/replay/encoding.ts` joins equal inputs and stores only differences, with a checksum. The checksum finds damage,
  not cheating.
- `verifyRun` plays a run from its inputs and compares the result with what the run claims. It works before saving,
  before a replay and for every link.
- A link carries the whole run after the `#`. Browsers do not send that part to a server. Whoever opens a link gets
  bytes from a stranger, so sizes are limited before anything is unpacked, and every field is checked.
- **Limit:** there is no server. Somebody who writes a program that plays well can still get a good result, and
  somebody who edits their own browser storage can change what their own leaderboard shows.

## At a booth

- After 10 seconds without input every screen after a run returns to the menu, a round after 15 seconds.
- Every start builds a new world. An endurance test plays 50 runs in a row and counts the objects.
- `vite-plugin-pwa` stores the whole game at the first visit. Tests stop the server and play on.
- The build uses relative addresses, so it works at the top of a host and in a folder, as on GitHub Pages.
  `tests/e2e/pages.spec.ts` checks that.

## Tests

| Kind | Where | What for |
|---|---|---|
| Unit | `tests/*.test.ts` | Rules, encoding, ranking, names, goals, links, purity, the contents of the build |
| Recorded runs | `tests/winning-runs.json`, `tests/title-runs.json` | Every level can be won, every offered title can be earned |
| Browser | `tests/e2e` | Real clicks in Chromium, Firefox and WebKit: flow, idle resets, offline, sharing, endurance |
| Bots | `scripts/balance.ts` | How often a weak, an average and a strong bot win. They do not predict people |
