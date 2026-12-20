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
  let screen = 'title'; // 'title' | 'countdown' | 'playing' | 'paused' | 'over'
  let game = null;
  let paused = false;
  let countdownTimer = null;
  let countdownSteps = 0;
  let acc = 0;
  let lastFrameTime = 0;
  let rafId = null;

  const renderer = Render2D.create();
  const audio = Audio.create();
  audio.setEnabled(settings.sound !== false);

  function getBest(mode) {
    return Storage.getBest(mode || selectedMode);
  }

  function newGameForMode(mode) {
    if (mode === 'daily') {
      return Engine.createGame({ mode: 'daily', date: Engine.today() });
    }
    return Engine.createGame({ mode: mode, seed: Engine.randomSeed() });
  }

  function clearCountdown() {
    if (countdownTimer !== null) {
      window.clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function startCountdown(onDone) {
    clearCountdown();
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
    game = newGameForMode(selectedMode);
    paused = false;
    acc = 0;
    ui.updateHud(game, getBest(selectedMode));
    renderer.render(game, game.prevSnake, 0);

    startCountdown(function () {
      Engine.start(game);
      screen = 'playing';
      lastFrameTime = performance.now();
      ui.showPlaying();
    });
  }

  function pauseGame() {
    if (screen !== 'playing' || !game || game.status !== 'playing') {
      return;
    }
    paused = true;
    screen = 'paused';
    ui.showPause();
  }

  function resumeGame() {
    if (screen !== 'paused' || !game || game.status !== 'playing') {
      return;
    }
    startCountdown(function () {
      paused = false;
      acc = 0;
      lastFrameTime = performance.now();
      screen = 'playing';
      ui.showPlaying();
    });
  }

  function returnToTitle() {
    clearCountdown();
    paused = false;
    acc = 0;
    game = newGameForMode(selectedMode);
    screen = 'title';
    ui.updateHud(game, getBest(selectedMode));
    ui.showTitle(getTitleInfo());
    renderer.render(game, game.prevSnake, 0);
  }

  function getTitleInfo() {
    return {
      mode: selectedMode,
      themeId: settings.theme,
      best: getBest(selectedMode),
      daily: Storage.getDaily(Engine.today())
    };
  }

  function applyTheme(themeId, persist, deferBg) {
    const theme = Themes.apply(themeId, { deferBg: deferBg });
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

  function handleRunFinished() {
    screen = 'over';
    const summary = Engine.summarize(game);
    summary.deathCause = game.deathCause;
    const result = Storage.recordRun(summary);
    ui.updateHud(game, result.best);
    ui.showGameOver(summary, result);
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
          break;
        case 'died':
          audio.play('died');
          handleRunFinished();
          break;
        case 'won':
          audio.play('won');
          handleRunFinished();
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
        ui.updateHud(game, getBest(selectedMode));
        if (game.status !== 'playing') {
          acc = 0;
          break;
        }
      }
    }

    const alpha = game && game.status === 'playing' && !paused
      ? Math.min(acc / Engine.tickMs(game), 1)
      : 0;
    renderer.render(game, game ? game.prevSnake : null, alpha);
    rafId = window.requestAnimationFrame(frame);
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
    onCycleTheme: function () {
      applyTheme(Themes.nextId(settings.theme), true, false);
    },
    onSelectTheme: function (themeId) {
      applyTheme(themeId, true, false);
    },
    onSelectMode: function (mode) {
      if (mode !== 'classic' && mode !== 'wrap' && mode !== 'daily') {
        return;
      }
      selectedMode = mode;
      game = newGameForMode(selectedMode);
      ui.updateHud(game, getBest(selectedMode));
      ui.updateTitle(getTitleInfo());
      renderer.render(game, game.prevSnake, 0);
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
        if (screen === 'playing' || screen === 'paused' || screen === 'over') {
          returnToTitle();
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
        if (screen === 'playing' || screen === 'paused' || screen === 'over') {
          beginNewRun();
        }
      }
    }
  });

  function init() {
    ui.bind();
    const initialTheme = Themes.apply(settings.theme, { deferBg: true });
    const stage = document.getElementById('board-stage');
    renderer.init(stage, initialTheme);
    game = newGameForMode(selectedMode);
    ui.updateHud(game, getBest(selectedMode));
    ui.updateSoundButtons(settings.sound !== false);
    ui.showTitle(getTitleInfo());

    input.attach();
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && screen === 'playing') {
        pauseGame();
      }
    });
    window.addEventListener('blur', function () {
      if (screen === 'playing') {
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
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
    input.detach();
    renderer.dispose();
  });

  init();
}());
