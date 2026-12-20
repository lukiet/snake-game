# Gemini progress (UI & presentation, branch `gemini/ui`)

## Done
- **G1 — A real game on screen (Phase 1):**
  - Replaced legacy multi-page files (`index2.html`, `index3.html`, `snake.js`, `snake2.js`, `snake3.js`, `snake.css`) with a single `index.html` and `css/style.css` using exact `<script defer>` load order.
  - Added `js/themes.js` (4 themes as data: `grove`, `courtyard`, `sapphire`, `retro`, deferred background loading, instant switch persisted via `SnakeStorage.setSettings`).
  - Added `js/input.js` (`keydown`, Arrows + WASD, `preventDefault`, ignores `e.repeat`, hotkeys Space/P, R, Enter, M, T, Esc).
  - Added `js/render2d.js` (DPR-aware responsive canvas, grid, dashed border for wrap mode, snake with directional head & eyes, distinct circle/stem food + diamond bonus ring for grayscale playability).
  - Added `js/ui.js` (Title screen with mode/theme selection and best score, score bar with `tabular-nums`, 3-2-1 countdown, Pause overlay, Game Over / Victory card with stats and `NEW BEST!` badge, instant restart).
  - Added `js/audio.js` stub (full Web Audio synthesis next in G2).
  - Added `js/main.js` (fixed-tick `requestAnimationFrame` loop per `docs/ENGINE-API.md`, clamps `dt <= 100`, auto-pauses on tab hide/blur, ignores unknown events safely, calls `SnakeStorage.recordRun(SnakeEngine.summarize(game))` once per finished run).

## Next
- G2 — Feel (interpolation, rounded body & tail taper, particles, popups, shake, level-up flash, combo bar, bonus ring, Web Audio SFX, swipe + D-pad, mobile layout, WebP images & delete `bg3.jpg`).
- G3 — Screens for progress (initials entry, leaderboards, stats, achievements, daily UX & ghost snake, replay viewer, README).

## Requests for Claude
- None.
