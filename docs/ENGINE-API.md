# Python Rush: Engine, Storage and Online API

This is the contract between the game logic and the UI. The UI codes against exactly this, never against internals. Anything may be added; renaming or removing something needs a note in `progress/claude.md`.

All logic files are classic scripts (no ES modules). The pure ones also load in Node with `require()`:

```html
<script defer src="js/levels.js"></script>   <!-- window.SnakeLevels  (level maps, data only) -->
<script defer src="js/engine.js"></script>   <!-- window.SnakeEngine  (rules, pure) -->
<script defer src="js/bot.js"></script>      <!-- window.SnakeBot     (title-screen demo player) -->
<script defer src="js/storage.js"></script>  <!-- window.SnakeStorage (localStorage) -->
<script defer src="js/online.js"></script>   <!-- window.SnakeOnline  (world leaderboard client) -->
```

---

## SnakeEngine

### Modes and speeds

| Mode | Board | Rules |
| :--- | :--- | :--- |
| `classic` | 30×20 | Walls kill |
| `wrap` | 30×20 | Edges wrap around |
| `daily` | 30×20 | Classic rules, seed from the date, always **Rush** speed |
| `levels` | 30×20 + obstacles | 10 maps (`SnakeLevels`); eat `goal` apples to finish; obstacles kill |
| `cube` | 6 faces of 8×8 | The snake crawls over the surface of a cube. **3D view only**. Turns are relative (`left`/`right`) |

| Speed | Ticks/s | Score × |
| :--- | :---: | :---: |
| `slow` | 6 | 1 |
| `normal` (default) | 9 | 2 |
| `fast` | 12 | 3 |
| `turbo` | 15 | 4 |
| `rush` | 6, +0.3 per apple, max 18 | 3 |

`SnakeEngine.MODES` and `SnakeEngine.SPEEDS` list the ids; `SnakeEngine.CONFIG.speeds` holds the numbers.

### Creating and running a game

| Function | Description |
| :--- | :--- |
| `createGame({ mode, seed?, date?, speed?, stage? })` → `state` | Classic/wrap/levels/cube: pass `seed: SnakeEngine.randomSeed()`. Daily: pass `date: SnakeEngine.today()` (the seed comes from the date, speed is forced to `rush`). Levels: `stage` 1–10. Starts in status `'ready'` |
| `start(state)` → `boolean` | `'ready'` → `'playing'`. Call when the countdown ends |
| `queueTurn(state, dir)` → `boolean` | Flat boards: `'up'` \| `'down'` \| `'left'` \| `'right'`, reversals and repeats rejected. Cube: only `'left'` / `'right'`, relative to the heading. Buffers up to 2 turns |
| `step(state)` → `events[]` | Advance exactly one tick. Does nothing unless `'playing'` |
| `tickMs(state)` / `tickRate(state)` | Milliseconds per tick / ticks per second right now (Rush speeds up as you eat) |
| `randomSeed()`, `dailySeed('YYYY-MM-DD')`, `today()` | Seeds and the local date |
| `cellKey(cell)`, `sameCell(a, b)` | Helpers that work for flat and cube cells |

The UI must **never** change `state` directly. Pause = stop calling `step()`.

### Main loop (fixed tick, smooth drawing)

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
  render(game, Math.min(acc / SnakeEngine.tickMs(game), 1)); // alpha 0..1 between ticks
  requestAnimationFrame(frame);
}
```

### `state` fields the UI may read

| Field | Meaning |
| :--- | :--- |
| `mode`, `speed`, `seed`, `date` | Setup (`date` only for daily) |
| `cols`, `rows` | Flat board size (30×20) |
| `size` | Cube edge in cells (8), cube mode only |
| `stage`, `goal` | Levels mode: level number and apples needed to finish |
| `obstacles` | `[{x, y}]` blocked cells (levels mode; empty otherwise) |
| `status` | `'ready'` \| `'playing'` \| `'dead'` \| `'won'` |
| `tick`, `timeMs` | Ticks played; game time in ms (pauses don't count) |
| `dir` | Current direction. Cube: see `dirVec` |
| `dirVec` | Cube only: heading as a unit vector `{x, y, z}` |
| `snake` | Cells, **head first**. Flat cells are `{x, y}`. Cube cells are `{x, y, z, nx, ny, nz}`: lattice position plus the outward normal of the face it is on |
| `prevSnake` | Snake before the last step: interpolate `prevSnake[i] → snake[i]` by alpha. If the snake grew, draw the extra tail cell as is. If two cells are more than one apart (wrap edge), don't interpolate |
| `food` | A cell, or `null` after winning |
| `bonus` | `null` or a cell plus `{ ticksLeft, lifetime, value }` (`value` = points if eaten now) |
| `score`, `apples`, `level` | `level` 1–10 rises every 5 apples and multiplies apple points (it no longer changes speed) |
| `combo`, `comboTicksLeft` | Multiplier 1–5; bar = `comboTicksLeft / CONFIG.comboWindow` |
| `maxCombo`, `bonusEaten`, `closeCalls` | For the Game Over card and achievements |
| `deathCause` | `'wall'` \| `'self'` \| `'obstacle'` \| `null` |

Scoring: apple = 10 × level × combo × speed multiplier. Bonus food = level × (200 decaying to 20) × speed multiplier. Finishing a level = 500 × stage × speed multiplier. Filling the board = 10 000.

### Events returned by `step()`

Every event with a position has `x, y` and a full `cell` (use `cell` for cube mode).

| Event | Fields | Reaction |
| :--- | :--- | :--- |
| `ate` | `cell, points, combo` | Particles, `+points` popup, sound pitched by combo |
| `died` | `cause` | Shake, sound, then Game Over card |
| `won` | `bonus, reason` (`'goal'` level finished \| `'board'` board filled) | Victory card |
| `levelUp` | `level` | "LEVEL n" flash |
| `comboUp` / `comboLost` | `combo` / — | Combo bar pulse / fade |
| `bonusSpawned` | `cell, lifetime` | Jingle |
| `bonusEaten` | `cell, points` | Big popup |
| `bonusExpired` | `cell` | Fade out |

Unknown event types must be ignored.

### Replays and verification

| Function | Description |
| :--- | :--- |
| `exportRun(state)` → `run` | `{ version, mode, speed, stage, cols, rows, seed, date, inputs }`: small JSON, the inputs are `[tick, dir]` |
| `createReplayer(run)` → `{ state, step(), done }` | Step a recorded run tick by tick (ghosts, "Watch replay") |
| `replay(run, maxTicks?)` → final `state` | Instant full replay |
| `verifyRun(run, claimedScore, maxTicks?)` → `{ valid, score, status, reason, state }` | Re-plays a run and checks it finished with that score. Used by the server |
| `summarize(state)` → `summary` | `{ mode, speed, stage, score, apples, length, ticks, timeMs, level, maxCombo, bonusEaten, closeCalls, won, run, date }` |

`CONFIG.runVersion` (now 2) must go up whenever a rule change would make old runs replay differently.

---

## SnakeLevels

`SnakeLevels.LEVELS[i]` = `{ name, goal, map }` (map: 20 strings of 30 chars, `#` = obstacle). `SnakeLevels.count` = 10. `SnakeLevels.obstacles(stage)` → `[{x, y}]`. The snake starts at (6,10) heading right; tests check every map is connected and has no dead ends.

## SnakeBot

`SnakeBot.choose(state)` → a direction for `queueTurn`, or `null` to keep going. Plays all modes (good enough to look alive, not perfect). Used only for the title-screen demo, which is off when reduced motion is on and never records anything.

---

## SnakeStorage

All calls are safe when `localStorage` is blocked (they just don't persist). Key: `snake.v1`.

| Function | Returns |
| :--- | :--- |
| `getSettings()` / `setSettings(partial)` | `{ theme, sound, touch, view, reducedMotion, speed, initials? }` |
| `getBest(mode)` | Number |
| `recordRun(summary)` | Call **once** per finished run. `{ newBest, best, qualifiesTop10, rank, unlocked, dailyOfficial }` |
| `addTop10(mode, initials, summary)` | Rank 1–10 or `null`. Levels runs never enter the top 10 |
| `getTop10(mode)` | `[{ initials, score, apples, level, speed, date }]`, best first |
| `getLevels()` | `{ unlocked, best: { '1': score, ... } }`: finishing a level unlocks the next |
| `getStats()` | `{ runs, apples, ticks, timeMs, maxCombo, bonusEaten, wins, bestLength }` |
| `getDaily(date)` | `{ played, officialScore, bestScore, bestRun, streak, totalPlayed, number }` |
| `dailyShareText(date)` | "Python Rush Daily #n" share text, or `''` |
| `getAchievements()` | `[{ id, name, description, unlocked }]` (10 achievements) |
| `reset()` | Wipes all progress |

```js
const summary = SnakeEngine.summarize(game);
const result = SnakeStorage.recordRun(summary);
if (result.qualifiesTop10) { /* ask initials, then */ SnakeStorage.addTop10(summary.mode, initials, summary); }
```

---

## SnakeOnline and `/api/scores` (world leaderboard)

Client (`js/online.js`):

| Function | Description |
| :--- | :--- |
| `available()` → `Promise<boolean>` | `false` on `file://`, on hosts without the API, or before the database is set up. The UI then hides the World tab and the post form |
| `top(mode, date?)` → `Promise<entries>` | `[{ rank, initials, score, apples, level, speed, date }]`, top 20 |
| `submit(initials, summary)` → `Promise<{ score, rank }>` | Rejects with `err.status` 409 (already posted), 422 (run rejected), 429 (too many posts) |
| `WORLD_MODES` | `['classic', 'wrap', 'cube', 'daily']` (levels has no world board) |

Server (`api/scores.js` → `server/leaderboard.js`, a Vercel function with no npm packages):

- `GET /api/scores?mode=classic|wrap|cube|daily[&date=YYYY-MM-DD]` → `{ mode, date, entries }`. Cached 15 s at the edge.
- `POST /api/scores` with `{ initials, score, run }` re-plays the run with `verifyRun` and stores the **engine's** score. It rejects non-standard boards, levels runs, daily runs more than one day from today (UTC), the same run twice, and more than 6 posts a minute per IP. Each board keeps its top 100; daily boards expire after 8 days.
- Storage: Upstash Redis over REST. Env `KV_REST_API_URL` + `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`). Without them every call returns 503 and the game stays local-only.
