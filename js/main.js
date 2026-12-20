(function () {
  'use strict';

  const Engine = window.SnakeEngine;
  const Storage = window.SnakeStorage;
  const Themes = window.SnakeThemes;
  const Audio = window.SnakeAudio;
  const Input = window.SnakeInput;
  const Render2D = window.SnakeRender2D;
  const UI = window.SnakeUI;

  let settings = Storage.getSettings();
  let selectedMode = 'classic';
  const Levels = window.SnakeLevels;
  const Online = window.SnakeOnline;
  let selectedSpeed = (Engine.CONFIG.speeds[settings.speed] ? settings.speed : 'normal');
  let selectedStage = Math.max(1, Storage.getLevels().unlocked);
  let screen = 'title'; // 'title' | 'countdown' | 'playing' | 'paused' | 'dying' | 'over'
  let game = null;
  let paused = false;
  let countdownTimer = null;
  let deathTimer = null;
  let countdownSteps = 0;
  let acc = 0;
  let lastFrameTime = 0;
  let rafId = null;
  let ghost = null;          // replayer for the daily ghost snake
  let replayer = null;       // replayer for "watch replay"
  let replayAcc = 0;
  let replayEndTimer = null;
  let returnTo = 'title';    // where board/replay screens go back to
  let lastSummary = null;
  let worldAvailable = false;
  let worldPost = null;      // { summary, state: 'idle'|'sending'|'done', text }
  let boardMode = 'classic';
  let boardScope = 'local';
  const worldCache = {};     // 'mode|date' -> { loading, error, entries, at }
  let demo = null;           // attract-mode game played by SnakeBot behind the title screen
  let demoAcc = 0;
  let demoRestartAt = 0;
  let lastResult = null;

  const osReducedMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function isReducedMotion() {
    // setting: true = on, false = off, 'auto' (default) = follow the OS
    if (settings.reducedMotion === true || settings.reducedMotion === false) {
      return settings.reducedMotion;
    }
    return Boolean(osReducedMotion && osReducedMotion.matches);
  }

  function vibrate(pattern) {
    if (isReducedMotion()) {
      return;
    }
    if (navigator && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (err) {
        // Ignore unsupported vibration failures.
      }
    }
  }

  function comboWindowTicks() {
    return (Engine.CONFIG && Engine.CONFIG.comboWindow) ? Engine.CONFIG.comboWindow : 30;
  }

  let renderer = Render2D.create();
  let view = '2d';
  let threeLoading = false;
  let currentTheme = null;

  // ---------- Phase 4: 2D / 3D view switch ----------
  function loadThree(done) {
    if (window.THREE) { done(true); return; }
    if (threeLoading) return;
    threeLoading = true;
    const tag = document.createElement('script');
    tag.src = 'vendor/three.min.js';
    tag.onload = function () { threeLoading = false; done(Boolean(window.THREE)); };
    tag.onerror = function () { threeLoading = false; done(false); };
    document.head.appendChild(tag);
  }

  function useRenderer(next) {
    const stage = document.getElementById('board-stage');
    const theme = currentTheme || Themes.get(settings.theme);
    let fresh = next === '3d' ? window.SnakeRender3D.create() : Render2D.create();
    renderer.dispose();
    try {
      fresh.init(stage, theme);
    } catch (err) {
      // WebGL failed at runtime: fall back to 2D
      fresh = Render2D.create();
      fresh.init(stage, theme);
      next = '2d';
    }
    renderer = fresh;
    view = next;
    renderer.setReducedMotion(isReducedMotion());
    handleResize();
    ui.updateViewButton(view);
  }

  function setView(next, persist, done) {
    const finish = function (ok) { if (done) done(ok); };
    if (persist) settings = Storage.setSettings({ view: next });
    if (next === view) { finish(true); return; }
    if (next === '2d') { useRenderer('2d'); finish(true); return; }
    ui.updateViewButton('loading');
    loadThree(function (ok) {
      if (ok && window.SnakeRender3D && window.SnakeRender3D.isSupported()) {
        useRenderer('3d');
        finish(true);
      } else {
        ui.updateViewButton('2d');
        ui.toast('3D is not available on this device');
        if (persist) settings = Storage.setSettings({ view: '2d' });
        finish(false);
      }
    });
  }

  function toggleView() {
    if (game && game.mode === 'cube') {
      ui.toast('Cube mode is 3D only');
      return;
    }
    setView(view === '3d' ? '2d' : '3d', true);
  }

  // Cube mode needs the 3D view; other modes use the player's saved view.
  function viewForMode(mode, done) {
    const wanted = mode === 'cube' ? '3d' : (settings.view === '3d' ? '3d' : '2d');
    setView(wanted, false, done);
  }
  const audio = Audio.create();
  audio.setEnabled(settings.sound !== false);

  function getBest(mode) {
    const m = mode || selectedMode;
    if (m === 'levels') {
      return Storage.getLevels().best[String(selectedStage)] || 0;
    }
    return Storage.getBest(m);
  }

  function newGameForMode(mode) {
    if (mode === 'daily') {
      return Engine.createGame({ mode: 'daily', date: Engine.today() });
    }
    const opts = { mode: mode, seed: Engine.randomSeed(), speed: selectedSpeed };
    if (mode === 'levels') {
      opts.stage = selectedStage;
    }
    return Engine.createGame(opts);
  }

  function clearCountdown() {
    if (countdownTimer !== null) {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function clearDeathTimer() {
    if (deathTimer !== null) {
      window.clearTimeout(deathTimer);
      deathTimer = null;
    }
  }

  function startCountdown(onDone) {
    clearCountdown();
    demo = null;
    screen = 'countdown';
    countdownSteps = 3;
    ui.showCountdown(countdownSteps);
    audio.play('countdown', countdownSteps);

    countdownTimer = window.setInterval(function () {
      countdownSteps -= 1;
      if (countdownSteps > 0) {
        ui.showCountdown(countdownSteps);
        audio.play('countdown', countdownSteps);
      } else {
        clearCountdown();
        audio.play('go');
        onDone();
      }
    }, 550);
  }

  function beginNewRun() {
    clearCountdown();
    clearDeathTimer();
    stopReplay();
    demo = null;
    game = newGameForMode(selectedMode);
    paused = false;
    acc = 0;
    ghost = null;
    if (game.mode === 'daily') {
      const daily = Storage.getDaily(game.date);
      if (daily.bestRun) {
        ghost = Engine.createReplayer(daily.bestRun);
      }
    }
    ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
    renderer.render(game, game.prevSnake, 0);

    startCountdown(function () {
      Engine.start(game);
      screen = 'playing';
      lastFrameTime = performance.now();
      ui.showPlaying();
    });
  }

  function pauseGame() {
    if (screen === 'countdown' && game && (game.status === 'ready' || game.status === 'playing')) {
      clearCountdown();
      paused = true;
      screen = 'paused';
      ui.showPause();
      audio.play('pause');
      return;
    }
    if (screen !== 'playing' || !game || game.status !== 'playing') {
      return;
    }
    audio.play('pause');
    paused = true;
    screen = 'paused';
    ui.showPause();
  }

  function resumeGame() {
    if (screen !== 'paused' || !game || (game.status !== 'playing' && game.status !== 'ready')) {
      return;
    }
    startCountdown(function () {
      Engine.start(game);
      paused = false;
      acc = 0;
      lastFrameTime = performance.now();
      screen = 'playing';
      ui.showPlaying();
    });
  }

  function returnToTitle() {
    clearCountdown();
    clearDeathTimer();
    stopReplay();
    ghost = null;
    paused = false;
    acc = 0;
    game = newGameForMode(selectedMode);
    screen = 'title';
    demo = makeDemo();
    ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
    ui.showTitle(getTitleInfo());
    renderer.render(game, game.prevSnake, 0);
  }

  function getTitleInfo() {
    const prog = Storage.getLevels();
    return {
      mode: selectedMode,
      speed: selectedSpeed,
      stage: selectedStage,
      stages: Levels.LEVELS.map(function (lv, i) {
        return { stage: i + 1, name: lv.name, goal: lv.goal, unlocked: i + 1 <= prog.unlocked, best: prog.best[String(i + 1)] || 0 };
      }),
      themeId: settings.theme,
      best: getBest(selectedMode),
      daily: Storage.getDaily(Engine.today())
    };
  }

  function makeDemo() {
    if (isReducedMotion() || !window.SnakeBot) {
      return null;
    }
    // never preview the real Daily board: use classic rules with a random seed
    const mode = selectedMode === 'daily' ? 'classic' : selectedMode;
    const opts = { mode: mode, seed: Engine.randomSeed(), speed: 'normal' };
    if (mode === 'levels') opts.stage = selectedStage;
    const d = Engine.createGame(opts);
    Engine.start(d);
    demoAcc = 0;
    demoRestartAt = 0;
    return d;
  }

  function stepDemo(dt, now) {
    if (!demo) return;
    if (demo.status !== 'playing') {
      if (!demoRestartAt) demoRestartAt = now + 1200;
      if (now >= demoRestartAt) demo = makeDemo();
      return;
    }
    demoAcc += dt;
    const ms = Engine.tickMs(demo);
    while (demoAcc >= ms && demo.status === 'playing') {
      demoAcc -= ms;
      const turn = window.SnakeBot.choose(demo);
      if (turn) Engine.queueTurn(demo, turn);
      const evs = Engine.step(demo);
      for (let i = 0; i < evs.length; i += 1) renderer.onEvent(evs[i]);
    }
  }

  function refreshTitlePreview() {
    demo = makeDemo();
    game = newGameForMode(selectedMode);
    ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
    ui.updateTitle(getTitleInfo());
    renderer.render(game, game.prevSnake, 0);
  }

  function applyTheme(themeId, persist, deferBg) {
    const theme = Themes.apply(themeId, { deferBg: deferBg });
    currentTheme = theme;
    renderer.setTheme(theme);
    if (persist) {
      settings = Storage.setSettings({ theme: theme.id });
    }
    if (screen === 'title') {
      ui.updateTitle(getTitleInfo());
    }
  }

  function toggleSound() {
    const next = !(settings.sound !== false);
    settings = Storage.setSettings({ sound: next });
    audio.setEnabled(next);
    ui.updateSoundButtons(next);
  }

  function cycleTouchMode() {
    const order = ['swipe', 'dpad', 'off'];
    const current = settings.touch || 'swipe';
    const next = order[(order.indexOf(current) + 1) % order.length];
    settings = Storage.setSettings({ touch: next });
    input.setSwipeEnabled(next === 'swipe');
    ui.updateTouchButtons(next);
    window.requestAnimationFrame(handleResize);
  }

  function toggleReducedMotion() {
    const next = !isReducedMotion();
    settings = Storage.setSettings({ reducedMotion: next });
    const effective = isReducedMotion();
    renderer.setReducedMotion(effective);
    ui.updateMotionButton(effective);
    if (screen === 'title') demo = makeDemo();
  }

  function handleRunFinished(delayMs) {
    clearDeathTimer();
    const finishedGame = game;
    const summary = Engine.summarize(finishedGame);
    summary.deathCause = finishedGame.deathCause;
    const result = Storage.recordRun(summary);
    result.shareText = summary.mode === 'daily' ? Storage.dailyShareText(summary.date) : '';
    result.hasNextStage = summary.mode === 'levels' && summary.won && summary.stage < Levels.count;
    if (summary.mode === 'levels') {
      result.best = Storage.getLevels().best[String(summary.stage)] || summary.score;
    }
    if (result.shareText && /^https?:$/.test(window.location.protocol)) {
      result.shareText += '\n' + window.location.origin + window.location.pathname.replace(/index\.html$/, '');
    }
    lastSummary = summary;
    lastResult = result;
    worldPost = canPostWorld(summary) ? { summary: summary, state: 'idle', text: '' } : null;
    ui.updateHud(finishedGame, result.best, comboWindowTicks());

    const showCard = function () {
      screen = 'over';
      if (result.newBest && summary.score > 0) {
        audio.play('newBest');
      } else if (result.unlocked.length) {
        audio.play('achievement');
      }
      ui.showGameOver(summary, result);
      refreshWorldPost();
    };

    if (delayMs > 0 && !isReducedMotion()) {
      screen = 'dying';
      deathTimer = window.setTimeout(function () {
        deathTimer = null;
        showCard();
      }, delayMs);
    } else {
      showCard();
    }
  }

  function handleEvents(events) {
    if (!events || !events.length) {
      return;
    }
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (!ev || typeof ev.type !== 'string') {
        continue;
      }
      renderer.onEvent(ev);

      switch (ev.type) {
        case 'ate':
          audio.play('ate', ev.combo);
          vibrate(10);
          break;
        case 'comboUp':
          audio.play('comboUp', ev.combo);
          ui.pulseCombo();
          break;
        case 'comboLost':
          audio.play('comboLost');
          break;
        case 'levelUp':
          audio.play('levelUp', ev.level);
          if (!isReducedMotion()) {
            ui.showLevelFlash(ev.level);
          }
          break;
        case 'bonusSpawned':
          audio.play('bonusSpawned');
          break;
        case 'bonusEaten':
          audio.play('bonusEaten');
          vibrate([12, 20, 12]);
          break;
        case 'bonusExpired':
          break;
        case 'died':
          audio.play('died');
          vibrate([20, 30, 40]);
          handleRunFinished(300);
          break;
        case 'won':
          audio.play('won');
          vibrate([20, 30, 40]);
          handleRunFinished(180);
          break;
        default:
          // Ignore unknown future event types safely.
          break;
      }
    }
  }

  function frame(now) {
    const dt = Math.min(Math.max(now - lastFrameTime, 0), 100);
    lastFrameTime = now;

    if (game && game.status === 'playing' && !paused && screen === 'playing') {
      acc += dt;
      const stepMs = Engine.tickMs(game);
      while (acc >= stepMs) {
        acc -= stepMs;
        handleEvents(Engine.step(game));
        if (ghost && !ghost.done) {
          ghost.step();
        }
        ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
        if (game.status !== 'playing') {
          acc = 0;
          break;
        }
      }
    }

    if (screen === 'replay' && replayer) {
      replayAcc += dt;
      const replayStepMs = Engine.tickMs(replayer.state);
      while (!replayer.done && replayAcc >= replayStepMs) {
        replayAcc -= replayStepMs;
        const evs = replayer.step();
        for (let i = 0; i < evs.length; i += 1) {
          renderer.onEvent(evs[i]);
          if (evs[i].type === 'ate') audio.play('ate', evs[i].combo);
          if (evs[i].type === 'died') audio.play('died');
        }
        ui.updateHud(replayer.state, 0, comboWindowTicks());
      }
      if (replayer.done && replayEndTimer === null) {
        replayEndTimer = window.setTimeout(exitReplay, 1500);
      }
      const rAlpha = replayer.done ? 0 : Math.min(replayAcc / replayStepMs, 1);
      renderer.render(replayer.state, replayer.state.prevSnake, rAlpha);
      rafId = window.requestAnimationFrame(frame);
      return;
    }

    if (screen === 'title' && demo) {
      stepDemo(dt, now);
      if (demo) {
        const dAlpha = demo.status === 'playing' ? Math.min(demoAcc / Engine.tickMs(demo), 1) : 0;
        renderer.render(demo, demo.prevSnake, dAlpha);
        rafId = window.requestAnimationFrame(frame);
        return;
      }
    }

    const alpha = game && game.status === 'playing' && !paused
      ? Math.min(acc / Engine.tickMs(game), 1)
      : 0;
    const ghostState = ghost && !ghost.done && game && game.status === 'playing' ? ghost.state : null;
    renderer.render(game, game ? game.prevSnake : null, alpha, ghostState ? { ghost: ghostState } : undefined);
    rafId = window.requestAnimationFrame(frame);
  }

  // ---------- G3: replays, leaderboard, initials, share ----------
  function startReplay(run, from) {
    if (!run) {
      return;
    }
    if (run.mode === 'cube' && view !== '3d') {
      setView('3d', false, function (ok) { if (ok) startReplay(run, from); });
      return;
    }
    clearCountdown();
    clearDeathTimer();
    returnTo = from;
    replayer = Engine.createReplayer(run);
    replayAcc = 0;
    screen = 'replay';
    ui.showReplayBanner(true);
  }

  function stopReplay() {
    if (replayEndTimer !== null) {
      window.clearTimeout(replayEndTimer);
      replayEndTimer = null;
    }
    replayer = null;
    ui.showReplayBanner(false);
  }

  function exitReplay() {
    if (screen !== 'replay') {
      return;
    }
    stopReplay();
    goBack();
  }

  function goBack() {
    if (returnTo === 'over' && game && lastSummary) {
      screen = 'over';
      ui.updateHud(game, getBest(game.mode), comboWindowTicks());
      ui.showGameOver(lastSummary, lastResult);
      refreshWorldPost();
    } else {
      returnToTitle();
    }
  }

  // ---------- world leaderboard ----------
  function canPostWorld(summary) {
    return Boolean(worldAvailable && Online && summary && summary.score > 0 &&
      Online.WORLD_MODES.indexOf(summary.mode) !== -1);
  }

  function refreshWorldPost() {
    if (screen !== 'over' || !worldPost) {
      return;
    }
    ui.showWorldPost(true);
    if (worldPost.text) {
      ui.setWorldStatus(worldPost.text, worldPost.state === 'idle' ? 'error' : worldPost.state);
    }
  }

  function postWorld(raw) {
    const post = worldPost;
    if (!post || post.state !== 'idle') {
      return;
    }
    const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if (!clean) {
      ui.setWorldStatus('Enter 1 to 3 letters or numbers.', 'error');
      return;
    }
    settings = Storage.setSettings({ initials: clean });
    post.state = 'sending';
    post.text = 'Checking your run…';
    ui.setWorldStatus(post.text, 'sending');
    Online.submit(clean, post.summary).then(function (res) {
      post.state = 'done';
      post.text = res.rank ? 'Posted as ' + clean + '! World rank #' + res.rank + '.'
        : 'Posted, but it is not in the world top 100 yet.';
      delete worldCache[worldKey(post.summary.mode)];
      if (worldPost === post) ui.setWorldStatus(post.text, 'done');
      audio.play('click');
    }).catch(function (err) {
      const code = err && err.status;
      post.state = code === 409 ? 'done' : 'idle';
      post.text = code === 409 ? 'This run is already on the board.'
        : (code === 429 ? 'Too many posts. Wait a minute and try again.'
          : 'Could not post: ' + ((err && err.message) || 'network error') + '.');
      if (worldPost === post) ui.setWorldStatus(post.text, post.state === 'done' ? 'done' : 'error');
    });
  }

  function worldKey(mode) {
    return mode + '|' + (mode === 'daily' ? Engine.today() : '');
  }

  function worldBoard(mode) {
    const k = worldKey(mode);
    const cached = worldCache[k];
    if (cached && (cached.loading || Date.now() - cached.at < 30000)) {
      return cached;
    }
    const entry = { loading: true, error: false, entries: [], at: Date.now() };
    worldCache[k] = entry;
    Online.top(mode, mode === 'daily' ? Engine.today() : null).then(function (rows) {
      entry.entries = rows;
    }).catch(function () {
      entry.error = true;
    }).then(function () {
      entry.loading = false;
      entry.at = Date.now();
      if (screen === 'board' && boardScope === 'world' && boardMode === mode) {
        showBoardNow(true);
      }
    });
    return entry;
  }

  function showBoardNow(keepFocus) {
    const data = boardData(boardMode);
    data.scope = boardScope;
    data.worldAvailable = worldAvailable;
    data.keepFocus = Boolean(keepFocus);
    if (worldAvailable && boardScope === 'world') {
      data.world = worldBoard(boardMode);
    }
    ui.showBoard(data);
  }

  function boardData(mode) {
    return {
      mode: mode,
      top10: Storage.getTop10(mode),
      stats: Storage.getStats(),
      daily: Storage.getDaily(Engine.today()),
      achievements: Storage.getAchievements()
    };
  }

  function openBoard(mode) {
    if (screen !== 'title' && screen !== 'over' && screen !== 'board') {
      return;
    }
    if (screen !== 'board') {
      returnTo = screen;
    }
    const wasBoard = screen === 'board';
    screen = 'board';
    const fallback = game && game.mode !== 'levels' ? game.mode : 'classic';
    boardMode = mode || fallback;
    showBoardNow(wasBoard);
  }

  function closeBoard() {
    if (screen === 'board') {
      goBack();
    }
  }

  function submitInitials(raw) {
    if (!lastSummary || !lastResult || !lastResult.qualifiesTop10) {
      return;
    }
    const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || '???';
    const rank = Storage.addTop10(lastSummary.mode, clean, lastSummary);
    lastResult.qualifiesTop10 = false;
    ui.initialsSaved(clean, rank);
    audio.play('click');
  }

  function shareResult() {
    const text = lastResult && lastResult.shareText;
    if (!text) {
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        ui.setShareStatus('Copied! Paste it anywhere.');
      }, function () {
        ui.setShareStatus('Could not copy. Select the text above instead.');
      });
    } else {
      ui.setShareStatus('Select the text above to copy it.');
    }
  }

  function handleResize() {
    const stage = document.getElementById('board-stage');
    if (!stage) {
      return;
    }
    renderer.resize(stage.clientWidth, stage.clientHeight);
  }

  const ui = UI.create({
    onStart: function () {
      audio.unlock();
      beginNewRun();
    },
    onResume: function () {
      audio.unlock();
      resumeGame();
    },
    onRestart: function () {
      audio.unlock();
      beginNewRun();
    },
    onMenu: function () {
      returnToTitle();
    },
    onTogglePause: function () {
      if (screen === 'playing') {
        pauseGame();
      } else if (screen === 'paused') {
        resumeGame();
      }
    },
    onToggleSound: function () {
      audio.unlock();
      toggleSound();
    },
    onCycleTouch: function () {
      cycleTouchMode();
    },
    onToggleView: function () {
      toggleView();
    },
    onSelectSpeed: function (speed) {
      if (!Engine.CONFIG.speeds[speed]) return;
      selectedSpeed = speed;
      settings = Storage.setSettings({ speed: speed });
      refreshTitlePreview();
    },
    onSelectStage: function (stage) {
      if (stage < 1 || stage > Storage.getLevels().unlocked) return;
      selectedStage = stage;
      refreshTitlePreview();
    },
    onNextStage: function () {
      audio.unlock();
      if (selectedStage < Levels.count) selectedStage += 1;
      beginNewRun();
    },
    onOpenBoard: function () {
      openBoard();
    },
    onBoardBack: function () {
      closeBoard();
    },
    onBoardMode: function (mode) {
      openBoard(mode);
    },
    getInitials: function () {
      return settings.initials || '';
    },
    onBoardScope: function (scope) {
      boardScope = scope === 'world' ? 'world' : 'local';
      if (screen === 'board') showBoardNow(true);
    },
    onPostWorld: function (initials) {
      audio.unlock();
      postWorld(initials);
    },
    onSubmitInitials: function (initials) {
      submitInitials(initials);
    },
    onShare: function () {
      shareResult();
    },
    onReplay: function () {
      audio.unlock();
      if (lastSummary) {
        startReplay(lastSummary.run, 'over');
      }
    },
    onWatchDaily: function () {
      audio.unlock();
      startReplay(Storage.getDaily(Engine.today()).bestRun, 'title');
    },
    onReplayExit: function () {
      exitReplay();
    },
    onToggleMotion: function () {
      toggleReducedMotion();
    },
    onDir: function (dir) {
      audio.unlock();
      if (game && (screen === 'playing' || screen === 'countdown')) {
        Engine.queueTurn(game, dir);
      }
    },
    onCycleTheme: function () {
      applyTheme(Themes.nextId(settings.theme), true, false);
    },
    onSelectTheme: function (themeId) {
      applyTheme(themeId, true, false);
    },
    onSelectMode: function (mode) {
      if (Engine.MODES.indexOf(mode) === -1) {
        return;
      }
      const previous = selectedMode;
      selectedMode = mode;
      viewForMode(mode, function (ok) {
        if (!ok && mode === 'cube') {
          selectedMode = previous;
        }
        refreshTitlePreview();
      });
    }
  });

  const input = Input.create({
    onDir: function (dir) {
      audio.unlock();
      if (!game) {
        return;
      }
      if (screen === 'playing' || screen === 'countdown') {
        Engine.queueTurn(game, dir);
      }
    },
    onAction: function (action) {
      audio.unlock();
      if (action === 'mute') {
        toggleSound();
        return;
      }
      if (action === 'theme') {
        applyTheme(Themes.nextId(settings.theme), true, false);
        return;
      }
      if (action === 'escape') {
        if (screen === 'replay') {
          exitReplay();
        } else if (screen === 'board') {
          closeBoard();
        } else if (screen === 'playing' || screen === 'paused' || screen === 'over' ||
            screen === 'countdown' || screen === 'dying') {
          returnToTitle();
        }
        return;
      }
      if (action === 'view') {
        toggleView();
        return;
      }
      if (action === 'board') {
        if (screen === 'board') {
          closeBoard();
        } else {
          openBoard();
        }
        return;
      }
      if (action === 'space' || action === 'pause') {
        if (screen === 'playing') {
          pauseGame();
        } else if (screen === 'paused') {
          resumeGame();
        } else if (action === 'space' && screen === 'title') {
          beginNewRun();
        } else if (action === 'space' && screen === 'over') {
          beginNewRun();
        }
        return;
      }
      if (action === 'enter') {
        if (screen === 'title' || screen === 'over') {
          beginNewRun();
        } else if (screen === 'paused') {
          resumeGame();
        }
        return;
      }
      if (action === 'restart') {
        if (screen === 'playing' || screen === 'paused' || screen === 'over' ||
            screen === 'countdown' || screen === 'dying') {
          beginNewRun();
        }
      }
    }
  });

  // Read-only hook for automated testing: open index.html?debug
  if (/[?&]debug\b/.test(window.location.search)) {
    window.__snake = {
      get game() { return game; },
      get screen() { return screen; },
      get demoTick() { return demo ? demo.tick : null; },
      get view() { return view; }
    };
  }

  // Vercel Web Analytics (cookie-free page views). Only on the live site, so
  // local copies and file:// stay offline. Enable it in the Vercel dashboard.
  function loadAnalytics() {
    if (!/(^|\.)biasharasoftwares\.com$/.test(window.location.hostname)) {
      return;
    }
    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    const script = document.createElement('script');
    script.defer = true;
    script.src = '/_vercel/insights/script.js';
    document.head.appendChild(script);
  }

  function init() {
    loadAnalytics();
    ui.bind();
    const initialTheme = Themes.apply(settings.theme, { deferBg: true });
    currentTheme = initialTheme;
    const stage = document.getElementById('board-stage');
    renderer.init(stage, initialTheme);
    renderer.setReducedMotion(isReducedMotion());
    ui.updateViewButton('2d');
    if (settings.view === '3d') {
      setView('3d', false);
    }
    game = newGameForMode(selectedMode);
    ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
    ui.updateSoundButtons(settings.sound !== false);
    const touchMode = settings.touch || 'swipe';
    input.setSwipeEnabled(touchMode === 'swipe');
    ui.updateTouchButtons(touchMode);
    ui.updateMotionButton(isReducedMotion());
    demo = makeDemo();
    ui.showTitle(getTitleInfo());
    if (Online) {
      Online.available().then(function (ok) {
        worldAvailable = ok;
        if (ok && screen === 'board') showBoardNow(true);
      });
    }

    input.attach(stage);
    if (osReducedMotion && typeof osReducedMotion.addEventListener === 'function') {
      osReducedMotion.addEventListener('change', function () {
        const effective = isReducedMotion();
        renderer.setReducedMotion(effective);
        ui.updateMotionButton(effective);
        if (screen === 'title') demo = makeDemo();
      });
    }
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && (screen === 'playing' || screen === 'countdown')) {
        pauseGame();
      }
    });
    window.addEventListener('blur', function () {
      if (screen === 'playing' || screen === 'countdown') {
        pauseGame();
      }
    });

    lastFrameTime = performance.now();
    rafId = window.requestAnimationFrame(frame);

    // Defer background image loading until after the board has rendered.
    window.requestAnimationFrame(function () {
      Themes.loadBackground(initialTheme);
    });
  }

  window.addEventListener('beforeunload', function () {
    clearCountdown();
    clearDeathTimer();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
    input.detach();
    renderer.dispose();
  });

  init();
}());
