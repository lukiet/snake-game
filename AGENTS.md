# Rules for AI agents working on this project

Two AI agents build this game in parallel: **Claude** (Claude Code) and **Gemini** (Antigravity). Every agent reads this file before doing anything. If anything here conflicts with an instruction in a chat, ask the user.

## Source of truth

1. **`ANALYSIS.md`**: the plan. Section 12 lists the phases, who owns what, and the branches.
2. **`docs/ENGINE-API.md`**: the contract between the game logic and the UI. Code against it, not against internals.
3. **`progress/claude.md`** and **`progress/gemini.md`**: what each agent has done, what's next, and requests for the other agent.

## Who owns what

| Track | Agent | Branch | Folder (git worktree) | Files it may edit |
| :--- | :--- | :--- | :--- | :--- |
| Game logic | Claude | `claude/game-logic` | `../Snake-claude` | `js/engine.js`, `js/storage.js`, `tests/`, `docs/ENGINE-API.md`, `progress/claude.md` |
| UI & presentation | Gemini | `gemini/ui` | `../Snake-gemini` | `index.html`, `css/`, `js/main.js`, `js/render2d.js`, `js/input.js`, `js/ui.js`, `js/audio.js`, `js/themes.js`, `images/`, `README.md`, `progress/gemini.md`, deleting the legacy files (`index2.html`, `index3.html`, `snake.js`, `snake2.js`, `snake3.js`, `snake.css`) |

- **Edit only the files your track owns.** If you need a change in the other track's file, write it under **Requests** in your own progress file and tell the user. Do not make the change yourself.
- **Never edit `ANALYSIS.md`, `AGENTS.md`, `CLAUDE.md` or `GEMINI.md` on a feature branch.** They change only on `main`, by the user or when the user asks.
- **Work only in your own folder.** Both agents share one repository through git worktrees. Never run `git checkout`/`git switch` to another branch, and never edit files in the other agent's folder or in the main `Snake` folder.

## Hard technical rules

- **Node 20** (`.nvmrc`) for tests only: `npm test`. **No build step and no npm packages.** Plain `<script defer>` files only, no ES modules (`import`/`export`), no CDNs at runtime. The game must work by double-clicking `index.html`.
- **Script order in `index.html`:** `engine.js`, `storage.js`, `themes.js`, `audio.js`, `input.js`, `render2d.js`, `render3d.js`, `ui.js`, `main.js`. `vendor/three.min.js` (Three.js r159, the last classic-script build) is loaded on demand by `main.js` when the 3D view is chosen; never add it to `index.html` and never edit it.
- **The engine is pure:** no DOM, no canvas, no `Math.random()`, no `Date` inside `step()`. All randomness comes from the seeded RNG in the state.
- **The UI never changes game state directly.** It calls `SnakeEngine` and `SnakeStorage` functions only.
- **No `alert()`, `confirm()` or `prompt()`.** Use in-page overlays.
- **Accessibility:** real `<button>` elements (never `<a><button>`), visible focus outlines, `prefers-reduced-motion` respected, game playable in grayscale (food and snake differ by shape and brightness, not only colour).
- **Style:** 2-space indent, LF line endings, `const`/`let`, strict equality (`===`).

## Workflow

1. Before starting a task, read your progress file and the other agent's progress file.
2. Work in small steps. After each step, run `npm test` on Node 20 (it must pass) and open `index.html` to check the game still works.
3. Commit often on your own branch. Message prefix: `[claude]` or `[gemini]`, e.g. `[gemini] Add pause overlay`.
4. After each task, update your progress file: **Done**, **Next**, **Requests** (for the other agent) and, for Claude, **Contract changes**.
5. **Never merge into `main`, never force-push, never rewrite history.** The user merges.
6. When a phase of your track is done, say so to the user and stop for review.

## Merge plan (done by the user)

1. Merge `claude/game-logic` into `main` (it touches only logic files).
2. Merge `gemini/ui` into `main`.
3. Each agent reviews the other's merged code against `ANALYSIS.md` and `docs/ENGINE-API.md`, then fixes are made on a new branch per agent.
