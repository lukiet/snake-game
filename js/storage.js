/*
 * Snake storage: versioned save data in localStorage (best scores, settings,
 * top 10, daily challenge, stats, achievements).
 * Loads as a classic <script> (defines window.SnakeStorage) and with require() in Node.
 * Public API: docs/ENGINE-API.md. Owner: Claude (branch claude/game-logic).
 *
 * PHASE 0: every function in the contract exists and returns the documented
 * shape. Top 10, daily, stats and achievements are filled in on claude/game-logic.
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'snake.v1';
  var MODES = ['classic', 'wrap', 'daily'];

  function defaults() {
    return {
      version: 1,
      settings: { theme: 'grove', sound: true, touch: 'swipe', view: '2d', reducedMotion: 'auto' },
      best: { classic: 0, wrap: 0, daily: 0 },
      top10: { classic: [], wrap: [], daily: [] },
      daily: { lastDate: null, officialScore: null, bestScore: 0, bestRun: null, streak: 0, played: 0 },
      stats: { runs: 0, apples: 0, ticks: 0, maxCombo: 1, bonusEaten: 0 },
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
       * summary: { mode, score, apples, length, ticks, level, maxCombo, bonusEaten, won, run, date }
       * returns: { newBest, best, qualifiesTop10, rank, unlocked, dailyOfficial }
       */
      recordRun: function (summary) {
        checkMode(summary.mode);
        var data = load();
        var prevBest = data.best[summary.mode] || 0;
        var newBest = summary.score > prevBest;
        if (newBest) data.best[summary.mode] = summary.score;
        data.stats.runs++;
        data.stats.apples += summary.apples || 0;
        data.stats.ticks += summary.ticks || 0;
        save();
        return {
          newBest: newBest,
          best: data.best[summary.mode],
          qualifiesTop10: false,   // Phase 3
          rank: null,              // Phase 3
          unlocked: [],            // Phase 3
          dailyOfficial: false     // Phase 3
        };
      },

      /** Save initials for a qualifying run. Returns its rank (1–10) or null. Phase 3. */
      addTop10: function (mode, initials, summary) { checkMode(mode); return null; },

      /** [{ initials, score, apples, level, date }] best first. Phase 3. */
      getTop10: function (mode) { checkMode(mode); return load().top10[mode].slice(); },

      getStats: function () { return load().stats; },

      /** { played: boolean, officialScore, bestScore, bestRun, streak, totalPlayed, number }. Phase 3. */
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

      /** Wordle-style share text for the official daily run. Phase 3. */
      dailyShareText: function (date) { return ''; },

      /** [{ id, name, description, unlocked }]. Phase 3. */
      getAchievements: function () { return []; },

      /** Wipe all saved data (for a "Reset progress" button). */
      reset: function () { cache = defaults(); save(); }
    };
  }

  // Daily #1 = 2026-12-21
  function dailyNumber(dateString) {
    var p = dateString.split('-');
    var t = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    return Math.floor((t - Date.UTC(2026, 11, 21)) / 86400000) + 1;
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
