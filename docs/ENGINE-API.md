# Engine & Storage API (the contract between the two tracks)

This is the **only** interface between the game-logic track (Claude, `claude/game-logic`) and the UI track (Gemini, `gemini/ui`). The UI builds against exactly this. The logic track may add things but must not rename or remove anything here without a note in `progress/claude.md` under **Contract changes**.

Both files are classic scripts (no ES modules) and also load in Node:

```html
<script defer src="js/engine.js"></script>   <!-- window.SnakeEngine -->
<script defer src="js/storage.js"></script>  <!-- window.SnakeStorage -->
```

Status legend: ✅ implemented on `claude/game-logic` (on `main`, items added in Phases 1–3 return safe defaults until the merge).

---

## SnakeEngine

### Creating and running a game

| Function | Status | Description |
| :--- | :---: | :--- |
| `createGame({ mode, seed?, date?, cols?, rows? })` → `state` | ✅ | `mode`: `'classic'` \| `'wrap'` \| `'daily'`. Classic/wrap: pass `seed: SnakeEngine.randomSeed()`. Daily: pass `date: SnakeEngine.today()` (seed is derived from it, so a run that crosses midnight still counts for the day it started). Default board 30×20. Starts in status `'ready'` (nothing moves) |
| `start(state)` → `boolean` | ✅ | `'ready'` → `'playing'`. Call when the countdown ends |
| `queueTurn(state, dir)` → `boolean` | ✅ | `dir`: `'up'` \| `'down'` \| `'left'` \| `'right'`. Buffers up to 2 turns; rejects reversals/repeats. Accepted during `'ready'` and `'playing'` |
| `step(state)` → `events[]` | ✅ | Advance exactly one tick. Does nothing unless `'playing'` |
| `tickMs(state)` → `number` | ✅ | Milliseconds per tick at the current level (speeds up with level) |
| `randomSeed()` → `uint32` | ✅ | Seed for classic/wrap games |
| `dailySeed('YYYY-MM-DD')` → `uint32` | ✅ | Seed for the daily challenge |
| `today()` → `'YYYY-MM-DD'` | ✅ | Local date string |

The UI must **never** change `state` directly. Pause = simply stop calling `step()`.

### Recommended main loop (fixed tick, smooth drawing)

```js
let acc = 0, last = performance.now();
function frame(now) {
  const dt = Math.min(now - last, 100); // clamp after tab switches
  last = now;
  if (game.status === 'playing' && !paused) {
    acc += dt;
    while (acc >= SnakeEngine.tickMs(game)) {
      acc -= SnakeEngine.tickMs(game);
      handleEvents(SnakeEngine.step(game));
      if (game.status !== 'playing') break;
    }
  }
  const alpha = Math.min(acc / SnakeEngine.tickMs(game), 1); // 0..1 between ticks
  render(game, alpha);
  requestAnimationFrame(frame);
}
```

### `state` fields the UI may read

| Field | Status | Meaning |
| :--- | :---: | :--- |
| `mode`, `cols`, `rows`, `seed`, `date` | ✅ | Game setup (`date` only for daily) |
| `status` | ✅ | `'ready'` \| `'playing'` \| `'dead'` \| `'won'` |
| `tick` | ✅ | Ticks played |
| `timeMs` | ✅ | Time survived in game milliseconds (sum of tick durations; pauses don't count) |
| `dir` | ✅ | Current direction (for drawing the head's eyes) |
| `snake` | ✅ | `[{x, y}, ...]`, **head first**, grid coordinates |
| `prevSnake` | ✅ | Snake before the last step. Interpolate `prevSnake[i] → snake[i]` with `alpha`. When the snake grew, `snake` is one longer: draw the extra tail cell without interpolation |
| `food` | ✅ | `{x, y}` or `null` (only `null` after winning) |
| `bonus` | ✅ | `null` or `{ x, y, ticksLeft, lifetime, value }`. `value` = points if eaten now. Ring = `ticksLeft / lifetime` |
| `score`, `apples` | ✅ | |
| `level` | ✅ | 1–10 |
| `combo` | ✅ | Current multiplier 1–5 |
| `comboTicksLeft` | ✅ | Ticks left to keep the combo. Combo bar = `comboTicksLeft / SnakeEngine.CONFIG.comboWindow` |
| `maxCombo`, `bonusEaten`, `closeCalls` | ✅ | For the Game Over card / achievements |
| `deathCause` | ✅ | `'wall'` \| `'self'` \| `null` |

Constants: `SnakeEngine.CONFIG` (tuning numbers), `SnakeEngine.DIRS`, `SnakeEngine.OPPOSITE`.

### Events returned by `step()`

| Event | Status | Fields | Suggested reaction |
| :--- | :---: | :--- | :--- |
| `ate` | ✅ | `x, y, points, combo` | Particles, `+points` popup, eat sound (pitch by `combo`) |
| `died` | ✅ | `cause` | Shake, death sound, then Game Over card |
| `won` | ✅ | `bonus` | Victory screen |
| `levelUp` | ✅ | `level` | "LEVEL n" flash, sound |
| `comboUp` | ✅ | `combo` | Combo bar pulse |
| `comboLost` | ✅ | — | Combo bar fade |
| `bonusSpawned` | ✅ | `x, y, lifetime` | Jingle |
| `bonusEaten` | ✅ | `x, y, points` | Big popup, arpeggio |
| `bonusExpired` | ✅ | `x, y` | Fade out |

Unknown event types must be ignored safely by the UI.

### Replays and ghosts

| Function | Status | Description |
| :--- | :---: | :--- |
| `exportRun(state)` → `run` | ✅ | `{ version, mode, cols, rows, seed, inputs }`, small JSON, save it as-is |
| `createReplayer(run)` → `{ state, step(), done }` | ✅ | Step a recorded run tick by tick, e.g. a translucent ghost snake in Daily mode, or "Watch best run" |
| `replay(run)` → final `state` | ✅ | Instant full replay |
| `verifyRun(run, claimedScore)` → `{ valid, score, reason }` | ✅ | Re-simulates a run and checks the score (for a future online leaderboard) |

---

## SnakeStorage

All calls are safe when `localStorage` is blocked (they just don't persist).

| Function | Status | Returns |
| :--- | :---: | :--- |
| `getSettings()` | ✅ | `{ theme, sound, touch, view, reducedMotion }` |
| `setSettings(partial)` | ✅ | Updated settings (persisted) |
| `getBest(mode)` | ✅ | Number |
| `recordRun(summary)` | ✅ | Call **once** per finished run. See below |
| `addTop10(mode, initials, summary)` | ✅ | Rank 1–10 or `null`. Call after the player enters 3-letter initials |
| `getTop10(mode)` | ✅ | `[{ initials, score, apples, level, date }]`, best first |
| `getStats()` | ✅ | `{ runs, apples, ticks, timeMs, maxCombo, bonusEaten, wins, bestLength }` |
| `getDaily(date)` | ✅ | `{ played, officialScore, bestScore, bestRun, streak, totalPlayed, number }` |
| `dailyShareText(date)` | ✅ | Share string (empty until merged) |
| `getAchievements()` | ✅ | `[{ id, name, description, unlocked }]` |
| `reset()` | ✅ | Wipes all progress |

`summary` passed to `recordRun` / `addTop10`: always build it with **`SnakeEngine.summarize(game)`** ✅ when the game ends:

```js
const summary = SnakeEngine.summarize(game);
// { mode, score, apples, length, ticks, timeMs, level, maxCombo, bonusEaten,
//   closeCalls, won, run, date }
const result = SnakeStorage.recordRun(summary);
if (result.qualifiesTop10) { /* ask initials, then */ SnakeStorage.addTop10(summary.mode, initials, summary); }
```

`recordRun` result:

```js
{
  newBest: boolean,         // ✅ show "NEW BEST!"
  best: number,             // ✅
  qualifiesTop10: boolean,  // 🔜 if true, ask for initials, then addTop10()
  rank: number | null,      // 🔜
  unlocked: [{ id, name, description }], // 🔜 achievement toasts
  dailyOfficial: boolean    // 🔜 true if this was today's official daily attempt (show Share)
}
```

---

## Notes for the UI

- **Wrap mode interpolation:** when the head crosses an edge, `prevSnake[i]` and `snake[i]` are on opposite sides of the board. If the distance between them is more than 1 cell, draw at `snake[i]` without interpolating (or interpolate off the edge and clip).
- **Bonus food** never grows the snake and is not multiplied by the combo.
