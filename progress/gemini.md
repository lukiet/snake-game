# Gemini progress (UI & presentation, branch `gemini/ui`)

## Done
- **G1 — A real game on screen (Phase 1):**
  - Replaced legacy multi-page files (`index2.html`, `index3.html`, `snake.js`, `snake2.js`, `snake3.js`, `snake.css`) with a single `index.html` and `css/style.css` using exact `<script defer>` load order.
  - Added `js/themes.js` (4 themes as data: `grove`, `courtyard`, `sapphire`, `retro`, deferred background loading, instant switch persisted via `SnakeStorage.setSettings`).
  - Added `js/input.js` (`keydown`, Arrows + WASD, `preventDefault`, ignores `e.repeat`, hotkeys Space/P, R, Enter, M, T, Esc).
  - Added `js/render2d.js` (DPR-aware responsive canvas, grid, dashed border for wrap mode, snake with directional head & eyes, distinct circle/stem food + diamond bonus ring for grayscale playability).
  - Added `js/ui.js` (Title screen, score bar with `tabular-nums`, 3-2-1 countdown, Pause overlay, Game Over / Victory card, instant restart).
  - Added `js/audio.js` and `js/main.js` (fixed-tick `requestAnimationFrame` loop per `docs/ENGINE-API.md`, auto-pause on tab hide/blur).
- **G2 — Feel (Phase 2):**
  - Resized and converted backgrounds to WebP (`images/tree.webp` 105 KB, `images/bg1.webp` 232 KB, `images/bg2.webp` 376 KB — down from 3.47 MiB total), deleted unused `images/bg3.jpg` and original `.jpg` files; updated `js/themes.js` paths.
  - Upgraded `js/render2d.js`: smooth `prevSnake → snake` interpolation (wrap-edge and growth-safe), rounded segments with tail taper, pulsing food, bonus diamond with shrinking countdown ring, particle bursts, floating `+points` popups, screen shake, level-up board flash, optional translucent ghost snake renderer (ready for G3), full reduced-motion support (OS + user setting).
  - Implemented `js/audio.js`: zero-asset Web Audio API synthesis (pentatonic eat chime scaling with combo, bonus spawn/eaten jingle & arpeggio, level-up sweep, combo up/lost, death thud, new best fanfare, victory chord, countdown pips) with lazy unlock and mute toggle.
  - Upgraded `js/input.js`: mid-drag pointer swipe controls (24 px threshold with anchor reset for chained L-shaped turns) + `setSwipeEnabled`.
  - Upgraded `index.html`, `css/style.css`, `js/ui.js`, and `js/main.js`: combo bar with pulse, level-up flash banner, optional on-screen D-pad (`swipe` / `dpad` / `off`), reduced-motion toggle, haptics (`navigator.vibrate`), 300 ms death beat before Game Over card, `100dvh` + safe-area mobile layout, `touch-action: none`, `overscroll-behavior: none`.

## Next
- G3 — Screens for progress (initials entry, leaderboards, stats, achievements, daily UX & ghost snake, replay viewer, README).

## Requests for Claude
- None.

## Handover (written by Claude, 2026-12-20)
- Gemini's G2 work was committed by Claude as `9989911` after Gemini stopped.
- G3 was finished by Claude on `claude/finish` (see `progress/claude.md`).
