(function (root) {
  'use strict';

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function formatNumber(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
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

      function on(id, name, argFn) {
        const node = el(id);
        if (node) {
          node.addEventListener('click', function () {
            if (cb[name]) cb[name](argFn ? argFn() : undefined);
          });
        }
      }
      on('btn-open-board', 'onOpenBoard');
      on('btn-view', 'onToggleView');
      on('btn-over-next', 'onNextStage');
      Array.prototype.slice.call(document.querySelectorAll('[data-speed]')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (cb.onSelectSpeed) cb.onSelectSpeed(btn.getAttribute('data-speed'));
        });
      });
      on('btn-board-back', 'onBoardBack');
      on('btn-share', 'onShare');
      on('btn-over-replay', 'onReplay');
      on('btn-watch-daily', 'onWatchDaily');
      on('btn-replay-exit', 'onReplayExit');
      Array.prototype.slice.call(document.querySelectorAll('[data-board-mode]')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (cb.onBoardMode) cb.onBoardMode(btn.getAttribute('data-board-mode'));
        });
      });
      Array.prototype.slice.call(document.querySelectorAll('[data-board-scope]')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (cb.onBoardScope) cb.onBoardScope(btn.getAttribute('data-board-scope'));
        });
      });
      const worldForm = el('world-form');
      if (worldForm) {
        worldForm.addEventListener('submit', function (e) {
          e.preventDefault();
          const input = el('world-input');
          if (cb.onPostWorld) cb.onPostWorld(input ? input.value : '');
        });
      }
      const form = el('initials-form');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const input = el('initials-input');
          if (cb.onSubmitInitials) cb.onSubmitInitials(input ? input.value : '');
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
      [els.screenTitle, els.screenCountdown, els.screenPause, els.screenOver, el('screen-board')].forEach(function (node) {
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
      const MODE_NOTES = {
        classic: 'Walls are deadly. Eat, combo, survive.',
        wrap: 'No walls: leave one side, come back on the other.',
        levels: 'Reach the apple goal on each map to unlock the next.',
        cube: 'The snake crawls around a cube (3D). ← → turn left / right.',
        daily: 'Same board for everyone today. Rush speed: faster with every apple.'
      };
      const note = el('mode-note');
      if (note) note.textContent = MODE_NOTES[info.mode] || '';
      const speedGroup = el('speed-group');
      if (speedGroup) speedGroup.hidden = info.mode === 'daily';
      Array.prototype.slice.call(document.querySelectorAll('[data-speed]')).forEach(function (btn) {
        const active = btn.getAttribute('data-speed') === info.speed;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const stageGroup = el('stage-group');
      if (stageGroup) {
        stageGroup.hidden = info.mode !== 'levels';
        if (info.mode === 'levels' && info.stages) renderStages(info);
      }
      const watch = el('btn-watch-daily');
      if (watch) {
        watch.hidden = !(info.mode === 'daily' && info.daily && info.daily.bestRun);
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
      const levelWin = won && summary.mode === 'levels';
      if (els.overTitle) {
        els.overTitle.textContent = levelWin ? 'Level ' + summary.stage + ' complete!' : (won ? 'Board Cleared!' : 'Game Over');
      }
      const next = el('btn-over-next');
      if (next) {
        next.hidden = !(levelWin && result && result.hasNextStage);
      }
      if (els.overBadge) {
        const isNewBest = Boolean(result && result.newBest && summary && summary.score > 0);
        els.overBadge.hidden = !isNewBest;
        els.overBadge.textContent = isNewBest ? 'NEW BEST!' : '';
      }
      if (els.overCause) {
        if (levelWin) {
          els.overCause.textContent = result && result.hasNextStage ? 'Next level unlocked.' : 'You finished every level!';
        } else if (won) {
          els.overCause.textContent = 'Every tile filled. Incredible!';
        } else if (summary && summary.deathCause === 'obstacle') {
          els.overCause.textContent = 'Hit an obstacle';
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

      const form = el('initials-form');
      const saved = el('initials-saved');
      if (saved) saved.hidden = true;
      if (form) {
        const qualifies = Boolean(result && result.qualifiesTop10);
        form.hidden = !qualifies;
        if (qualifies) {
          el('initials-label').textContent = 'Top 10 (#' + result.rank + ')! Enter your initials';
          const input = el('initials-input');
          input.value = lastInitials;
          window.setTimeout(function () { input.focus(); input.select(); }, 50);
        }
      }

      showWorldPost(false);

      const list = el('over-achievements');
      if (list) {
        list.textContent = '';
        const unlocked = (result && result.unlocked) || [];
        unlocked.forEach(function (a) { list.appendChild(achItem(a, true)); });
        list.hidden = unlocked.length === 0;
      }

      const shareWrap = el('share-wrap');
      if (shareWrap) {
        const text = result && result.shareText;
        shareWrap.hidden = !text;
        el('share-text').textContent = text || '';
        el('share-status').textContent = '';
      }
    }

    let lastInitials = '';

    function renderStages(info) {
      const grid = el('stage-grid');
      grid.textContent = '';
      info.stages.forEach(function (st) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'stage-btn' + (st.stage === info.stage ? ' is-active' : '');
        b.disabled = !st.unlocked;
        b.setAttribute('aria-pressed', st.stage === info.stage ? 'true' : 'false');
        b.setAttribute('aria-label', 'Level ' + st.stage + ': ' + st.name + (st.unlocked ? '' : ' (locked)'));
        const num = document.createElement('strong');
        num.textContent = st.unlocked ? String(st.stage) : '🔒';
        const name = document.createElement('span');
        name.textContent = st.name;
        const best = document.createElement('small');
        best.textContent = st.best ? formatNumber(st.best) : (st.unlocked ? 'goal ' + st.goal : '');
        b.appendChild(num);
        b.appendChild(name);
        b.appendChild(best);
        b.addEventListener('click', function () {
          if (cb.onSelectStage) cb.onSelectStage(st.stage);
        });
        grid.appendChild(b);
      });
    }

    function achItem(a, isNew) {
      const li = document.createElement('li');
      if (!isNew && !a.unlocked) li.className = 'is-locked';
      const name = document.createElement('strong');
      name.textContent = (isNew ? '🏆 ' : (a.unlocked ? '🏆 ' : '🔒 ')) + a.name;
      const desc = document.createElement('span');
      desc.textContent = a.description;
      li.appendChild(name);
      li.appendChild(desc);
      return li;
    }

    function showWorldPost(show) {
      const form = el('world-form');
      if (!form) return;
      form.hidden = !show;
      const input = el('world-input');
      const btn = el('btn-world-post');
      input.disabled = false;
      btn.disabled = false;
      if (show && !input.value) input.value = lastInitials || (cb.getInitials ? cb.getInitials() : '');
      el('world-status').textContent = '';
    }

    /** state: 'sending' | 'done' | 'error' */
    function setWorldStatus(text, state) {
      const status = el('world-status');
      if (status) status.textContent = text;
      const busy = state === 'sending' || state === 'done';
      const input = el('world-input');
      const btn = el('btn-world-post');
      if (input) input.disabled = busy;
      if (btn) btn.disabled = busy;
    }

    function initialsSaved(initials, rank) {
      lastInitials = initials;
      const worldInput = el('world-input');
      if (worldInput && !worldInput.disabled) worldInput.value = initials;
      const form = el('initials-form');
      if (form) form.hidden = true;
      const saved = el('initials-saved');
      if (saved) {
        saved.hidden = false;
        saved.textContent = rank ? 'Saved as ' + initials + ' at #' + rank + '.' : 'Not saved.';
      }
      const retry = el('btn-over-retry');
      if (retry) retry.focus();
    }

    function setShareStatus(text) {
      const node = el('share-status');
      if (node) node.textContent = text;
    }

    function showBoard(data) {
      hideAllOverlays();
      const screen = el('screen-board');
      screen.hidden = false;
      Array.prototype.slice.call(document.querySelectorAll('[data-board-mode]')).forEach(function (btn) {
        const active = btn.getAttribute('data-board-mode') === data.mode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      const scope = data.scope === 'world' && data.worldAvailable ? 'world' : 'local';
      el('board-scope').hidden = !data.worldAvailable;
      Array.prototype.slice.call(document.querySelectorAll('[data-board-scope]')).forEach(function (btn) {
        const active = btn.getAttribute('data-board-scope') === scope;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      let rows = data.top10;
      let emptyText = 'No scores yet. Go set one!';
      if (scope === 'world') {
        const w = data.world || { loading: true };
        rows = w.entries || [];
        emptyText = w.loading ? 'Loading world scores…'
          : (w.error ? 'Could not load the world board. Try again later.' : 'No world scores yet. Be the first!');
      }

      const list = el('board-list');
      list.textContent = '';
      rows.forEach(function (row) {
        const li = document.createElement('li');
        const ini = document.createElement('span');
        ini.className = 'initials';
        ini.textContent = row.initials;
        const meta = document.createElement('span');
        meta.className = 'meta';
        meta.textContent = '🍎' + row.apples + ' · Lv ' + row.level + (row.speed ? ' · ' + row.speed : '') + ' · ' + row.date;
        const score = document.createElement('span');
        score.className = 'score';
        score.textContent = formatNumber(row.score);
        li.appendChild(ini);
        li.appendChild(meta);
        li.appendChild(score);
        list.appendChild(li);
      });
      el('board-empty').hidden = rows.length > 0;
      el('board-empty').textContent = emptyText;

      const st = data.stats;
      const grid = el('stats-grid');
      grid.textContent = '';
      [
        ['Runs', formatNumber(st.runs)],
        ['Apples', formatNumber(st.apples)],
        ['Time played', formatTime(st.timeMs)],
        ['Best combo', 'x' + st.maxCombo],
        ['Bonus food', formatNumber(st.bonusEaten)],
        ['Longest snake', formatNumber(st.bestLength)],
        ['Boards cleared', formatNumber(st.wins)],
        ['Daily streak', String(data.daily.streak || 0)]
      ].forEach(function (pair) {
        const item = document.createElement('div');
        item.className = 'summary-item';
        const label = document.createElement('span');
        label.className = 'stat-label';
        label.textContent = pair[0];
        const val = document.createElement('strong');
        val.className = 'summary-val';
        val.textContent = pair[1];
        item.appendChild(label);
        item.appendChild(val);
        grid.appendChild(item);
      });

      const ach = el('ach-list');
      ach.textContent = '';
      data.achievements.forEach(function (a) { ach.appendChild(achItem(a, false)); });

      if (!data.keepFocus) el('btn-board-back').focus();
    }

    function showReplayBanner(show) {
      const banner = el('replay-banner');
      if (banner) banner.hidden = !show;
      if (show) hideAllOverlays();
    }

    function updateViewButton(view) {
      const btn = el('btn-view');
      if (!btn) return;
      btn.textContent = view === 'loading' ? '…' : (view === '3d' ? '2D' : '3D');
      btn.setAttribute('aria-label', view === '3d' ? 'Switch to 2D view' : 'Switch to 3D view');
      btn.disabled = view === 'loading';
    }

    let toastTimer = null;
    function toast(text) {
      const node = el('toast');
      if (!node) return;
      node.textContent = text;
      node.hidden = false;
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () { node.hidden = true; toastTimer = null; }, 2600);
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
      if (els.hudApples) {
        els.hudApples.textContent = state.goal ? state.apples + '/' + state.goal : formatNumber(state.apples);
      }
      if (els.hudMode) {
        const labels = { classic: 'Classic', wrap: 'Wrap', daily: 'Daily', cube: 'Cube', levels: 'Level ' + state.stage };
        const speedLabel = state.speed && state.mode !== 'daily' ? ' · ' + state.speed : '';
        els.hudMode.textContent = (labels[state.mode] || state.mode) + speedLabel;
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
      initialsSaved: initialsSaved,
      showWorldPost: showWorldPost,
      setWorldStatus: setWorldStatus,
      setShareStatus: setShareStatus,
      showBoard: showBoard,
      showReplayBanner: showReplayBanner,
      toast: toast,
      updateViewButton: updateViewButton,
      formatNumber: formatNumber
    };
  }

  root.SnakeUI = {
    create: create
  };
}(window));
