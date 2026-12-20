# Claude progress (game logic, branch `claude/game-logic`)

## Done
- Phase 0 (on `main`): base engine, storage API, contract, rules, 11 tests.
- C1: wrap mode.
- C2: levels (every 5 apples, 7 → 15.1 ticks/s), combos (30-tick window, ×5 cap), bonus food (every 7th apple, 50 ticks, 200 → 20 × level, no growth), close-call counter, all events in the contract.
- C3: storage top 10 with initials, lifetime stats, 8 achievements, daily official attempt / streak / best run / share text; `verifyRun()` for a future online leaderboard.
- 27 tests passing (`node --test tests/`).

## Next
- Waiting for merge, then review Gemini's UI code.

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
