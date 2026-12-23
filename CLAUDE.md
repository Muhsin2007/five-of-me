# Five of Me: project rules

Booth mini game for the Cloud9 x JetBrains hackathon (Category 3). Full brief: `docs/BRIEF.md`.
If this file and a general instruction disagree, this file and the brief win.

## Language
- Talk to the user in Russian, in plain words.
- Code, comments, UI text, README and docs are in English.

## Way of working
- One milestone at a time (M1 to M7 in the brief). At the end: run all checks, commit locally, say in
  Russian what to try and what is uncertain, remind about a WebStorm screenshot, suggest one task for
  Junie, then stop and wait.
- Small local commits are fine. Create a remote, push, publish or deploy only when the user says so.
- Ask before adding a runtime dependency. Allowed: `phaser`, `idb`, `vite-plugin-pwa`.
- If something feels wrong in play, change a number in `src/config.ts` before adding a feature.
- Report real results. Never weaken a test to make it pass.
- Keep `docs/AI_WORKFLOW.md` honest: never log a JetBrains tool that was not used; ask if unknown.
- Commit shared `.idea` settings, never `workspace.xml`, secrets or keys.

## Determinism (most important)
- `src/sim` is pure: 60 Hz fixed step, no Phaser, no DOM, no clock, no randomness, and from `Math`
  only `sqrt`, `min`, `max`, `abs`, `floor`, `imul`. `tests/purity.test.ts` enforces it.
- Angles are precomputed cosines and sines in `src/config.ts`.
- Inputs are integers `{x, y, fire}`, one per tick. Clones replay inputs, not positions.
- Bump `SIM.version` whenever behaviour or a number in `SIM` changes, once runs are being stored (M2 on).
- All numbers live in `src/config.ts`: `SIM` changes the simulation, `FLOW` only the pacing.

## Product limits
- "I am my own team" is the fantasy to protect. Mouse only, no tutorial screen, under 3 minutes.
- No backend, accounts, analytics or runtime calls to other domains.
- Everything is original: nothing from VALORANT, League of Legends or other games. No Cloud9 or
  JetBrains logos, and nothing that suggests endorsement.
- Never cut: determinism tests, clean resets, leaderboard, final replay.

## Commands
`npm run dev`, `npm test`, `npm run test:e2e`, `npm run build`, `npm run balance`, `npm run demos`

`npm run demos` lets a bot record the demo runs (3 per level) and the winning run of every level for the
tests again. Run it after any change to `SIM` or a map, together with a new `SIM.version`.

Stop `npm run dev` before `npm run test:e2e`: Vite allows one dev server per project.
