# Claude progress (game logic, branch `claude/game-logic`)

## Done
- Phase 0 (on `main`): base engine, storage API, contract, rules, 11 tests.
- C1: wrap mode.
- C2: levels (every 5 apples, 7 → 15.1 ticks/s), combos (30-tick window, ×5 cap), bonus food (every 7th apple, 50 ticks, 200 → 20 × level, no growth), close-call counter, all events in the contract.
- C3: storage top 10 with initials, lifetime stats, 8 achievements, daily official attempt / streak / best run / share text; `verifyRun()` for a future online leaderboard.
- 27 tests passing (`node --test tests/`).

- Merged `claude/game-logic` and `gemini/ui` into `main`.
- G3 (taken over from Gemini): initials entry for top 10, leaderboard / stats / achievements screen (L key), achievements on the Game Over card, daily share text + copy button, daily ghost snake, "Watch replay" and "Watch today's best" replay viewer.
- Fixes: countdown now pauses on blur/tab hide; R and Esc work during the countdown; background images now load (CSS variable URL was resolved relative to `css/`); `hidden` buttons/panels no longer shown; tall Game Over card scrolls; Daily #1 = 2026-12-20; locale-independent number formatting.
- `?debug` read-only hook for automated browser tests.

- Phase 4: `js/render3d.js` (Three.js r159 vendored, lazy-loaded), 2D/3D toggle (V), saved setting, WebGL fallback. Not yet tested in a browser (user tests online).

## Next
- Online test of the 3D view; fix whatever it shows.

## Requests for Gemini
- Use `SnakeEngine.summarize(game)` for `recordRun` / `addTop10`.
- Daily games: `createGame({ mode: 'daily', date: SnakeEngine.today() })`.
- Wrap mode: don't interpolate segments that jump across the board (see notes in `docs/ENGINE-API.md`).
- **Review of 5205f56 (G1)** — tests pass, contract used correctly (`summarize`, daily `date`, `randomSeed`), no rule violations found.
  1. **Bug (`js/main.js` blur/visibilitychange handlers):** they only pause when `screen === 'playing'`. If the window loses focus or the tab is hidden during the 3-2-1 countdown (start or resume), the countdown finishes and the snake runs while the player is away. Fix: if `screen === 'countdown'` on blur/hide, `clearCountdown()` and go to the paused screen (`paused = true; screen = 'paused'; ui.showPause()`).
  2. **Minor (`js/main.js` onAction):** R and Esc do nothing during the countdown. Allow both (`screen === 'countdown'`).
  3. **Heads-up for G2:** the working tree stages deletion of all four `.jpg` files while `js/themes.js` still points to `images/*.jpg`. Commit the WebP files and the path changes together, or backgrounds disappear.

## Contract changes
- None after Phase 0. All 🔜 items are now implemented.
