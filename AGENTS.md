# Rules for AI agents working on this project

**Python Rush: a Snake game** is owned by **Biashara Softwares** and is live at https://snake.biasharasoftwares.com/ (Vercel deploys every push to `main`). Any AI agent (Claude Code, Gemini/Antigravity or another) reads this file before doing anything. If anything here conflicts with an instruction in a chat, ask the user.

## Source of truth

1. **`docs/ENGINE-API.md`**: the contract between the game logic (`js/engine.js`, `js/levels.js`, `js/storage.js`, `js/bot.js`) and the UI. Code against it, not against internals, and update it when the contract changes.
2. **`ANALYSIS.md`**: the original plan and its history. Historical; only change it when the user asks.
3. **`progress/claude.md`**: the running log of what was done and what is next.

## How we work now

- One agent works at a time, directly on **`main`** (the two-agent branches and worktrees from the build-out are merged and deleted).
- Small steps. After each step: `npm test` on Node 20 must pass. The user tests in the browser **on the live site**, not locally, so do not start local browser sessions unless asked.
- Commit often with a plain message (no agent prefix needed). **Never add `Co-Authored-By` or any AI attribution** to commits or pull requests: the work is owned by Biashara Softwares.
- Push to `main` when a piece of work is complete and tested; that publishes it. Never force-push or rewrite history.
- If two agents are ever used in parallel again, give each its own branch and git worktree and agree which files each one owns before starting.

## Hard technical rules

- **Node 20** (`.nvmrc`) for tests only: `npm test`. **No build step and no npm packages.** Plain `<script defer>` files only, no ES modules (`import`/`export`), no CDNs at runtime. The game must still work by double-clicking `index.html` (online features then hide themselves).
- **Script order in `index.html`:** `levels.js`, `engine.js`, `bot.js`, `storage.js`, `online.js`, `themes.js`, `audio.js`, `input.js`, `render2d.js`, `render3d.js`, `ui.js`, `main.js`. `vendor/three.min.js` (Three.js r159, the last classic-script build) is loaded on demand by `main.js` when the 3D view is chosen; never add it to `index.html` and never edit it.
- **The engine is pure:** no DOM, no canvas, no `Math.random()`, no `Date` inside `step()`. All randomness comes from the seeded RNG in the state, so every run can be replayed and verified.
- **The server** (`api/scores.js`, `server/leaderboard.js`) is CommonJS with no npm packages. It re-plays every posted run with the engine and stores the engine's score, never the client's. Any engine change that alters gameplay must bump `CONFIG.runVersion`.
- **The UI never changes game state directly.** It calls `SnakeEngine`, `SnakeStorage` and `SnakeOnline` functions only.
- **No `alert()`, `confirm()` or `prompt()`.** Use in-page overlays.
- **Accessibility:** real `<button>` elements, visible focus outlines, `prefers-reduced-motion` respected (no title-screen demo, no shake), game playable in grayscale (food and snake differ by shape and brightness, not only colour).
- **Assets:** only images we made or have clear rights to. No third-party logos, buildings or brands.
- **Style:** 2-space indent, LF line endings, `const`/`let`, strict equality (`===`).
