# AI workflow log

An honest record of which tool did what. Tools are logged only when they were really used.

| Date | Task | Tool | What worked | What had to be fixed |
|---|---|---|---|---|
| 2026-12-23 | Project brief and description | Person, with AI help (which tool: to be confirmed) | Clear rules and milestones | Guard distraction and shot range were underspecified, see below |
| 2026-12-23 | M1: simulation core, config, map, balance bots | Claude Code (lead, in the Claude desktop app) | Pure simulation separated from drawing from the start | First guard numbers were far too hard: bots won 0 to 5% of runs. Vision range went from 520 to 430 and aiming time from 0.4 s to 0.5 s |
| 2026-12-23 | M1: drawing, scene, mouse input | Claude Code subagent (`coder`) | Built in parallel against shared types | |
| 2026-12-23 | M1: unit, determinism and browser tests | Claude Code subagent (`tester`) | Written from the rules, not from the implementation. Found that guards could be shot from just outside their vision | Shot range went from 420 to 390, with a test that keeps it inside guard vision |
| 2026-12-23 | M1: code review of simulation and scene | Claude Code subagent (`reviewer`) | Confirmed the sniping bug on the real map and found three input bugs the tests had missed | On touch, the second finger never shot while the starting finger stayed down; a press after losing focus could be ignored; clicks on the black bars did nothing. All fixed, with tests |

## Decisions made during M1
- After a kill or a lost target, a guard keeps watching that direction for 0.75 s. Without this,
  distraction would last only as long as the aiming time.
- Members shoot slightly less far than guards see, so guards cannot be sniped from safety.
- Bots compare settings, they do not predict people. With the current numbers they win 3%
  (novice), 25% (average) and 47% (strong) of runs, never alone.
- Known and left as is: a guard can be hit when only its edge shows around a corner, although it
  sees only members whose centre is in view.
