# Build "Five of Me": a booth mini game for the Cloud9 x JetBrains hackathon

You are the lead engineer on a small browser game. Build it in milestones, in this repository. Talk to me in Russian, in plain words, because I may not know every technical term. Write all code, comments, UI text, README and docs in English, because the judges need English.

## 1. Context

- Hackathon: Sky's The Limit 2026, Cloud9 x JetBrains, Category 3 "Event Mini Game". Rules: https://cloud9.devpost.com/rules
- Submission deadline: Jan 12, 2027, 11:00 PST. I want to submit on Jan 11.
- The game runs on a laptop at a Cloud9 booth. Fans walk up, play for about 90 seconds and leave. Judges open the same game from a public link.
- Judged equally on: technological implementation, design, potential impact, quality of the idea, presentation.
- What judges check in this category: a complete loop (start, play, clear end screen), clean resets between players, responsiveness under repeated use, controls that need no tutorial, sessions under 3 minutes. A local leaderboard that works without Wi-Fi is a major plus.
- I work in WebStorm and run you inside it. The rules require at least one JetBrains tool.

## 2. The game in one paragraph

You must take a site in 12 seconds, alone against five guards, and you will probably fail. In the next round your previous attempt replays beside you as a teammate. By round five you are a full team of five, and every member is you. You win by coordinating with your own past: one copy distracts, one clears an angle, one captures the site.

The fantasy to protect in every decision: **"I am my own team."**

## 3. Rules

### Round structure
- A run has up to 5 rounds on one map. Each round lasts at most 12 s (720 ticks at 60 Hz).
- Every round starts from the identical state: same guards, same positions, same timings.
- Round N contains the live player plus N-1 clones. Each clone replays the inputs recorded in its own round.
- The run ends at the first won round, or after round 5.
- Between rounds: a transition of at most 1.5 s, with no clicks needed.

### Controls: mouse only (touch must work too)
- The character walks towards the cursor and faces it.
- Holding the button makes the character stop and shoot towards the cursor. You either move or shoot, never both.
- No keyboard is needed to play. The only text entry is the nick, also doable by mouse.

### Capture
- The site is a circle. While at least one living team member (live or clone) is inside, capture progress grows. It needs 2.5 s in total.
- Progress adds up across members and does not decay within the round. Two members inside do not capture faster.
- The team wins the moment progress is full, even if the live player is already dead.

### Combat
- Everyone dies from one hit. Shots are instant rays blocked by walls. No friendly fire, no collisions between team members.
- A team member must stand still for 0.2 s before the first shot; then 0.25 s between shots.
- A guard has a post, a facing direction, a vision cone and an optional simple patrol. When a guard sees a target it locks on and shows a clear aiming line for 0.4 s, then shoots.
- **A locked guard ignores everyone else until its target dies or leaves its sight.** This makes distraction work, and it is the heart of the game.
- If several targets become visible on the same tick, choose the nearest, then the lowest member index.

### Clones
- A clone replays inputs, not positions. It can therefore die earlier or survive longer than it did originally.
- When the live player dies, their recording ends. The round continues at 3x speed while any clone is alive and time remains.
- If a clone outlives its recording because you saved it, it stops and holds its last angle, automatically shooting a guard that enters a narrow cone in front of it. Saving your past self must feel rewarding: give it a small distinct visual cue.

### Score
Ranking, in this order:
1. Won runs rank above lost runs.
2. Won runs: fewer team members used (1-5), then lower winning-round time in ticks.
3. Lost runs: more guards eliminated in the best round, then higher best capture progress.
4. Still equal: the earlier run ranks higher.

Show a win as "3 of me - 8.42 s".

All numbers in this section are starting values. Keep them in one config file, because we will tune them.

## 4. Architecture

Stack: TypeScript (strict), Phaser, Vite, Vitest, Playwright, `idb`, `vite-plugin-pwa`. Take current stable versions, check that they work together before building on them, and pin them in the lockfile. If two are incompatible, choose the newest pair that works and tell me. No backend, no accounts, no analytics, no paid services, no runtime calls to other domains. Ask before adding any other runtime dependency.

```
src/
  sim/        pure game logic, no Phaser, no DOM
  replay/     input recording, encoding, playback
  board/      leaderboard: ranking, storage, CSV export
  scenes/     Phaser scenes: Attract, Play, Results, Board, Admin
  render/     drawing of the sim state, effects
  audio/      sounds synthesised with Web Audio
  maps/       map data as JSON plus a validator
  config.ts   all tuning numbers
tests/        unit, determinism and browser tests
docs/         ARCHITECTURE.md, AI_WORKFLOW.md, METHODOLOGY.md
```

### Determinism: the most important technical requirement
Clones, replays and the leaderboard all depend on it.
- The sim is a pure function: `step(state, inputs) -> state`, at a fixed 60 Hz. Mutating internally for speed is fine if the result is identical.
- Rendering uses an accumulator and interpolates. The sim never reads frame time.
- Inside `src/sim` do not use `Math.random`, `Date`, `performance`, Phaser physics, or `Math.sin/cos/tan/atan2/pow/hypot`, whose results may differ between browsers. Use vectors, dot products and `Math.sqrt`. Compare cone angles by precomputed cosines stored as constants. Enforce this with a lint rule or a test that scans the folder.
- Iterate over arrays in a fixed order.
- Quantise the cursor to integer map units at capture time, and feed the sim only the quantised value. An input for one tick is `{x, y, fire}`.
- If the tab is hidden or stalls, pause. Do not simulate a burst of missed ticks.
- Provide `hashState(state)` for tests.

### Data stored for a run
```ts
interface Run {
  id: string;
  nick: string;            // one or more characters, A-Z or 0-9
  won: boolean;
  members: number;         // 1-5, team size in the final round
  timeTicks: number;       // winning round; 720 if lost
  kills: number;           // best round
  captureTicks: number;    // best round
  mapId: string;
  simVersion: number;      // bump whenever sim behaviour changes
  createdAt: number;       // epoch ms, for display and the "today" filter only
  source: "player" | "demo";
  rounds: Uint8Array[];    // encoded inputs per round
}
```
Encode inputs compactly (delta or run-length) and test the round trip.

## 5. Leaderboard

- Stored in IndexedDB on the device, works fully offline and survives reloads. If storage is unavailable, fall back to memory and show a small notice. The game must never fail because of storage.
- Tabs: "Today" (local date) and "All time". Separate per map and per `simVersion`.
- After a run show the position at once ("You are #7 of 43 today"), then ask for a nick of any length, picked from a grid of letters or typed. Skipping saves the run as "YOU".
- Show the top 10. If the player is lower, add their own row beneath.
- Reject offensive nicks with a local blocklist that also finds bad words inside longer nicks.
- **Verification:** before a run is saved, re-simulate its inputs and store the re-simulated result, not the one reported by the UI. Be honest in the docs: this protects against bugs and simple tampering, not against a determined cheater on their own device.
- **Watch replay:** any leaderboard row can be played back. The attract screen loops the best run of the day.
- **Beat the champion:** optional mode after a loss or from the board. The leader's winning team is shown as a faint outline, simulated in a separate world so it cannot affect the player's run.
- **Demo rows:** a fresh browser has an empty board, so ship 3 sample runs per level, mostly wins. They must be real recorded runs that pass verification, visibly labelled DEMO, never counted in "of 43 today", and never presented as real visitors or professional players.
- **Admin screen**, opened by holding a corner for 3 s: delete a row, clear today (with confirmation), export CSV, choose the active map, toggle sound.

## 6. Booth behaviour

- Flow: Attract -> (one click) -> Play -> Results -> Nick -> Board -> Attract.
- Return to Attract after 10 s without input on Results, Nick and Board, or 15 s during Play. An abandoned run is not saved.
- No state may leak from one player to the next. Destroy and recreate all run state on each start.
- Fullscreen button, 16:9 layout scaled to any window, readable from two metres away.
- Block the context menu, text selection and accidental scrolling.
- Installable PWA. After the first load everything works offline, including fonts and sounds.
- Teach by doing: in round 1, show two short prompts beside the character ("Move the mouse", "Hold to shoot") that vanish once done. No tutorial screen.

## 7. Look and sound

- Top-down, minimal and geometric. Dark floor, light walls, one strong colour per team member, and one separate colour reserved for guards and danger.
- Do not rely on colour alone: number the clones 1-5 and give guards a different shape.
- The aiming line, the capture ring and the timer are the three most readable things on screen.
- The final replay of the winning round is the payoff. Play it once at normal speed with all routes drawn as trails, skippable by a click.
- Juice in moderation: short hit pause, small shake, crisp sounds. Respect `prefers-reduced-motion`.
- Everything is original. Do not use or imitate names, characters, maps, abilities, sounds or art from VALORANT, League of Legends or any other game. Fonts must be open-licensed and bundled, with their licence files.
- Cloud9 and JetBrains names may appear only if nothing suggests that they own or endorse the game. Do not add their logos unless I supply the files.

## 8. Milestones

Work on one milestone at a time. At the end of each: run the checks, commit locally, tell me in Russian what to try and what you are unsure about, and **stop and wait for my reply**.

**M1. Is it fun?** One map, grey shapes, mouse control, guards with lock-on, clones, capture, win and loss, and instant restart. Include the determinism tests from the start. No menus, sound, leaderboard or polish. This decides whether the idea lives, so get the feel right.

**M2. Leaderboard and replays.** Scoring, storage, nick picker, board, verification, watching a replay, demo rows.

**M3. Content and balance.** Three maps with different ideas (distraction, crossfire, timing), a map validator, the tuning pass, and a hidden developer panel for tuning values live.

**M4. Menus, sound, pause and booth behaviour.** Intro and main menu, pause, settings, synthesised sound and music, the winning round with trails, Beat the champion, idle resets, admin screen, PWA. The simulation, the maps and `SIM` stay as they are.

**M5. New artwork, new enemies and nine levels.** The pictures from `art/` for units, walls, floor and menus. Four kinds of guards: Sentry, Shield, Sniper and Scout. Nine levels, one of them with two sites, played in order (Challenge) or freely (Free Play), with progress kept on the device. New demo runs and a new `SIM.version` at the end.

**M6. Replay value.** Stars, titles, a friend challenge and more reasons to play again. Details follow when M5 is accepted.

**M7. Submission.** README, MIT licence, GitHub Pages build with the correct base path, docs, a 3-minute video script, and a draft of the Devpost text.

If time runs short, cut in this order: Beat the champion, third map, developer panel. Never cut determinism tests, clean resets, the leaderboard or the final replay.

## 9. Definition of done

Automated:
- The same inputs give the same state hash at every tick on repeated runs in Node, and the same final hash in Chromium, Firefox and WebKit through Playwright.
- A recorded run gives the same result after encoding, storing, loading and replaying.
- Unit tests cover lock-on, target choice, clones that outlive their recording, a win after the live player's death, capture adding up across members, and every ranking tie-break.
- Every map has a committed input recording that wins with 5 members or fewer, proving that it is winnable.
- A Playwright test plays 50 runs in a row, abandoning some midway. There are no console errors, state is clean at each start, and memory does not keep growing.
- The production build loads and plays with the network disabled after the first visit.

By people, with me:
- A new player understands the controls within 10 seconds without help.
- A whole run including the replay takes about 90 s and never more than 3 minutes.
- Target: roughly half of first-time players win by round 5, and winning with 1 member is possible but rare.

Report real results. If a check fails or was not run, say so. Do not weaken a test to make it pass.

## 10. Working rules

- Before writing code, reply with a short plan for M1, any contradictions you found in this brief, and at most 3 questions. If nothing blocks you, choose sensible defaults, list them and start.
- Save the lasting rules from this brief in `CLAUDE.md`, and the full brief in `docs/BRIEF.md`.
- Make small commits with clear messages. Commit locally without asking. Create a remote, push, publish or deploy only after I say so.
- Keep `docs/AI_WORKFLOW.md` as an honest log: date, task, which tool did it (you, Junie, JetBrains Air or a person), what worked, what had to be fixed. Never record use of a JetBrains tool that did not happen. If you do not know, ask me.
- Remind me at the end of each milestone to take a WebStorm screenshot, and suggest one self-contained task that is suitable for Junie.
- Commit useful shared project settings from `.idea`, but no personal files (such as `workspace.xml`), secrets or keys.
- When something feels wrong in play, prefer changing a number in `config.ts` over adding a feature.

Start with the M1 plan.
