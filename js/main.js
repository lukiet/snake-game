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
  let screen = 'title'; // 'title' | 'countdown' | 'playing' | 'paused' | 'dying' | 'over'
  let game = null;
  let paused = false;
  let countdownTimer = null;
  let deathTimer = null;
  let countdownSteps = 0;
  let acc = 0;
  let lastFrameTime = 0;
  let rafId = null;

  const osReducedMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function isReducedMotion() {
    return Boolean(settings.reducedMotion || (osReducedMotion && osReducedMotion.matches));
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

  function clearDeathTimer() {
    if (deathTimer !== null) {
      window.clearTimeout(deathTimer);
      deathTimer = null;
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
    clearDeathTimer();
    game = newGameForMode(selectedMode);
    paused = false;
    acc = 0;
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
    clearDeathTimer();
    paused = false;
    acc = 0;
    game = newGameForMode(selectedMode);
    screen = 'title';
    ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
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
    const next = !settings.reducedMotion;
    settings = Storage.setSettings({ reducedMotion: next });
    const effective = isReducedMotion();
    renderer.setReducedMotion(effective);
    ui.updateMotionButton(effective);
  }

  function handleRunFinished(delayMs) {
    clearDeathTimer();
    const finishedGame = game;
    const summary = Engine.summarize(finishedGame);
    summary.deathCause = finishedGame.deathCause;
    const result = Storage.recordRun(summary);
    ui.updateHud(finishedGame, result.best, comboWindowTicks());

    const showCard = function () {
      screen = 'over';
      if (result.newBest && summary.score > 0) {
        audio.play('newBest');
      }
      ui.showGameOver(summary, result);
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
        ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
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
    onCycleTouch: function () {
      cycleTouchMode();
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
      if (mode !== 'classic' && mode !== 'wrap' && mode !== 'daily') {
        return;
      }
      selectedMode = mode;
      game = newGameForMode(selectedMode);
      ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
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
    renderer.setReducedMotion(isReducedMotion());
    game = newGameForMode(selectedMode);
    ui.updateHud(game, getBest(selectedMode), comboWindowTicks());
    ui.updateSoundButtons(settings.sound !== false);
    const touchMode = settings.touch || 'swipe';
    input.setSwipeEnabled(touchMode === 'swipe');
    ui.updateTouchButtons(touchMode);
    ui.updateMotionButton(isReducedMotion());
    ui.showTitle(getTitleInfo());

    input.attach(stage);
    if (osReducedMotion && typeof osReducedMotion.addEventListener === 'function') {
      osReducedMotion.addEventListener('change', function () {
        const effective = isReducedMotion();
        renderer.setReducedMotion(effective);
        ui.updateMotionButton(effective);
      });
    }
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
    clearDeathTimer();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
    input.detach();
    renderer.dispose();
  });

  init();
}());
