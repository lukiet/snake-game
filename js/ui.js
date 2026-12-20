(function (root) {
  'use strict';

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString();
  }

  function create(callbacks) {
    const cb = callbacks || {};
    const els = {};

    function el(id) {
      return document.getElementById(id);
    }

    function bind() {
      els.app = el('app');
      els.hudScore = el('hud-score');
      els.hudBest = el('hud-best');
      els.hudLevel = el('hud-level');
      els.hudApples = el('hud-apples');
      els.hudMode = el('hud-mode');
      els.comboWrap = el('combo-wrap');
      els.hudCombo = el('hud-combo');
      els.comboFill = el('combo-fill');
      els.levelFlash = el('level-flash');
      els.dpad = el('dpad');
      els.hudPauseBtn = el('btn-pause');
      els.hudMuteBtn = el('btn-mute');
      els.hudThemeBtn = el('btn-theme');

      els.screenTitle = el('screen-title');
      els.screenCountdown = el('screen-countdown');
      els.countdownValue = el('countdown-value');
      els.screenPause = el('screen-pause');
      els.screenOver = el('screen-over');

      els.modeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-mode]'));
      els.themeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-theme-choice]'));
      els.titleBest = el('title-best');
      els.titleDailyInfo = el('title-daily-info');

      els.overTitle = el('over-title');
      els.overBadge = el('over-badge');
      els.overCause = el('over-cause');
      els.overScore = el('over-score');
      els.overBest = el('over-best');
      els.overApples = el('over-apples');
      els.overLength = el('over-length');
      els.overTime = el('over-time');
      els.overLevel = el('over-level');
      els.overCombo = el('over-combo');

      if (el('btn-play')) {
        el('btn-play').addEventListener('click', function () {
          if (cb.onStart) cb.onStart();
        });
      }
      if (el('btn-resume')) {
        el('btn-resume').addEventListener('click', function () {
          if (cb.onResume) cb.onResume();
        });
      }
      if (el('btn-pause-restart')) {
        el('btn-pause-restart').addEventListener('click', function () {
          if (cb.onRestart) cb.onRestart();
        });
      }
      if (el('btn-pause-menu')) {
        el('btn-pause-menu').addEventListener('click', function () {
          if (cb.onMenu) cb.onMenu();
        });
      }
      if (el('btn-pause-mute')) {
        el('btn-pause-mute').addEventListener('click', function () {
          if (cb.onToggleSound) cb.onToggleSound();
        });
      }
      if (el('btn-pause-touch')) {
        el('btn-pause-touch').addEventListener('click', function () {
          if (cb.onCycleTouch) cb.onCycleTouch();
        });
      }
      if (el('btn-pause-motion')) {
        el('btn-pause-motion').addEventListener('click', function () {
          if (cb.onToggleMotion) cb.onToggleMotion();
        });
      }
      Array.prototype.slice.call(document.querySelectorAll('[data-dpad]')).forEach(function (btn) {
        btn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (cb.onDir) cb.onDir(btn.getAttribute('data-dpad'));
        });
      });
      if (el('btn-over-retry')) {
        el('btn-over-retry').addEventListener('click', function () {
          if (cb.onRestart) cb.onRestart();
        });
      }
      if (el('btn-over-menu')) {
        el('btn-over-menu').addEventListener('click', function () {
          if (cb.onMenu) cb.onMenu();
        });
      }
      if (els.hudPauseBtn) {
        els.hudPauseBtn.addEventListener('click', function () {
          if (cb.onTogglePause) cb.onTogglePause();
        });
      }
      if (els.hudMuteBtn) {
        els.hudMuteBtn.addEventListener('click', function () {
          if (cb.onToggleSound) cb.onToggleSound();
        });
      }
      if (els.hudThemeBtn) {
        els.hudThemeBtn.addEventListener('click', function () {
          if (cb.onCycleTheme) cb.onCycleTheme();
        });
      }

      els.modeButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (cb.onSelectMode) cb.onSelectMode(btn.getAttribute('data-mode'));
        });
      });

      els.themeButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (cb.onSelectTheme) cb.onSelectTheme(btn.getAttribute('data-theme-choice'));
        });
      });
    }

    function hideAllOverlays() {
      [els.screenTitle, els.screenCountdown, els.screenPause, els.screenOver].forEach(function (node) {
        if (node) {
          node.hidden = true;
        }
      });
    }

    function showTitle(info) {
      hideAllOverlays();
      if (els.screenTitle) {
        els.screenTitle.hidden = false;
      }
      updateTitle(info);
    }

    function updateTitle(info) {
      if (!info) {
        return;
      }
      els.modeButtons.forEach(function (btn) {
        const active = btn.getAttribute('data-mode') === info.mode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      els.themeButtons.forEach(function (btn) {
        const active = btn.getAttribute('data-theme-choice') === info.themeId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (els.titleBest) {
        els.titleBest.textContent = formatNumber(info.best);
      }
      if (els.titleDailyInfo) {
        if (info.mode === 'daily') {
          els.titleDailyInfo.hidden = false;
          const played = info.daily && info.daily.played;
          els.titleDailyInfo.textContent = played
            ? 'Today\'s Daily: played (practice run)'
            : 'Today\'s Daily: ready for official run';
        } else {
          els.titleDailyInfo.hidden = true;
        }
      }
    }

    function showCountdown(value) {
      hideAllOverlays();
      if (els.screenCountdown) {
        els.screenCountdown.hidden = false;
      }
      if (els.countdownValue) {
        els.countdownValue.textContent = String(value);
      }
    }

    function showPlaying() {
      hideAllOverlays();
    }

    function showPause() {
      hideAllOverlays();
      if (els.screenPause) {
        els.screenPause.hidden = false;
      }
    }

    function showGameOver(summary, result) {
      hideAllOverlays();
      if (els.screenOver) {
        els.screenOver.hidden = false;
      }
      const won = Boolean(summary && summary.won);
      if (els.overTitle) {
        els.overTitle.textContent = won ? 'Board Cleared!' : 'Game Over';
      }
      if (els.overBadge) {
        const isNewBest = Boolean(result && result.newBest && summary && summary.score > 0);
        els.overBadge.hidden = !isNewBest;
        els.overBadge.textContent = isNewBest ? 'NEW BEST!' : '';
      }
      if (els.overCause) {
        if (won) {
          els.overCause.textContent = 'Every tile filled. Incredible!';
        } else if (summary && summary.deathCause === 'wall') {
          els.overCause.textContent = 'Hit the wall';
        } else if (summary && summary.deathCause === 'self') {
          els.overCause.textContent = 'Ran into yourself';
        } else {
          els.overCause.textContent = '';
        }
      }
      if (els.overScore) els.overScore.textContent = formatNumber(summary ? summary.score : 0);
      if (els.overBest) els.overBest.textContent = formatNumber(result ? result.best : 0);
      if (els.overApples) els.overApples.textContent = formatNumber(summary ? summary.apples : 0);
      if (els.overLength) els.overLength.textContent = formatNumber(summary ? summary.length : 0);
      if (els.overTime) els.overTime.textContent = formatTime(summary ? summary.timeMs : 0);
      if (els.overLevel) els.overLevel.textContent = String(summary && summary.level ? summary.level : 1);
      if (els.overCombo) els.overCombo.textContent = 'x' + String(summary && summary.maxCombo ? summary.maxCombo : 1);
    }

    let levelFlashTimer = null;
    let comboPulseTimer = null;

    function showLevelFlash(level) {
      if (!els.levelFlash) {
        return;
      }
      if (levelFlashTimer !== null) {
        window.clearTimeout(levelFlashTimer);
      }
      els.levelFlash.textContent = 'LEVEL ' + String(level);
      els.levelFlash.hidden = false;
      levelFlashTimer = window.setTimeout(function () {
        if (els.levelFlash) {
          els.levelFlash.hidden = true;
        }
        levelFlashTimer = null;
      }, 1100);
    }

    function pulseCombo() {
      if (!els.comboWrap) {
        return;
      }
      if (comboPulseTimer !== null) {
        window.clearTimeout(comboPulseTimer);
      }
      els.comboWrap.classList.add('is-pulse');
      comboPulseTimer = window.setTimeout(function () {
        if (els.comboWrap) {
          els.comboWrap.classList.remove('is-pulse');
        }
        comboPulseTimer = null;
      }, 220);
    }

    function updateHud(state, best, comboWindow) {
      if (!state) {
        return;
      }
      if (els.hudScore) els.hudScore.textContent = formatNumber(state.score);
      if (els.hudBest) els.hudBest.textContent = formatNumber(Math.max(best || 0, state.score || 0));
      if (els.hudLevel) els.hudLevel.textContent = String(state.level || 1);
      if (els.hudApples) els.hudApples.textContent = formatNumber(state.apples);
      if (els.hudMode) {
        els.hudMode.textContent = state.mode === 'daily'
          ? 'Daily'
          : (state.mode === 'wrap' ? 'Wrap' : 'Classic');
      }
      if (els.comboWrap && els.hudCombo && els.comboFill) {
        const combo = state.combo || 1;
        const left = state.comboTicksLeft || 0;
        const win = comboWindow || 30;
        const show = combo > 1 || left > 0;
        els.comboWrap.hidden = !show;
        els.hudCombo.textContent = 'x' + String(combo);
        const pct = Math.max(0, Math.min(100, Math.round((left / win) * 100)));
        els.comboFill.style.width = pct + '%';
        const track = els.comboFill.parentNode;
        if (track && track.setAttribute) {
          track.setAttribute('aria-valuenow', String(pct));
        }
      }
    }

    function updateTouchButtons(touchMode) {
      const btn = el('btn-pause-touch');
      const labels = { swipe: 'Touch: Swipe', dpad: 'Touch: D-Pad', off: 'Touch: Off' };
      if (btn) {
        btn.textContent = labels[touchMode] || labels.swipe;
      }
      if (els.dpad) {
        els.dpad.hidden = touchMode !== 'dpad';
      }
    }

    function updateMotionButton(reduced) {
      const btn = el('btn-pause-motion');
      if (btn) {
        btn.textContent = reduced ? 'Motion: Reduced' : 'Motion: Normal';
      }
    }

    function updateSoundButtons(enabled) {
      const label = enabled ? 'Sound: On' : 'Sound: Off';
      const icon = enabled ? '🔊' : '🔇';
      if (els.hudMuteBtn) {
        els.hudMuteBtn.textContent = icon;
        els.hudMuteBtn.setAttribute('aria-label', label);
        els.hudMuteBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      }
      const pauseMute = el('btn-pause-mute');
      if (pauseMute) {
        pauseMute.textContent = label;
      }
    }

    return {
      bind: bind,
      showTitle: showTitle,
      updateTitle: updateTitle,
      showCountdown: showCountdown,
      showPlaying: showPlaying,
      showPause: showPause,
      showGameOver: showGameOver,
      showLevelFlash: showLevelFlash,
      pulseCombo: pulseCombo,
      updateHud: updateHud,
      updateSoundButtons: updateSoundButtons,
      updateTouchButtons: updateTouchButtons,
      updateMotionButton: updateMotionButton,
      formatTime: formatTime,
      formatNumber: formatNumber
    };
  }

  root.SnakeUI = {
    create: create
  };
}(window));
