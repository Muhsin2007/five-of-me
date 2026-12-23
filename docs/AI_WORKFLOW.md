# AI workflow log

An honest record of which tool did what. Tools are logged only when they were really used.

| Date | Task | Tool | What worked | What had to be fixed |
|---|---|---|---|---|
| 2026-12-23 | Project brief and description | Person, with AI help (which tool: to be confirmed) | Clear rules and milestones | Guard distraction and shot range were underspecified, see below |
| 2026-12-23 | M1: simulation core, config, map, balance bots | Claude Code (lead, in the Claude desktop app) | Pure simulation separated from drawing from the start | First guard numbers were far too hard: bots won 0 to 5% of runs. Vision range went from 520 to 430 and aiming time from 0.4 s to 0.5 s |
| 2026-12-23 | M1: drawing, scene, mouse input | Claude Code subagent (`coder`) | Built in parallel against shared types | |
| 2026-12-23 | M1: unit, determinism and browser tests | Claude Code subagent (`tester`) | Written from the rules, not from the implementation | |

## Decisions made during M1
- After a kill or a lost target, a guard keeps watching that direction for 0.75 s. Without this,
  distraction would last only as long as the aiming time.
- Members shoot slightly less far than guards see, so guards cannot be sniped from safety.
