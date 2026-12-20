/*
 * Snake storage: versioned save data in localStorage (best scores, settings,
 * top 10, daily challenge, stats, achievements).
 * Loads as a classic <script> (defines window.SnakeStorage) and with require() in Node.
 * Public API: docs/ENGINE-API.md. Owner: Claude (branch claude/game-logic).
 *
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'snake.v1';
  var MODES = ['classic', 'wrap', 'daily', 'levels', 'cube'];
  var LEVEL_COUNT = 10;

  var ACHIEVEMENTS = [
    { id: 'first-bite', name: 'First Bite', description: 'Eat your first apple', test: function (r) { return r.apples >= 1; } },
    { id: 'combo-king', name: 'Combo King', description: 'Reach a ×5 combo', test: function (r) { return r.maxCombo >= 5; } },
    { id: 'speed-demon', name: 'Speed Demon', description: 'Reach level 10', test: function (r) { return r.level >= 10; } },
    { id: 'greedy', name: 'Greedy', description: 'Eat 3 bonus foods in one run', test: function (r) { return r.bonusEaten >= 3; } },
    { id: 'close-call', name: 'Close Call', description: 'Eat an apple next to a wall at level 6+', test: function (r) { return r.closeCalls >= 1; } },
    { id: 'marathon', name: 'Marathon', description: 'Survive 5 minutes in one run', test: function (r) { return r.timeMs >= 300000; } },
    { id: 'daily-regular', name: 'Daily Regular', description: 'Play 7 Daily Challenges', test: function (r, d) { return d.daily.played >= 7; } },
    { id: 'board-master', name: 'Board Master', description: 'Fill the whole board', test: function (r) { return !!r.won && r.mode !== 'levels'; } },
    { id: 'maze-runner', name: 'Maze Runner', description: 'Finish all 10 levels', test: function (r) { return r.mode === 'levels' && !!r.won && r.stage === LEVEL_COUNT; } },
    { id: 'cube-crawler', name: 'Cube Crawler', description: 'Eat 20 apples in one Cube run', test: function (r) { return r.mode === 'cube' && r.apples >= 20; } }
  ];

  function publicAchievement(a) { return { id: a.id, name: a.name, description: a.description }; }

  function formatNumber(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function previousDate(dateString) {
    var p = dateString.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) - 86400000);
    var m = d.getUTCMonth() + 1, day = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function sanitizeInitials(s) {
    var clean = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    return clean || '???';
  }

  function top10Rank(list, score) {
    if (!(score > 0)) return null;
    for (var i = 0; i < list.length; i++) if (score > list[i].score) return i + 1;
    return list.length < 10 ? list.length + 1 : null;
  }

  function defaults() {
    return {
      version: 1,
      settings: { theme: 'grove', sound: true, touch: 'swipe', view: '2d', reducedMotion: 'auto', speed: 'normal' },
      best: { classic: 0, wrap: 0, daily: 0, levels: 0, cube: 0 },
      top10: { classic: [], wrap: [], daily: [], levels: [], cube: [] },
      levels: { unlocked: 1, best: {} },
      daily: { lastDate: null, officialScore: null, official: null, bestScore: 0, bestRun: null, streak: 0, played: 0 },
      stats: { runs: 0, apples: 0, ticks: 0, timeMs: 0, maxCombo: 1, bonusEaten: 0, wins: 0, bestLength: 0 },
      achievements: []
    };
  }

  function merge(base, saved) {
    if (!saved || typeof saved !== 'object') return base;
    for (var k in base) {
      if (!Object.prototype.hasOwnProperty.call(saved, k)) continue;
      var b = base[k];
      var s = saved[k];
      if (b && typeof b === 'object' && !Array.isArray(b) && s && typeof s === 'object' && !Array.isArray(s)) {
        base[k] = merge(b, s);
      } else if (s !== undefined) {
        base[k] = s;
      }
    }
    return base;
  }

  /**
   * backend: an object with getItem/setItem (window.localStorage, or an in-memory
   * object in tests). Any backend error is swallowed: the game must never crash
   * because storage is blocked (private browsing).
   */
  function createStorage(backend) {
    var cache = null;

    function load() {
      if (cache) return cache;
      var data = defaults();
      try {
        var raw = backend && backend.getItem(STORAGE_KEY);
        if (raw) data = merge(data, JSON.parse(raw));
      } catch (e) { /* ignore: corrupt or blocked storage */ }
      cache = data;
      return cache;
    }

    function save() {
      try {
        if (backend) backend.setItem(STORAGE_KEY, JSON.stringify(load()));
      } catch (e) { /* ignore: quota or blocked storage */ }
    }

    function checkMode(mode) {
      if (MODES.indexOf(mode) === -1) throw new Error('Unknown mode: ' + mode);
    }

    return {
      load: load,

      getSettings: function () { return load().settings; },

      setSettings: function (partial) {
        var s = load().settings;
        for (var k in partial) if (Object.prototype.hasOwnProperty.call(partial, k)) s[k] = partial[k];
        save();
        return s;
      },

      getBest: function (mode) { checkMode(mode); return load().best[mode] || 0; },

      /**
       * Call once when a run ends (status 'dead' or 'won').
       * summary: SnakeEngine.summarize(game)
       * returns: { newBest, best, qualifiesTop10, rank, unlocked, dailyOfficial }
       */
      recordRun: function (summary) {
        checkMode(summary.mode);
        var data = load();
        var mode = summary.mode;
        var prevBest = data.best[mode] || 0;
        var newBest = summary.score > prevBest;
        if (newBest) data.best[mode] = summary.score;

        var st = data.stats;
        st.runs++;
        st.apples += summary.apples || 0;
        st.ticks += summary.ticks || 0;
        st.timeMs += summary.timeMs || 0;
        st.bonusEaten += summary.bonusEaten || 0;
        if ((summary.maxCombo || 1) > st.maxCombo) st.maxCombo = summary.maxCombo;
        if ((summary.length || 0) > st.bestLength) st.bestLength = summary.length;
        if (summary.won) st.wins++;

        var dailyOfficial = false;
        if (mode === 'daily' && summary.date) {
          var d = data.daily;
          if (d.lastDate !== summary.date) {
            dailyOfficial = true;
            d.streak = d.lastDate === previousDate(summary.date) ? d.streak + 1 : 1;
            d.played++;
            d.lastDate = summary.date;
            d.officialScore = summary.score;
            d.official = { score: summary.score, apples: summary.apples, level: summary.level, maxCombo: summary.maxCombo };
            d.bestScore = summary.score;
            d.bestRun = summary.run || null;
          } else if (summary.score > d.bestScore) {
            d.bestScore = summary.score;
            d.bestRun = summary.run || null;
          }
        }

        var unlocked = [];
        for (var i = 0; i < ACHIEVEMENTS.length; i++) {
          var ach = ACHIEVEMENTS[i];
          if (data.achievements.indexOf(ach.id) === -1 && ach.test(summary, data)) {
            data.achievements.push(ach.id);
            unlocked.push(publicAchievement(ach));
          }
        }

        if (mode === 'levels' && summary.stage) {
          var lv = data.levels;
          var key = String(summary.stage);
          if (summary.score > (lv.best[key] || 0)) lv.best[key] = summary.score;
          if (summary.won) lv.unlocked = Math.min(LEVEL_COUNT, Math.max(lv.unlocked, summary.stage + 1));
        }

        // Levels are compared per stage (best per level), not in a shared top 10.
        var rank = mode === 'levels' ? null : top10Rank(data.top10[mode], summary.score);
        save();
        return {
          newBest: newBest,
          best: data.best[mode],
          qualifiesTop10: rank !== null,
          rank: rank,
          unlocked: unlocked,
          dailyOfficial: dailyOfficial
        };
      },

      /** Save initials for a qualifying run. Returns its rank (1–10) or null. */
      addTop10: function (mode, initials, summary) {
        checkMode(mode);
        var list = load().top10[mode];
        var rank = top10Rank(list, summary.score);
        if (rank === null) return null;
        list.splice(rank - 1, 0, {
          initials: sanitizeInitials(initials),
          score: summary.score,
          apples: summary.apples,
          level: summary.level,
          speed: summary.speed || 'normal',
          date: summary.date
        });
        if (list.length > 10) list.length = 10;
        save();
        return rank;
      },

      /** [{ initials, score, apples, level, date }] best first. */
      getTop10: function (mode) { checkMode(mode); return load().top10[mode].slice(); },

      getStats: function () { return load().stats; },

      /** Level progress: { unlocked: highest playable stage, best: { '1': score, ... } } */
      getLevels: function () { return load().levels; },

      /** { played: boolean, officialScore, bestScore, bestRun, streak, totalPlayed, number } */
      getDaily: function (date) {
        var d = load().daily;
        return {
          played: d.lastDate === date,
          officialScore: d.lastDate === date ? d.officialScore : null,
          bestScore: d.lastDate === date ? d.bestScore : 0,
          bestRun: d.lastDate === date ? d.bestRun : null,
          streak: d.streak,
          totalPlayed: d.played,
          number: dailyNumber(date)
        };
      },

      /** Wordle-style share text for the official daily run ('' if not played). */
      dailyShareText: function (date) {
        var d = load().daily;
        if (d.lastDate !== date || !d.official) return '';
        var o = d.official;
        var text = 'Python Rush Daily #' + dailyNumber(date) + ' \uD83D\uDC0D\n' +
          formatNumber(o.score) + ' pts \u00B7 \uD83C\uDF4E\u00D7' + o.apples +
          ' \u00B7 Lv ' + o.level + ' \u00B7 Combo \u00D7' + o.maxCombo;
        if (d.streak > 1) text += '\n\uD83D\uDD25 ' + d.streak + '-day streak';
        return text;
      },

      /** [{ id, name, description, unlocked }] */
      getAchievements: function () {
        var have = load().achievements;
        return ACHIEVEMENTS.map(function (a) {
          var p = publicAchievement(a);
          p.unlocked = have.indexOf(a.id) !== -1;
          return p;
        });
      },

      /** Wipe all saved data (for a "Reset progress" button). */
      reset: function () { cache = defaults(); save(); }
    };
  }

  // Daily #1 = 2026-12-20
  function dailyNumber(dateString) {
    var p = dateString.split('-');
    var t = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return Math.floor((t - Date.UTC(2026, 11, 20)) / 86400000) + 1;
  }

  var api = { createStorage: createStorage, dailyNumber: dailyNumber, STORAGE_KEY: STORAGE_KEY };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    var backend = null;
    try { backend = root.localStorage; } catch (e) { backend = null; }
    root.SnakeStorage = createStorage(backend);
    root.SnakeStorage.dailyNumber = dailyNumber;
  }
})(this);
