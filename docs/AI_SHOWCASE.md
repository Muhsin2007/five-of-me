# Three tasks for Junie: small borders, big trust

Five of Me was built by one person with two AI agents. Claude Code wrote most of the game. Junie, in WebStorm, got tasks
of a special kind: small, with a clear border, and easy to check. This is what those three tasks looked like and what we
would do again.

## What Junie did

| Task | Files | Result |
|---|---|---|
| Tests for the clock that turns uneven frames into even steps | `tests/clock.test.ts` | Four tests: normal speed, triple speed, leftover time, drawing position. One type error stopped the build and was fixed with `as const` |
| CSV export of the leaderboard | `src/board/csv.ts`, `tests/csv.test.ts` | A pure function and eight tests. Nothing had to be changed |
| Statistics per level | `src/board/stats.ts`, `tests/stats.test.ts` | Pure functions with tests. Nothing had to be changed. The Admin screen shows them |

## What made it work

- **The task named the files, the input, the output and what must not change.** The CSV task, for example, said that the
  order is the order of the leaderboard and that ids and recordings stay out.
- **Pure functions.** No screen, no storage, no clock. Whether the result is right can be read from the tests.
- **A second pair of eyes.** Claude Code reviewed the work of Junie, ran all tests and the build, and wrote down what
  it found, also when that was nothing.
- **A log that is not advertising.** Two more modules, the settings and the idle timer, were planned for Junie. No work
  on them reached the project, so Claude Code wrote them, and the log says so.

## What we would do differently

- Run the build, not only the tests, before a task counts as done. The one error in three tasks was a type error
  that the tests alone did not show.
- Give Junie more of these tasks. The architecture had many more places with a border as clear as the CSV export.

The full record is in [AI_WORKFLOW.md](AI_WORKFLOW.md).
