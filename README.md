# Python Rush: a Snake game

A browser Snake game by Biashara Softwares with levels, combos, bonus food, a Daily Challenge, local leaderboards and achievements. Plain HTML, CSS and JavaScript: no install, no build step.

## Play

Double-click `index.html`, or serve the folder (for example `python3 -m http.server`) and open it in a browser.

## Controls

| Action | Keyboard | Touch |
| :--- | :--- | :--- |
| Turn | Arrow keys / WASD | Swipe on the board, or the D-pad (Pause → Touch) |
| Start / play again | Enter / Space | Play button |
| Pause / resume | Space / P | ⏸ button |
| Restart | R | |
| Leaderboard & stats | L | |
| Mute | M | 🔊 button |
| Change theme | T | 🎨 button |
| 2D / 3D view | V | 3D button |
| Back / menu | Esc | Menu button |

The game pauses automatically when you switch tabs or windows.

## Modes

- **Classic:** walls kill you.
- **Wrap:** edges connect to the opposite side.
- **Daily:** the same apple positions for everyone today. Your first run is the official one and can be shared. Later runs are practice and race against a ghost of your best run.

## Scoring

- Apple: `10 × level × combo`.
- **Levels:** every 5 apples, the snake speeds up (level 1–10).
- **Combo:** eat again quickly to raise the multiplier up to ×5. The bar under the score shows how long you have.
- **Bonus food** (diamond): appears after every 7th apple. It is worth more the faster you get it and does not make you longer.
- Filling the whole board: +10,000.

Scores, top 10s, stats, achievements and settings are saved in your browser.

## 3D view

Press **V** or the **3D** button for a tilted tabletop view with lighting and shadows. The rules are identical; only the drawing changes. Three.js (r159, MIT licence, `vendor/three.min.js`) is downloaded only when you first switch to 3D. Devices without WebGL stay in 2D.

## Development

- Game rules: `js/engine.js` (pure and deterministic), saved data: `js/storage.js`. Their API is in `docs/ENGINE-API.md`.
- Tests need **Node 20+** (pinned in `.nvmrc`): run `nvm use` then `npm test`. No packages to install. GitHub Actions runs the same tests on Node 20 on every push.
- Open `index.html?debug` to expose read-only `window.__snake` for automated testing.
- Plan and roadmap: `ANALYSIS.md`. Rules for AI agents: `AGENTS.md`.
- The original 2D version is kept at git tag `v1-legacy-2d`.
