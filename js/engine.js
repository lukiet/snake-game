/*
 * Snake engine: pure, deterministic game rules.
 * No DOM, no canvas, no Math.random, no Date inside the simulation.
 * Loads as a classic <script> (defines window.SnakeEngine) and with require() in Node.
 * Public API: docs/ENGINE-API.md. Owner: Claude (branch claude/game-logic).
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- config
  var CONFIG = {
    cols: 30,
    rows: 20,
    startLength: 3,
    baseTickRate: 7,        // ticks per second at level 1
    tickRatePerLevel: 0.9,  // added per level
    maxLevel: 10,
    applesPerLevel: 5,
    applePoints: 10,        // × level × combo
    comboWindow: 30,        // ticks to eat again to keep the combo
    maxCombo: 5,
    bonusEvery: 7,          // a bonus food appears after every Nth apple
    bonusLifetime: 50,      // ticks
    bonusMaxPoints: 200,    // × level, decays linearly...
    bonusMinPoints: 20,     // ...down to this × level
    winBonus: 10000,
    maxQueuedTurns: 2,
    runVersion: 1
  };

  var DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };
  var OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  var MODES = { classic: true, wrap: true, daily: true };

  // ---------------------------------------------------------------- rng
  // mulberry32: the state lives in game state, so a game can be cloned/serialized.
  function nextRandom(state) {
    var t = (state.rng = (state.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // FNV-1a 32-bit hash of a string → uint32 seed
  function hashString(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  /** Seed for the Daily Challenge, e.g. dailySeed('2026-12-21'). */
  function dailySeed(dateString) {
    return hashString('snake-daily-' + dateString);
  }

  /** Random seed for non-daily games. For callers only, never used inside step(). */
  function randomSeed() {
    return (Math.random() * 4294967296) >>> 0;
  }

  /** Today's local date as 'YYYY-MM-DD'. For callers only. */
  function today(date) {
    var d = date || new Date();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    return d.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (day.length < 2 ? '0' + day : day);
  }

  // ---------------------------------------------------------------- helpers
  function key(x, y) { return x + ',' + y; }

  function freeCells(state) {
    var occupied = {};
    var i;
    for (i = 0; i < state.snake.length; i++) occupied[key(state.snake[i].x, state.snake[i].y)] = true;
    if (state.food) occupied[key(state.food.x, state.food.y)] = true;
    if (state.bonus) occupied[key(state.bonus.x, state.bonus.y)] = true;
    var cells = [];
    for (var y = 0; y < state.rows; y++) {
      for (var x = 0; x < state.cols; x++) {
        if (!occupied[key(x, y)]) cells.push({ x: x, y: y });
      }
    }
    return cells;
  }

  function randomFreeCell(state) {
    var cells = freeCells(state);
    if (cells.length === 0) return null;
    return cells[Math.floor(nextRandom(state) * cells.length)];
  }

  function copyCells(cells) {
    var out = new Array(cells.length);
    for (var i = 0; i < cells.length; i++) out[i] = { x: cells[i].x, y: cells[i].y };
    return out;
  }

  // ---------------------------------------------------------------- api
  /**
   * Create a new game in status 'ready'. Nothing moves until start().
   * options: { mode: 'classic'|'wrap'|'daily', seed?: uint32, date?: 'YYYY-MM-DD', cols?, rows? }
   * Daily: pass date (the seed is derived from it). Others: pass seed (randomSeed()).
   */
  function createGame(options) {
    options = options || {};
    var mode = options.mode || 'classic';
    if (!MODES[mode]) throw new Error('Unknown mode: ' + mode);
    var cols = options.cols || CONFIG.cols;
    var rows = options.rows || CONFIG.rows;
    var date = options.date || null;
    var seed;
    if (options.seed !== undefined) seed = options.seed >>> 0;
    else if (mode === 'daily' && date) seed = dailySeed(date);
    else seed = 1;

    var headX = Math.min(cols - 1, Math.max(CONFIG.startLength - 1, Math.floor(cols / 5)));
    var headY = Math.floor(rows / 2);
    var snake = [];
    for (var i = 0; i < CONFIG.startLength; i++) snake.push({ x: headX - i, y: headY });

    var state = {
      mode: mode,
      cols: cols,
      rows: rows,
      seed: seed,
      date: date,
      rng: seed,
      tick: 0,
      timeMs: 0,
      status: 'ready',
      dir: 'right',
      queue: [],
      snake: snake,
      prevSnake: copyCells(snake),
      food: null,
      bonus: null,
      score: 0,
      apples: 0,
      level: 1,
      combo: 1,
      comboTicksLeft: 0,
      maxCombo: 1,
      bonusEaten: 0,
      closeCalls: 0,
      deathCause: null,
      inputs: []
    };
    state.food = randomFreeCell(state);
    return state;
  }

  /** Begin moving (call after the UI countdown). 'ready' → 'playing'. */
  function start(state) {
    if (state.status === 'ready') state.status = 'playing';
    return state.status === 'playing';
  }

  /**
   * Buffer a turn. Returns true if accepted. Rejects reversals and repeats,
   * checked against the last *queued* direction (fixes the 180° self-kill).
   */
  function queueTurn(state, dir) {
    if (!DIRS[dir]) return false;
    if (state.status !== 'ready' && state.status !== 'playing') return false;
    if (state.queue.length >= CONFIG.maxQueuedTurns) return false;
    var last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
    if (dir === last || dir === OPPOSITE[last]) return false;
    state.queue.push(dir);
    state.inputs.push([state.tick, dir]);
    return true;
  }

  /** Points an apple is worth right now (before the combo update for this bite). */
  function applePoints(state) {
    return CONFIG.applePoints * state.level * state.combo;
  }

  /** Advance exactly one tick. Returns an array of events. */
  function step(state) {
    if (state.status !== 'playing') return [];
    var events = [];
    state.prevSnake = copyCells(state.snake);

    if (state.queue.length) state.dir = state.queue.shift();
    var d = DIRS[state.dir];
    var head = state.snake[0];
    var nx = head.x + d.x;
    var ny = head.y + d.y;

    if (nx < 0 || nx >= state.cols || ny < 0 || ny >= state.rows) {
      return die(state, events, 'wall');
    }

    var eating = !!state.food && nx === state.food.x && ny === state.food.y;
    // The tail moves away this tick unless we are growing, so its cell is safe.
    var checkLen = eating ? state.snake.length : state.snake.length - 1;
    for (var i = 0; i < checkLen; i++) {
      if (state.snake[i].x === nx && state.snake[i].y === ny) return die(state, events, 'self');
    }

    state.timeMs += tickMs(state);
    state.snake.unshift({ x: nx, y: ny });
    if (!eating) state.snake.pop();
    state.tick++;

    if (eating) {
      var points = applePoints(state);
      state.score += points;
      state.apples++;
      events.push({ type: 'ate', x: nx, y: ny, points: points, combo: state.combo });
      state.food = randomFreeCell(state);
      if (!state.food) {
        state.status = 'won';
        state.score += CONFIG.winBonus;
        events.push({ type: 'won', bonus: CONFIG.winBonus });
      }
    }
    return events;
  }

  function die(state, events, cause) {
    state.status = 'dead';
    state.deathCause = cause;
    state.prevSnake = copyCells(state.snake);
    state.tick++;
    events.push({ type: 'died', cause: cause });
    return events;
  }

  /** Milliseconds per tick at the current level. */
  function tickMs(state) {
    var level = state ? state.level : 1;
    return 1000 / (CONFIG.baseTickRate + (level - 1) * CONFIG.tickRatePerLevel);
  }

  /** Serializable record of a run: enough to replay it exactly. */
  function exportRun(state) {
    return {
      version: CONFIG.runVersion,
      mode: state.mode,
      cols: state.cols,
      rows: state.rows,
      seed: state.seed,
      date: state.date,
      inputs: state.inputs.map(function (inp) { return [inp[0], inp[1]]; })
    };
  }

  /**
   * Step through a recorded run tick by tick (for replays and ghosts).
   * const r = createReplayer(run); while (!r.done) { const events = r.step(); draw(r.state); }
   */
  function createReplayer(run) {
    var state = createGame({ mode: run.mode, cols: run.cols, rows: run.rows, seed: run.seed, date: run.date || null });
    var inputs = run.inputs || [];
    var next = 0;
    start(state);
    var replayer = {
      state: state,
      done: false,
      step: function () {
        if (replayer.done) return [];
        while (next < inputs.length && inputs[next][0] <= state.tick) {
          queueTurn(state, inputs[next][1]);
          next++;
        }
        var events = step(state);
        if (state.status !== 'playing') replayer.done = true;
        return events;
      }
    };
    return replayer;
  }

  /** Replay a whole run instantly and return its final state. maxTicks guards against endless runs. */
  function replay(run, maxTicks) {
    var limit = maxTicks || 1000000;
    var r = createReplayer(run);
    while (!r.done && r.state.tick < limit) r.step();
    return r.state;
  }

  /** End-of-run summary to pass to SnakeStorage.recordRun / addTop10. */
  function summarize(state) {
    return {
      mode: state.mode,
      score: state.score,
      apples: state.apples,
      length: state.snake.length,
      ticks: state.tick,
      timeMs: Math.round(state.timeMs),
      level: state.level,
      maxCombo: state.maxCombo,
      bonusEaten: state.bonusEaten,
      closeCalls: state.closeCalls,
      won: state.status === 'won',
      run: exportRun(state),
      date: state.date || today()
    };
  }

  var SnakeEngine = {
    CONFIG: CONFIG,
    DIRS: DIRS,
    OPPOSITE: OPPOSITE,
    createGame: createGame,
    start: start,
    queueTurn: queueTurn,
    step: step,
    tickMs: tickMs,
    exportRun: exportRun,
    createReplayer: createReplayer,
    replay: replay,
    summarize: summarize,
    dailySeed: dailySeed,
    randomSeed: randomSeed,
    today: today
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SnakeEngine;
  else root.SnakeEngine = SnakeEngine;
})(this);
