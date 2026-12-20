# Snake Game — Technical Analysis & Improvement Roadmap

> **Scope:** Complete audit of the existing 2D vanilla HTML/CSS/JS game (Sections 1–5), followed by a game-first roadmap (Sections 6–14): a deterministic engine, scoring and progression, menus and high scores, Daily Challenge, game feel and mobile support, then a **3D tabletop view (Phase 4)** built on the same engine. See *Revision History* at the end for what changed in Rev 2.

---

## 1. Executive Summary

This is a clean, lightweight vanilla HTML/CSS/JavaScript 2D Snake game that works out of the box with zero build step and zero dependencies. Its core appeal is simplicity (~429 lines of code total across 8 text files). However, the current implementation carries several **classic Snake gameplay bugs**, **~99% duplicated code across three theme files**, **invalid/broken CSS & HTML**, **serious color-contrast and responsiveness gaps**, and an **image payload ~330× larger than the codebase itself**.

### Health Scorecard

| Dimension | Rating | Summary |
| :--- | :---: | :--- |
| **Gameplay Correctness** | 3 / 10 | Off-by-one wall check, double-key 180° self-kill, food spawning on snake, instant Game Over if food spawns on the start cell, delayed eat check, no win state |
| **Controls & Game Feel** | 4 / 10 | `keyup` latency, no input buffer, Arrow keys scroll the page, blocking `alert()`, no pause/instant restart, no touch controls |
| **Visuals & Accessibility** | 3 / 10 | Fixed `1125×450` canvas overflows small screens; blue-on-black contrast is 2.44:1; red-vs-green colorblind clash (1.28:1); missing overlay on Themes 2 & 3 |
| **Performance & Assets** | 3 / 10 | `images/` is **3.47 MiB** (vs. **10.8 KB** of code); `bg1.jpg` is 6016×4000 (2.2 MiB); `bg3.jpg` (469 KB) is unused; `window.onload` blocks start until all images finish |
| **Code Architecture** | 3 / 10 | `snake.js`, `snake2.js`, and `snake3.js` are 100% identical except for **1 line**; 3 separate HTML files force full-page reloads on theme switch and replay |
| **Maintainability** | 4 / 10 | Global `var` state, loose equality (`==`/`!=`), stale comments, mixed CRLF/LF endings, no linter/formatter/tests |
| **Features & Replayability** | 2 / 10 | No score counter, no high score, no speed progression, no sound, no difficulty/modes, no start or game-over UI |

---

## 2. Repository & Architecture Snapshot

### File Inventory

| File | Lines | Size | Notes |
| :--- | ---: | ---: | :--- |
| `README.md` | 2 | 65 B | Minimal description (LF) |
| `index.html` | 18 | 671 B | Theme 1 (`tree.jpg`, `.one`, `.board`, `snake.js`), title `Snake Game By Lukie` (CRLF) |
| `index2.html` | 18 | 629 B | Theme 2 (`bg1.jpg`, `.two`, `.board2`, `snake2.js`), title `Snake Game` (CRLF, no trailing newline) |
| `index3.html` | 18 | 630 B | Theme 3 (`bg2.jpg`, `.three`, `.board3`, `snake3.js`), title `Snake Game` (CRLF, no trailing newline) |
| `snake.css` | 70 | 1,532 B | Shared stylesheet with several invalid/dead rules (CRLF) |
| `snake.js` | 101 | 2,503 B | Food color: `"white"` (CRLF, no trailing newline) |
| `snake2.js` | 101 | 2,503 B | Identical to `snake.js` except line 43: `"green"` (CRLF, no trailing newline) |
| `snake3.js` | 101 | 2,502 B | Identical to `snake.js` except line 43: `"blue"` (CRLF, no trailing newline) |
| **Total Code** | **429** | **11,035 B (~10.8 KB)** | **Zero dependencies** |

### Image Inventory

| Asset | Dimensions | Size | Format | Status |
| :--- | :---: | ---: | :--- | :--- |
| `images/tree.jpg` | 1920 × 1195 | 194 KB (197,744 B) | Baseline JPEG | Used by `index.html` (fits magenta border well) |
| `images/bg1.jpg` | **6016 × 4000** | **2.2 MiB (2,308,277 B)** | Progressive JPEG | Used by `index2.html` — 24 MP raw photo, heavily oversized |
| `images/bg2.jpg` | 2200 × 1992 | 641 KB (655,694 B) | Progressive JPEG | Used by `index3.html` — bright blue sky reduces title legibility |
| `images/bg3.jpg` | 2200 × 1283 | 470 KB (480,627 B) | Progressive JPEG | **Unused orphan file** (depicts Purdue University archway) |
| **Total Images** | — | **3.47 MiB (3,642,342 B)** | — | **~330× the size of the entire codebase** |

### Exact Duplication Finding & Git History

A unified diff confirms `snake.js`, `snake2.js`, and `snake3.js` differ by **exactly one line** (line 43):

```diff
--- snake.js
+++ snake2.js
-    context.fillStyle="white";
+    context.fillStyle="green";
--- snake.js
+++ snake3.js
-    context.fillStyle="white";
+    context.fillStyle="blue";
```

From `git log --stat`:
- **Jan 16, 2024** (`1855ef5`): Initial upload created 3 HTML pages pointing at 1 shared `snake.js` + 4 images.
- **Jan 20, 2024** (`cc80ddc`): Updated `index.html`.
- **Aug 24, 2024** (`91fb64f`): UI/theme update duplicated `snake.js` into `snake2.js` and `snake3.js` solely to vary food color, and updated `snake.css` and all three HTML files.

This explains why every bug below exists identically in all three files — and why unifying them before adding features is the single highest-leverage improvement.

---

## 3. Deep Bug & Edge-Case Audit

All bugs below apply equally to `snake.js`, `snake2.js`, and `snake3.js`.

### P0 — Critical Gameplay Bugs

#### 3.1 Off-by-one wall collision (`snake.js:67`)
```js
if (snakeX < 0 || snakeX > cols * blockSize || snakeY < 0 || snakeY > rows * blockSize)
```
- Board dimensions are `45 × 25 = 1125 px` wide and `18 × 25 = 450 px` tall.
- Valid top-left cell coordinates are `x ∈ [0, 1100]` and `y ∈ [0, 425]`.
- Because `>` is used instead of `>=`, the snake survives one full tick **completely off-screen** at `x = 1125` or `y = 450` before dying on the following tick (`1150` / `475`).
- **Fix:**
  ```js
  if (snakeX < 0 || snakeX >= cols * blockSize || snakeY < 0 || snakeY >= rows * blockSize)
  ```

#### 3.2 Rapid double-keypress 180° self-kill (`snake.js:79-96`)
```js
function changeDirection(e){
    if (e.code == "ArrowUp" && velocityY != 1) {
        velocityX = 0;
        velocityY = -1;
    }
    ...
    else if (e.code == "ArrowLeft" && velocityX != 1) {
        velocityX = -1;
        velocityY = 0;
    }
```
- `velocityX`/`velocityY` are mutated immediately on every event rather than validated against the **direction of the last simulation tick**.
- **Repro:** While moving Right (`vx = 1, vy = 0`), press `ArrowUp` then `ArrowLeft` within a single 133.3 ms tick. The first press sets `vx = 0, vy = -1`; the second sees `vx !== 1` as `true` and sets `vx = -1, vy = 0`. On the next tick, the head reverses straight into `snakeBody[0]` and dies instantly.
- **Fix:** Maintain a small FIFO input queue (max 2 buffered directions) and validate each queued direction against the *previous queued or last-executed* direction. That both prevents 180° suicides **and** makes fast cornering feel crisp and responsive (e.g., quick U-turns around tight walls).

#### 3.3 Food spawns inside the snake body & head (`snake.js:98-101`)
```js
function placeFood(){
    foodX = Math.floor(Math.random() * cols) * blockSize;
    foodY = Math.floor(Math.random() * rows) * blockSize;
}
```
- Never checks overlap with `(snakeX, snakeY)` or any segment in `snakeBody`.
- On initial load, food can spawn directly on the starting head `(125, 125)`; this does not just get eaten, it **kills the player** (see 3.4).
- During play, food can spawn underneath the snake body (invisible or unfairly placed).
- **Important edge case:** A naive `do { ... } while (collides)` retry loop will **freeze the browser tab** if the player fills all `45 × 18 = 810` cells.
- **Fix:** Collect all free cells (or maintain a free-cell set) and pick a uniform random index; if `freeCells.length === 0`, trigger a **Victory** state.

#### 3.4 Instant Game Over when food spawns on the starting cell (`snake.js:46-56, 71-76`)
- The snake starts **stationary** (`velocityX = velocityY = 0`) at `(125, 125)`, and `placeFood()` can choose that same cell (1 in 810 page loads).
- First tick: the head is on the food, so `snakeBody.push(...)` runs and then `snakeBody[0] = [snakeX, snakeY]`. The head does not move (velocity is 0), so it now sits on its own body segment, and the self-collision check fires: **"Game Over" before the player presses any key.**
- **Verified** by running `snake.js` in Node with the food forced onto the start cell: `gameOver === true` after one tick with no input.
- **Fix:** Never spawn food on the snake (3.3), and don't run ticks until the first direction key (or start the snake already moving).

#### 3.5 Inverted Update/Draw order (`snake.js:40-64`)
1. Draws background and food at `(foodX, foodY)`.
2. Checks `if (snakeX == foodX && snakeY == foodY)` using the **previous** tick's head position, calls `snakeBody.push([foodX, foodY])`, and runs `placeFood()`.
3. Shifts `snakeBody`. The pushed value is overwritten, but that is the intended growth pattern: `.push` adds one slot, the shift moves every segment up, and the tail keeps its old position. Growth works correctly; it is just hard to read.
4. Moves the head and draws the snake **after** food was already drawn, creating a 1-frame ghost food artifact when eaten and delaying the newly spawned food until the next tick.
5. Draws the snake **before** checking wall collision, leaving the head clipped/off-canvas behind the game-over alert.
- **Fix:** Strictly separate `step()` (read queued direction → compute next head → check wall/self collisions → advance body → check food & spawn next food → check win) from `render()` (clear → draw grid → draw food → draw snake). Also track coordinates in **grid units** (`0..cols-1`, `0..rows-1`) and multiply by `cellSize` only during rendering.

---

### P1 — High-Impact UX & Reliability Bugs

#### 3.6 `keyup` latency & missing `preventDefault()` (`snake.js:31`)
- Listening on `keyup` delays every turn until the key is **released**, adding ~60–150 ms of perceived input lag and feeling sluggish on taps.
- Arrow keys (and future `Space` pause) do not call `e.preventDefault()`, so on shorter viewports pressing `ArrowUp` / `ArrowDown` scrolls the entire browser window mid-game.
- **Fix:** Switch to `keydown`, ignore key-repeat (`if (e.repeat) return;`), and call `e.preventDefault()` for game keys (`Arrow*`, `Space`).

#### 3.7 Blocking `alert()`, unstopped `setInterval`, & stale timing comment (`snake.js:33, 67-76`)
- `setInterval(update, 1000/7.5)` is **never cleared** on game over; the loop keeps executing ~7.5×/sec indefinitely in the background.
- Line 33's comment says `//100 milliseconds`, whereas `1000 / 7.5` is actually **133.33 ms** (7.5 ticks/sec).
- Boundary check and self-collision check are separate `if` statements without `return` / `else if`, risking duplicate game-over handlers.
- `alert("Game Over")` freezes the JS thread, steals focus, and prevents showing score/stats or an inline restart button.
- **Fix:** Replace `alert()` with an in-canvas or DOM overlay (`Play Again` / `Enter` / `R` hotkey) and manage the loop with `requestAnimationFrame` + fixed timestep accumulator (cleanly paused/stopped on game over or tab blur).

#### 3.8 `window.onload` blocks game startup on 2.2 MiB background photo (`snake.js:24`)
- Using `window.onload` waits for *all* external images (including the 6016×4000 `bg1.jpg`) to finish downloading and decoding before the canvas even draws its first frame.
- **Fix:** Use `<script defer>` or `DOMContentLoaded`.

#### 3.9 Missing win condition
- Filling all `45 × 18 = 810` tiles has no handling or congratulatory screen.

---

### P2 — Code Hygiene

- All variables are global `var`s — risk of accidental collisions and harder to reset state cleanly.
- Loose equality (`==`, `!=`) used everywhere instead of strict (`===`, `!==`).
- Replay is a full `<a href="index.html">` page reload instead of calling a `resetGame()` function.
- `snakeBody` stores 2-element arrays `[x, y]` in pixel coordinates; storing `{ x, y }` grid coordinates makes math, serialization, and testing far cleaner.
- All code/HTML/CSS files use CRLF (`\r\n`) while `README.md` uses LF (`\n`), with no `.editorconfig` or `.gitattributes`.

---

## 4. HTML, CSS, Accessibility & Visual Design Audit

### Concrete HTML & CSS Bugs

| Location | Issue | Impact |
| :--- | :--- | :--- |
| `snake.css:7` | `width: 100;` | Invalid CSS (missing unit `%`/`vw`), ignored by browsers |
| `snake.css:8` | `height: 70vh;` on `body` vs `height: 100vh;` on `.one` | Mismatched layout heights and potential scrollbars |
| `snake.css:13-20` | `.one` sets `justify-content` & `align-items` without `display: flex;` | Alignment declarations do nothing |
| `index2.html:11`, `index3.html:11` | `.two` and `.three` have **no rules** in `snake.css` | Missing dark backdrop overlay and full height; white `<h1>` sits directly over bright sky/walls |
| `index.html:11` | Inline `style="border: 1px solid green;"` | Leftover debug border; clashes with magenta `.board` theme |
| `snake.css:41` | `h1 { padding-left: 70px; }` | Visually shifts title off-center relative to the board and buttons; `align-self: center;` has no effect without flex parent |
| `snake.css:54, 60` | Duplicate `font-size` (`13px` overridden by `18px`); `align-items: center` on `inline-block` | Dead CSS clutter |
| `snake.css:68` | `transition: 1s;` placed on `button:hover` instead of `button` | Slow 1s fade-in, abrupt instant snap-out on unhover |
| `index*.html:13-14` | `<a href="..."><button>...</button></a>` | **Invalid HTML5** (interactive element inside interactive element); double tab stops and broken screen-reader semantics |
| `index*.html:6` | Inconsistent `<title>` (`Snake Game By Lukie` vs `Snake Game`) | Minor branding inconsistency |
| Canvas size | Hardcoded `1125 × 450` (+ `10px` border = `1135px`) | Overflows horizontally on phones, tablets, and 1024px/split-screen desktop windows |

### Color Contrast & Colorblindness Analysis

Computed using WCAG 2.1 relative luminance formulas against the black `#000000` canvas:

| Theme | Pair | Contrast Ratio | Assessment |
| :--- | :--- | :---: | :--- |
| Theme 1 (`snake.js`) | White food (`#FFFFFF`) vs Black (`#000000`) | **21.00 : 1** | Excellent |
| All themes | Red snake (`#FF0000`) vs Black (`#000000`) | **5.25 : 1** | Good |
| Theme 2 (`snake2.js`) | Green food (`#008000`) vs Black (`#000000`) | **4.09 : 1** | Adequate alone, *but…* |
| Theme 2 (`snake2.js`) | **Red snake (`#FF0000`) vs Green food (`#008000`)** | **1.28 : 1** | **Severe deuteranopia/protanopia hazard** — nearly identical luminance |
| Theme 3 (`snake3.js`) | **Blue food (`#0000FF`) vs Black (`#000000`)** | **2.44 : 1** | **Poor visibility** — fails even 3:1 non-text UI contrast |

**Visual recommendations:**
- Use **distinct shapes + luminance** so gameplay never relies on hue alone (e.g., round/pulsing food with a highlight or stem vs. rounded-square snake segments with a distinct head/eyes).
- Brighten Theme 3's food to cyan/electric blue (e.g., `#38BDF8`, **~10.1:1** on dark slate `#0B1120`) and adjust Theme 2's palette to high-contrast emerald/amber rather than pure red vs. dark green.
- Add a consistent dark scrim (`rgba(0, 0, 0, 0.55)`) or glassmorphic panel behind header/buttons across **all** themes.
- Respect `prefers-reduced-motion` (disable pulsing/particles/transitions if requested) and provide clear `:focus-visible` outlines.
- Replace raw hard-edged solid rectangles with subtle gridlines, rounded snake body segments, directional eyes on the head, and a tail taper for instant visual clarity and charm.

### Theme Asset Critique

- `tree.jpg` is genuinely atmospheric and works great with the dark magenta/neon theme.
- `bg1.jpg` (courtyard) and `bg2.jpg` (William J. Samford Hall) are high-detail daytime photos that visually compete with a minimal arcade board unless dimmed/blurred (`backdrop-filter: blur(4px)` + scrim).
- `bg3.jpg` depicts the Purdue University archway — it is unused and introduces unnecessary third-party branding. **Delete it** unless intentionally used as a campus theme with verified rights.
- Verify licensing/attribution for `bg1.jpg`, `bg2.jpg`, and `tree.jpg` before any public deployment.

---

## 5. Performance & Asset Optimization

1. **Image payload reduction (~90% smaller):**
   - Delete unused `images/bg3.jpg` (saves 470 KB immediately).
   - Resize `images/bg1.jpg` from `6016×4000` (2.2 MiB) down to max `1920px` wide and encode all backgrounds as WebP (quality ~75–80) or AVIF with JPEG fallback. Expected total size drops from **3.47 MiB → ~250–400 KB**.
   - Lazy-load only the active theme's background image (don't download inactive themes).
   - Alternatively, offer **pure CSS/Canvas procedural themes** (Retro CRT, Neon Cyberpunk, Forest Dusk, Minimalist Paper) for instant 0 KB load times!
2. **Smooth rendering & HiDPI sharpness:**
   - Replace `setInterval` with `requestAnimationFrame` + fixed-timestep logic accumulator.
   - Support `window.devicePixelRatio` so shapes, borders, and text stay razor-sharp on Retina/HiDPI monitors.
   - Handle `visibilitychange` (auto-pause when the player switches browser tabs so they don't die unfairly!).
3. **Responsive board sizing:**
   - Fit the canvas cleanly inside `min(92vw, 1125px)` while maintaining an exact integer grid aspect ratio (consider a classic **25×18** or **30×20** board instead of ultra-wide **45×18**, which makes vertical travel feel cramped compared to horizontal travel and is hard to scan on small screens).

---

## 6. Direction & Guiding Principles

The goal is a **complete, replayable game**: score, levels, high scores, menus, sound and reasons to come back. 3D is a **visual layer added after the game is fun**, not the first milestone.

### Principles

1. **Game first, graphics second.** Every phase ends with something playable and better than before. Nobody keeps playing a beautiful game with no score.
2. **One engine, many views.** The game rules live in a pure engine (no DOM, no canvas, no Three.js). The 2D canvas renderer and the later 3D renderer both draw the same state, so no game work is thrown away when 3D arrives.
3. **Deterministic by design.** Seeded randomness and a tick-based step function: the same seed and the same inputs always produce the same game. This single decision unlocks the Daily Challenge, replays, ghosts, a cheat-resistant leaderboard and automated tests (Section 7).
4. **Zero build step until it is genuinely needed.** Phases 1–3 use plain `<script defer>` files, so double-clicking `index.html` still works. ES modules, a dev server and optional tooling arrive with 3D in Phase 4.
5. **Fair deaths only.** Every death must feel like the player's mistake: no food spawning on the snake, no 180° suicides from fast key presses, no dying while the tab is in the background.

### Where 3D fits (and why not first)

| Kind of 3D | What it means | Verdict |
| :--- | :--- | :--- |
| **3D view, flat gameplay** ("tabletop") | Tilted camera, lighting, shadows, glowing food; the snake still moves on a flat grid | ✅ **Phase 4.** Visual upgrade that sets the game apart; reuses the engine unchanged |
| **Cube-surface Snake** | The snake crawls across the six faces of a cube | ⚠️ **Phase 5, optional unlockable.** Fun showpiece, but the hardest code in the project and the controls rotate with the camera |
| **Volumetric Snake** | Free movement up/down inside a 3D box | ❌ **Not recommended.** Depth is ambiguous in perspective; needs laser guides just to be playable |

Reasons 3D is not first:
- **Readability:** Snake is about split-second decisions. In perspective it is harder to see which tile the food is on or how far the wall is.
- **Order of value:** Lighting, cameras and shadows add nothing if there is no score, level or high score to chase.
- **Tooling and devices:** Current Three.js ships as ES modules only (no `file://` double-click), and phones run hotter and drain battery faster.

---

## 7. Deterministic Engine Design

### Shape of the engine

```js
// js/engine.js: pure logic, no DOM; runs in the browser AND in Node for tests
const state = createGame({ mode: 'classic', cols: 30, rows: 20, seed: 12345 });
queueTurn(state, 'up');          // from input layer
const events = step(state);      // advance exactly one tick
// events → [{type:'ate', points:40, combo:2}, {type:'levelUp', level:3}, ...]
```

- **Grid coordinates** (`{x, y}` with `0..cols-1`, `0..rows-1`); pixels only exist in the renderer.
- **Seeded RNG** (e.g. `mulberry32(seed)`) is the *only* source of randomness. `Math.random()` is never used inside the engine.
- **Events out, no side effects:** the engine returns events (`ate`, `bonusSpawned`, `bonusExpired`, `levelUp`, `comboUp`, `comboLost`, `died`, `won`). Sound, particles and the score display react to events.
- **Input log:** every accepted turn is recorded as `[tick, dir]`. A whole run is `{ version, mode, seed, inputs }`, usually well under 1 KB.
- **Works without modules:** wrap the engine in a small UMD-style pattern so the same file loads with a plain `<script>` tag *and* with `require()` in Node tests:
  ```js
  (function (root) {
    const SnakeEngine = { createGame, queueTurn, step };
    if (typeof module !== 'undefined') module.exports = SnakeEngine;
    else root.SnakeEngine = SnakeEngine;
  })(this);
  ```

### Rules the engine must enforce (fixes Section 3)

| Rule | Fixes |
| :--- | :--- |
| Wall check uses `x < 0 \|\| x >= cols \|\| y < 0 \|\| y >= rows` | 3.1 |
| Input queue (max 2), each turn validated against the *last queued* direction | 3.2 |
| Food is picked from the list of free cells; no free cells → `won` | 3.3, 3.9 |
| The snake does not exist "stationary": the game starts already moving (or waits for the first key before ticking) | 3.4 |
| Strict order per tick: turn → next head → collisions → move body → eat/spawn → level/combo | 3.5 |
| Moving into the cell the tail is leaving this tick is allowed (unless eating) | fairness |

### What determinism unlocks

| Feature | How |
| :--- | :--- |
| **Daily Challenge** | Seed = hash of today's UTC date. Everyone gets the same food positions, so scores are comparable |
| **Replays** | Re-run `{seed, inputs}` through the engine and render it |
| **Ghost** | Replay your best Daily run as a translucent snake alongside your live one (same seed = same food, so the ghost is meaningful; in random-seed modes use "Watch replay" instead) |
| **Cheat-resistant leaderboard** | Server re-simulates the submitted run with the same `engine.js` and rejects any score mismatch (Phase 5) |
| **Unit tests** | `node --test` drives the engine with scripted inputs, no browser needed |

---

## 8. Scoring & Progression Design

Scoring should reward **speed, skill and risk**, not just survival.

| Mechanic | Rule | Why it is fun |
| :--- | :--- | :--- |
| **Apple** | `points = 10 × level × combo` | Surviving at higher speed pays more |
| **Levels** | Level = `1 + floor(apples / 5)`, max 10. Speed rises from **7 ticks/s (L1)** to **~15 ticks/s (L10)**, about +0.9 ticks/s per level. "LEVEL 4" flash + sound | Gives each run a shape: calm start, tense middle, frantic end |
| **Combo** | Eating again within **30 ticks** raises the multiplier ×2 → ×3 → ×4 → ×5 (cap). A draining bar shows the window; when it empties the combo resets to ×1 | Pushes players into tighter, riskier routes. The window is in ticks, so it naturally gets shorter in real time as speed rises |
| **Bonus food** | Appears after every 7th apple, lives **50 ticks**, worth `level × (200 → 20)` counting down linearly. **Does not grow the snake** | A real decision: detour for big points or stay safe |
| **Board clear** | Filling every free cell → `won` + **10,000** bonus | A legendary goal that exists |
| **Modes** | *Classic* (walls), *Wrap* (edges connect), *Daily* (Classic rules, daily seed, first attempt is "official") | Each mode keeps its own best score and top-10 |

> Tuning numbers (5 apples per level, 30-tick combo window, 50-tick bonus) are starting points. They live in `SnakeEngine.CONFIG` at the top of `js/engine.js`; adjust after playtesting.

### Achievements (small, local, cheap)

First Bite (eat 1 apple) · Combo King (reach ×5) · Speed Demon (reach level 10) · Greedy (eat 3 bonus foods in one run) · Close Call (eat an apple while adjacent to a wall at level 6+) · Marathon (survive 5 minutes) · Daily Regular (play 7 Daily Challenges) · Board Master (clear the board).

---

## 9. Game Flow, Screens & Controls

### State machine

```mermaid
stateDiagram-v2
    [*] --> Title
    Title --> Countdown : Enter / Space / Tap
    Countdown --> Playing : 3-2-1
    Playing --> Paused : Space / P / tab hidden
    Paused --> Countdown : Resume
    Playing --> GameOver : wall or self collision
    Playing --> Victory : board cleared
    GameOver --> Countdown : R / Enter (no page reload)
    Victory --> Countdown : R / Enter
    GameOver --> Title : Esc / Menu
    Paused --> Title : Esc / Menu
```

### Screens

- **Title:** game name, mode selector (Classic / Wrap / Daily), theme selector, best score for the selected mode, "Today's Daily: played / not played".
- **Score bar (during play):** Score · Best · Level · Apples · combo bar. Use `font-variant-numeric: tabular-nums` so digits never jitter.
- **Pause overlay:** Resume, Restart, Menu, sound toggle.
- **Game Over card** (replaces `alert()`): score, apples, final length, time survived, max combo, "NEW BEST!" badge, achievements unlocked this run. If the score makes the top 10: 3-letter initials entry (arcade style). Buttons: Play Again (R), Menu, Share (Daily only).
- **Leaderboard screen:** local top 10 per mode, plus lifetime stats (runs, apples, time played, best combo).

### Controls

| Action | Keyboard | Touch |
| :--- | :--- | :--- |
| Turn | Arrows / WASD (`keydown`, `e.repeat` ignored, `preventDefault`) | Swipe anywhere on the board (turn fires during the swipe at ~24 px; drag anchor resets so one L-shaped drag gives two turns). Optional on-screen D-pad |
| Start / Play again | Enter / Space / R | Tap button |
| Pause | Space / P (auto-pause when the tab is hidden or the window loses focus) | Pause button |
| Mute | M | Settings |
| Theme | T | Settings |
| Menu | Esc | Menu button |

### Daily Challenge sharing

The first attempt each day is the "official" one; further attempts are practice. Share copies text such as:

```
Snake Daily #42 🐍
1,340 pts · 🍎×37 · Lv 7 · Combo ×5
```

to the clipboard (`navigator.clipboard.writeText`), Wordle-style. No server needed.

### Local storage schema

One versioned key, wrapped in `try/catch` (private browsing can throw):

```js
// localStorage['snake.v1']
{
  version: 1,
  settings: { theme: 'grove', sound: true, touch: 'swipe', view: '2d' },
  best:  { classic: 0, wrap: 0 },
  top10: { classic: [{ initials: 'LUK', score: 1340, apples: 37, date: '2026-12-20' }], wrap: [] },
  daily: { lastDate: '2026-12-20', officialScore: 1340, bestRun: { seed, inputs }, streak: 3, played: 12 },
  stats: { runs: 0, apples: 0, ticks: 0, maxCombo: 0 },
  achievements: ['first-bite']
}
```

---

## 10. Game Feel, Audio, Themes & Mobile (still 2D)

### Visual "juice" on the 2D canvas

- **Smooth motion:** logic ticks at a fixed rate; rendering runs on `requestAnimationFrame` and interpolates the head and tail between ticks (`alpha = accumulator / tickMs`).
- **Readable snake:** rounded body segments, a distinct head with eyes facing the travel direction, a slight taper toward the tail.
- **Food:** round with a highlight and a gentle pulse; bonus food has a shrinking ring showing its remaining time.
- **Feedback:** particle burst on eating, floating `+40` text, short screen shake and a 300 ms freeze on death before the Game Over card slides in, a board flash on level-up.
- **Sharp on any screen:** size the canvas backing store by `devicePixelRatio`.
- **Respect `prefers-reduced-motion`:** disable shake, pulsing and particles.

### Audio (Web Audio API, no sound files)

| Event | Sound |
| :--- | :--- |
| Eat | Short blip; pitch climbs a pentatonic scale with the combo |
| Bonus spawn / eaten | Two-note jingle / bright arpeggio |
| Level up | Rising three-note sweep |
| Death | Low descending thud |
| New best | Short fanfare |

The audio context is created on the first key press or tap (browser autoplay rules). `M` mutes; the setting persists.

### Themes as data

One object per theme instead of one JS file per theme:

```js
const THEMES = {
  grove:    { name: 'Twilight Grove',   bg: 'images/tree.webp', board: '#0b0b12', grid: '#16161f',
              head: '#ff2a85', body: '#c21e66', food: '#ffffff', bonus: '#ffd400', accent: '#ff2a85' },
  courtyard:{ name: 'Courtyard',        bg: 'images/bg1.webp',  board: '#0f1f18', grid: '#17291f',
              head: '#f59e0b', body: '#d97706', food: '#ef4444', bonus: '#fde047', accent: '#22c55e' },
  sapphire: { name: 'Sapphire',         bg: 'images/bg2.webp',  board: '#0b1120', grid: '#13203a',
              head: '#f43f5e', body: '#be123c', food: '#38bdf8', bonus: '#fde047', accent: '#38bdf8' },
  retro:    { name: 'Retro LCD',        bg: null,               board: '#9bbc0f', grid: '#8bac0f',
              head: '#0f380f', body: '#306230', food: '#0f380f', bonus: '#306230', accent: '#0f380f' },
};
```

- Fixes the contrast problems from Section 4 (no red snake on green food, no blue food on black).
- Food and snake differ by **shape and brightness**, not only colour, so the game stays playable for colour-blind players.
- Every theme gets the same dark overlay behind the title and buttons.
- Switching theme is instant (no page reload) and persists.

### Assets

- Keep the photo backgrounds; they are part of the game's identity. Resize to max 1920 px wide and convert to WebP (~q75): **3.47 MiB → roughly 300–400 KB**.
- Load only the active theme's background, after the game has started drawing (no `window.onload` wait).
- Delete the unused `images/bg3.jpg`. Verify licensing for the remaining photos before publishing.

### Mobile

- Board scales to fit `min(width, height)` of the viewport using `100dvh` and safe-area insets.
- `touch-action: none`, `overscroll-behavior: none`, `user-select: none` on the game area (no pull-to-refresh or text selection mid-swipe).
- Optional haptics: `navigator.vibrate(10)` on eat, `[20, 30, 40]` on death (ignored where unsupported).

### Board size

Change from **45×18** (cramped vertically, 1135 px wide, overflows laptops and phones) to **30×20** with a cell size computed from the available space.

---

## 11. 3D Plan (Phase 4: Tabletop View)

3D arrives as a **second renderer** for the same engine. Players choose **View: 2D / 3D** in settings; 2D remains the automatic fallback when WebGL is unavailable.

### Renderer contract

Both renderers implement the same interface, so `main.js` does not care which one is active:

```js
renderer.init(container, theme);
renderer.render(state, prevState, alpha);   // called every animation frame
renderer.onEvent(event);                     // particles, shake, flashes
renderer.setTheme(theme);
renderer.resize(width, height);
renderer.dispose();
```

### Design rules for a readable 3D Snake

- **Fixed camera** tilted ~50–55°, looking so that screen-up = board-up. Arrow keys never need mental rotation.
- **Food beacon:** a glowing ring on the floor directly under the food so the tile is always clear despite perspective.
- **Head stands out:** larger rounded head with eyes; body uses one `InstancedMesh` (a single draw call at any length).
- **Board:** a floating slab with an instanced tile grid and a glowing rim in the theme's accent colour; same theme objects as 2D.
- **Performance:** cap pixel ratio (1.0 low / 1.5 default / 2.0 high), soft shadows only on high, under ~20 draw calls, never allocate meshes or materials inside the frame loop, pause on `webglcontextlost`.
- **Same feel:** eat particles, death shatter, light camera shake, all respecting `prefers-reduced-motion`.

### Tooling for Phase 4

Three.js (r160+) is distributed as ES modules only, so Phase 4 introduces a local server:

- **Option A (recommended at first):** vendor `three.module.min.js` into `vendor/`, load it with an `<script type="importmap">`, and run locally with `python3 -m http.server`. No npm.
- **Option B:** move to Vite + pinned `three` if bundle size, tree-shaking or deployment automation become worth it.

### Exit criteria for Phase 4

- 3D view plays identically to 2D (same engine, same scores; replays from 2D play back in 3D).
- 60 fps on a mid-range phone at default quality.
- A first-time player can tell where the food is within one second in 3D.

### Later 3D gameplay (Phase 5, optional)

**Cube-surface mode** as an unlockable (e.g. after reaching level 10 in Classic). It requires a new topology in the engine (face + u/v coordinates, with all 24 face-edge transitions unit-tested before any rendering) and a camera that smoothly rotates the cube as the snake crosses an edge. Build it only if Phase 4 is stable and players want more. Volumetric (free up/down) movement is not planned.

---

## 12. Roadmap, Ownership & Branches

Two AI agents work in parallel on separate branches, split by **layer** rather than by phase. Phases depend on each other (you can't style a combo bar before combos exist), but layers don't: the game logic and the UI only meet at the contract in `docs/ENGINE-API.md`. Both tracks run through Phases 1–3 at the same time and are merged at the end. The rules for both agents are in `AGENTS.md`.

### Setup

| Item | Value |
| :--- | :--- |
| Shared base | `main` (Phase 0 commit). Legacy game preserved at tag `v1-legacy-2d` |
| Claude | branch `claude/game-logic`, folder `../Snake-claude` (git worktree) |
| Gemini | branch `gemini/ui`, folder `../Snake-gemini` (git worktree): open this folder in Antigravity |
| Contract | `docs/ENGINE-API.md` (✅ works now, 🔜 shape final, filled in on the logic branch) |
| Progress | `progress/claude.md`, `progress/gemini.md` |
| Tests | `node --test tests/` |

Each agent works in its own folder, so they never switch branches under each other.

### File layout (after merge)

```text
index.html            Gemini   single page, loads scripts with defer
css/style.css         Gemini
js/engine.js          Claude   pure rules, seeded RNG, replays (Node-testable)
js/storage.js         Claude   localStorage: best, top 10, daily, stats, achievements
js/themes.js          Gemini   theme data (Section 10)
js/audio.js           Gemini   Web Audio sound effects
js/input.js           Gemini   keyboard, swipe, D-pad
js/render2d.js        Gemini   canvas drawing + effects
js/ui.js              Gemini   title, score bar, pause, game over, leaderboard screens
js/main.js            Gemini   game loop + wiring
tests/*.test.js       Claude
docs/ENGINE-API.md    Claude
```

### Phase 0 — Shared base (on `main`, Claude) ✅
- `AGENTS.md` rules (+ `CLAUDE.md`, `GEMINI.md`, `.agent/rules/project.md` pointing to it), progress logs, `.editorconfig`.
- `docs/ENGINE-API.md` contract.
- Working base `js/engine.js`: every bug in Section 3 fixed, 30×20 board, seeded RNG, input queue, `ready` state, win state, replays.
- Base `js/storage.js`: best score per mode + settings; full API with safe stubs.
- `tests/engine.test.js`: 11 tests passing.
- Tag `v1-legacy-2d` on the original game.

### Claude track — game logic (`claude/game-logic`)

**C1 — Rules hardening (Phase 1)**
- [x] Wrap mode (edges connect).
- [x] Tests for wrap, input edge cases, replay of runs that end in a win.

**C2 — Scoring & progression (Phase 2)**
- [x] Levels every 5 apples, speed curve 7 → ~15 ticks/s, `levelUp` event.
- [x] Combo system (30-tick window, ×5 cap): `comboUp` / `comboLost` events, `comboTicksLeft`, `maxCombo`.
- [x] Bonus food every 7th apple: 50-tick lifetime, decaying value, does not grow the snake; `bonusSpawned` / `bonusEaten` / `bonusExpired`.
- [x] Tests for every rule in Section 8.

**C3 — Progress & daily (Phase 3)**
- [x] `storage.js`: top 10 per mode with initials, lifetime stats, achievements (Section 8 list), daily official attempt, streak, best daily run, share text.
- [x] `verifyRun(run, claimedScore)` in the engine (used later by the online leaderboard).
- [x] Storage tests with an in-memory backend.

### Gemini track — UI & presentation (`gemini/ui`)

**G1 — A real game on screen (Phase 1)**
- [x] Single `index.html` + `css/style.css`; delete the legacy files (`index2.html`, `index3.html`, `snake*.js`, `snake.css`).
- [x] `js/main.js`: fixed-tick loop on `requestAnimationFrame` (example in the contract), pause on tab hide.
- [x] `js/input.js`: `keydown`, Arrows + WASD, `preventDefault`, ignore key repeat; Space/P, R, Enter, M, T, Esc.
- [x] `js/render2d.js`: responsive canvas sized by `devicePixelRatio`, grid, snake with head and eyes, food.
- [x] `js/ui.js`: title (mode select, best score), score bar, 3-2-1 countdown, pause overlay, Game Over card (score, apples, length, NEW BEST), instant restart.
- [x] `js/themes.js`: four themes as data (Section 10), instant switch, saved in settings.

**G2 — Feel (Phase 2)**
- [x] Smooth interpolation using `prevSnake` and `alpha`; rounded body, tail taper.
- [x] Particles, `+points` popups, screen shake, level-up flash, combo bar, bonus food countdown ring; all off under reduced motion.
- [x] `js/audio.js`: Web Audio sound effects (Section 10), mute toggle.
- [x] Swipe controls + optional D-pad, mobile layout (`100dvh`, safe areas, `touch-action: none`).
- [x] Backgrounds resized and converted to WebP; `bg3.jpg` deleted.

**G3 — Screens for progress (Phase 3)**
- [x] Initials entry when `qualifiesTop10`, leaderboard screen (top 10 per mode), stats screen.
- [x] Achievement toasts from `recordRun().unlocked`, achievements list.
- [x] Daily mode: "Daily #n", official vs practice label, Share button (`dailyShareText`), ghost snake from `getDaily().bestRun` via `createReplayer`.
- [x] "Watch best run" replay screen.
- [x] README: how to play, controls, screenshots.

### Merge & integration (user + both agents) ✅ (done by Claude on 2026-12-20; Gemini ran out of quota after G2, so Claude finished G3)
1. Merge `claude/game-logic` into `main`, then `gemini/ui`. The tracks edit different files, so conflicts are not expected.
2. Claude reviews the UI code; Gemini reviews the logic code. Findings go into the progress files.
3. Fixes on fresh branches (`claude/fixes`, `gemini/fixes`), merged again.
4. **Exit:** all tests pass; full playthrough of every mode on desktop and a phone; no console errors; the Section 13 checklist passes.

### Phase 4 — 3D tabletop view (after the merge)
- [x] `js/render3d.js` with the same interface as `render2d.js` (Section 11): tabletop camera, lighting and soft shadows, instanced snake body, head with eyes, food with floor ring, bonus with countdown ring, particles, popups, shake, ghost snake. (Built by Claude on `claude/3d`; Gemini was out of quota.)
- [x] Vendored Three.js r159 (`vendor/three.min.js`, last classic-script build, so double-click still works), loaded on demand.
- [x] 2D/3D toggle (V key / HUD button), saved in settings; falls back to 2D without WebGL.
- [ ] Test online on desktop and a phone (60 fps target, food readable within one second).

### Phase 5 — Optional extras
- **Claude:** online leaderboard verification function (re-runs the engine), cube-surface topology + tests.
- **Gemini:** installable PWA, cube-surface renderer, 2-player UI, title-screen attract mode.

---

## 13. Testing & QA

### Engine unit tests (`node --test`)

1. Moving from column `cols - 1` to `cols` ends the game immediately.
2. Food on the starting cell cannot cause a death before the first input (regression for 3.4).
3. Fast `Up` then `Left` while moving right turns up, then left, on consecutive ticks; no 180° death.
4. Food never spawns on the snake across 1,000 random seeds.
5. Last free cell eaten → `won`, no infinite loop.
6. Moving into the cell the tail is leaving succeeds.
7. Wrap mode: leaving one edge enters the opposite edge.
8. Scoring: combo window, combo cap, bonus value decay and level thresholds match `SnakeEngine.CONFIG`.
9. **Determinism:** the same `{seed, inputs}` gives an identical final state and score, every time.
10. `createGame` returns an identical fresh state regardless of the previous run.

### Manual checklist

- **Screens:** 375×667, 390×844, 768×1024, 1280×720, 1920×1080.
- **Browsers:** Chrome, Firefox, Safari (iOS), Chrome (Android).
- **Controls:** no key scrolls the page; swipe never triggers pull-to-refresh; pausing when the tab is hidden works.
- **Storage:** works with `localStorage` blocked (private mode) without crashing.
- **Accessibility:** real `<button>` elements (no `<a><button>` nesting), visible focus outlines, every theme playable in grayscale, reduced-motion honoured.

---

## 14. Risks & Open Decisions

| Risk | Mitigation |
| :--- | :--- |
| Scope creep before the game is fun | Strict phase order; every phase must end playable |
| Scoring numbers feel wrong | All tuning in `SnakeEngine.CONFIG`; playtest after Phase 2 and adjust |
| 3D view less readable than 2D | Fixed camera, food floor beacon, 2D stays available |
| Mobile performance in 3D | Pixel-ratio cap, instancing, low-quality default on phones |
| Online leaderboard abuse | Replay verification + rate limiting; leaderboard is optional |
| Image licensing | Verify rights for `tree.jpg`, `bg1.jpg`, `bg2.jpg` before publishing |

### Decisions to confirm

1. **Board size:** 30×20 (recommended) or square 24×24?
2. **Bonus food growth:** should bonus food grow the snake? (Recommended: no.)
3. **Online leaderboard:** wanted at all, and under which name/domain?
4. **Phase 4 tooling:** vendored Three.js + simple local server (recommended) or Vite?

---

## Revision History

- **Rev 1:** Sections 1–14 (audit + 3D migration master plan).
- **Rev 2 (2026-12-20):** Audit (Sections 1–5) kept and verified; added bug 3.4 (instant Game Over when food spawns on the starting cell) and corrected the description of the growth logic. Sections 6–14 rewritten: game-first roadmap with a deterministic engine, scoring/progression design, Daily Challenge, local leaderboards and achievements; 3D moved to Phase 4 as a renderer for the same engine, with cube-surface mode as an optional Phase 5 extra.
- **Rev 3 (2026-12-20):** Section 12 reorganised into two parallel tracks with owners and branches (Claude: game logic on `claude/game-logic`; Gemini: UI on `gemini/ui`), Phase 0 shared base added, merge and integration step defined. Agent rules in `AGENTS.md`; contract in `docs/ENGINE-API.md`. Tuning constants live in `SnakeEngine.CONFIG` instead of a separate `config.js`.
- **Rev 4 (2026-12-20):** Phases 0–3 complete and merged. Gemini built G1–G2; Claude built C1–C3 and G3 and fixed integration bugs (countdown pause, background image paths, hidden-element CSS).
- **Rev 5 (2026-12-20):** Phase 4 3D tabletop view built (Three.js r159 vendored, loaded on demand).
