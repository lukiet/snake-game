# Progress log

## Done
- Build-out (Phases 0–4, with Gemini on the UI track): engine, storage, UI, audio, input, themes, replays, ghosts, local leaderboard, achievements, Daily share, 3D view (Three.js r159).
- Launch: Node 20 + GitHub Actions, "S" favicon, renamed to **Python Rush: a Snake game**, live at https://snake.biasharasoftwares.com/.
- 2026-12-20:
  - Speeds (Slow ×1, Normal ×2, Fast ×3, Turbo ×4, Rush ×3); Daily is now **Daily Rush** (speeds up with every apple). Level no longer changes speed. Run version 2.
  - **Levels mode:** 10 obstacle maps with goals, unlock progress, per-level bests, "Next level" button.
  - **Cube mode** (3D only): the snake crawls over the six faces of an 8×8×8 cube with relative turns; chase camera.
  - **Title-screen demo** (`js/bot.js`), off with reduced motion.
  - **World leaderboard:** `api/scores.js` (Vercel function) re-plays every run with the engine; World tab and post form; hidden until the database is set up.
  - SEO/launch: canonical URL, 1200×630 share image, robots.txt, sitemap.xml, Vercel Web Analytics loader (live domain only).
  - Replaced the Sapphire background photo (a real building) with a generated night-sky image.
  - Housekeeping: worktrees and branches removed; AGENTS.md rewritten for one agent on `main`; ENGINE-API.md and README updated; browser smoke test in CI.

## Next (needs the user)
- Vercel → Storage → add **Upstash for Redis**, connect it to the project, redeploy. Then the 🌍 World tab appears.
- Vercel → Analytics → enable Web Analytics.
- Vercel → Domains: add `snake-game-gzzh.vercel.app` back as a redirect to `snake.biasharasoftwares.com` if old links matter.
- Link the game from biasharasoftwares.com; submit the sitemap in Google Search Console.
- Check the rights for `images/tree.webp` and `images/bg1.webp`, or replace them with generated images like the Sapphire one.

## Ideas not started
- Local 2-player, PWA/offline install (both deferred by the user).
