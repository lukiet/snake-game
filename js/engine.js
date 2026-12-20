/*
 * Python Rush engine: pure, deterministic game rules.
 * No DOM, no canvas, no Math.random, no Date inside the simulation.
 * Loads as a classic <script> (defines window.SnakeEngine) and with require() in Node.
 * Needs js/levels.js loaded first in the browser (for 'levels' mode).
 * Public API: docs/ENGINE-API.md.
 */
(function (root) {
  'use strict';

  var Levels = (typeof module !== 'undefined' && module.exports) ? require('./levels.js') : root.SnakeLevels;

  // ---------------------------------------------------------------- config
  var CONFIG = {
    cols: 30,
    rows: 20,
    cubeSize: 8,            // cells per cube face edge (cube mode)
    startLength: 3,
    // Chosen speeds: fixed ticks/second and score multiplier.
    speeds: {
      slow: { rate: 6, mult: 1 },
      normal: { rate: 9, mult: 2 },
      fast: { rate: 12, mult: 3 },
      turbo: { rate: 15, mult: 4 },
      // Rush: starts slow and speeds up with every apple (the Daily Challenge uses this).
      rush: { rate: 6, mult: 3, perApple: 0.3, maxRate: 18 }
    },
    defaultSpeed: 'normal',
    maxLevel: 10,
    applesPerLevel: 5,
    applePoints: 10,        // × level × combo × speed multiplier
    comboWindow: 30,        // ticks to eat again to keep the combo
    maxCombo: 5,
    bonusEvery: 7,          // a bonus food appears after every Nth apple
    bonusLifetime: 50,      // ticks
    bonusMaxPoints: 200,    // × level × speed multiplier, decays linearly...
    bonusMinPoints: 20,     // ...down to this
    winBonus: 10000,        // filling the whole board
    stageBonus: 500,        // × stage × speed multiplier for finishing a level
    maxQueuedTurns: 2,
    runVersion: 2
  };

  var DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };
  var OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
  var MODES = { classic: true, wrap: true, daily: true, levels: true, cube: true };
  var LEVEL_START = { x: 6, y: 10 };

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

  // ---------------------------------------------------------------- cells
  // Flat boards: cells are {x, y}. Cube: cells are {x, y, z, nx, ny, nz}: a lattice
  // position in [0, N-1]^3 plus the outward normal of the face the cell lies on.
  function isCube(state) { return state.mode === 'cube'; }

  function key(c) {
    return c.nx === undefined ? c.x + ',' + c.y : c.x + ',' + c.y + ',' + c.z + ',' + c.nx + ',' + c.ny + ',' + c.nz;
  }

  function same(a, b) {
    return a.x === b.x && a.y === b.y && (a.nx === undefined ||
      (a.z === b.z && a.nx === b.nx && a.ny === b.ny && a.nz === b.nz));
  }

  function copyCell(c) {
    return c.nx === undefined ? { x: c.x, y: c.y } : { x: c.x, y: c.y, z: c.z, nx: c.nx, ny: c.ny, nz: c.nz };
  }

  function copyCells(cells) {
    var out = new Array(cells.length);
    for (var i = 0; i < cells.length; i++) out[i] = copyCell(cells[i]);
    return out;
  }

  var CUBE_NORMALS = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]
  ];

  function allCells(state) {
    var cells = [];
    var x, y;
    if (isCube(state)) {
      var N = state.size;
      for (var f = 0; f < 6; f++) {
        var n = CUBE_NORMALS[f];
        var axis = n[0] ? 0 : (n[1] ? 1 : 2);
        var fixed = (n[axis] > 0) ? N - 1 : 0;
        for (var a = 0; a < N; a++) {
          for (var b = 0; b < N; b++) {
            var p = [0, 0, 0];
            p[axis] = fixed;
            p[(axis + 1) % 3] = a;
            p[(axis + 2) % 3] = b;
            cells.push({ x: p[0], y: p[1], z: p[2], nx: n[0], ny: n[1], nz: n[2] });
          }
        }
      }
      return cells;
    }
    for (y = 0; y < state.rows; y++) {
      for (x = 0; x < state.cols; x++) {
        if (!state.obstacleSet[x + ',' + y]) cells.push({ x: x, y: y });
      }
    }
    return cells;
  }

  function freeCells(state) {
    var occupied = {};
    for (var i = 0; i < state.snake.length; i++) occupied[key(state.snake[i])] = true;
    if (state.food) occupied[key(state.food)] = true;
    if (state.bonus) occupied[key(state.bonus)] = true;
    var all = allCells(state);
    var out = [];
    for (var j = 0; j < all.length; j++) if (!occupied[key(all[j])]) out.push(all[j]);
    return out;
  }

  function randomFreeCell(state) {
    var cells = freeCells(state);
    if (cells.length === 0) return null;
    return cells[Math.floor(nextRandom(state) * cells.length)];
  }

  // ---------------------------------------------------------------- cube math
  function cross(a, b) {
    // `|| 0` turns -0 into 0 so headings compare cleanly
    return { x: (a.y * b.z - a.z * b.y) || 0, y: (a.z * b.x - a.x * b.z) || 0, z: (a.x * b.y - a.y * b.x) || 0 };
  }

  function normalOf(c) { return { x: c.nx, y: c.ny, z: c.nz }; }

  // Relative turn on the cube, seen from outside the face: left = n × d, right = d × n.
  function turnCube(d, n, side) {
    return side === 'left' ? cross(n, d) : cross(d, n);
  }

  // ---------------------------------------------------------------- api
  /**
   * Create a new game in status 'ready'. Nothing moves until start().
   * options: {
   *   mode: 'classic'|'wrap'|'daily'|'levels'|'cube',
   *   seed?: uint32, date?: 'YYYY-MM-DD' (daily), stage?: 1..10 (levels),
   *   speed?: 'slow'|'normal'|'fast'|'turbo'|'rush' (daily always uses 'rush'),
   *   cols?, rows? (classic/wrap only)
   * }
   */
  function createGame(options) {
    options = options || {};
    var mode = options.mode || 'classic';
    if (!MODES[mode]) throw new Error('Unknown mode: ' + mode);
    var date = options.date || null;
    var seed;
    if (options.seed !== undefined) seed = options.seed >>> 0;
    else if (mode === 'daily' && date) seed = dailySeed(date);
    else seed = 1;

    var speed = mode === 'daily' ? 'rush' : (options.speed || CONFIG.defaultSpeed);
    if (!CONFIG.speeds[speed]) throw new Error('Unknown speed: ' + speed);

    var cols = options.cols || CONFIG.cols;
    var rows = options.rows || CONFIG.rows;
    var stage = null;
    var goal = null;
    var obstacles = [];
    var size = null;
    var snake = [];
    var dirVec = null;
    var i;

    if (mode === 'levels') {
      stage = options.stage || 1;
      if (!Levels || stage < 1 || stage > Levels.count) throw new Error('Unknown stage: ' + stage);
      cols = CONFIG.cols;
      rows = CONFIG.rows;
      goal = Levels.LEVELS[stage - 1].goal;
      obstacles = Levels.obstacles(stage);
      for (i = 0; i < CONFIG.startLength; i++) snake.push({ x: LEVEL_START.x - i, y: LEVEL_START.y });
    } else if (mode === 'cube') {
      size = CONFIG.cubeSize;
      cols = rows = size;
      var c = Math.floor(size / 2);
      // start on the top face (+y), moving towards -z
      for (i = 0; i < CONFIG.startLength; i++) snake.push({ x: c, y: size - 1, z: c + i, nx: 0, ny: 1, nz: 0 });
      dirVec = { x: 0, y: 0, z: -1 };
    } else {
      var headX = Math.min(cols - 1, Math.max(CONFIG.startLength - 1, Math.floor(cols / 5)));
      var headY = Math.floor(rows / 2);
      for (i = 0; i < CONFIG.startLength; i++) snake.push({ x: headX - i, y: headY });
    }

    var obstacleSet = {};
    for (i = 0; i < obstacles.length; i++) obstacleSet[obstacles[i].x + ',' + obstacles[i].y] = true;

    var state = {
      mode: mode,
      speed: speed,
      cols: cols,
      rows: rows,
      size: size,
      stage: stage,
      goal: goal,
      obstacles: obstacles,
      obstacleSet: obstacleSet,
      seed: seed,
      date: date,
      rng: seed,
      tick: 0,
      timeMs: 0,
      status: 'ready',
      dir: mode === 'cube' ? 'up' : 'right',
      dirVec: dirVec,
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
   * Buffer a turn. Returns true if accepted.
   * Flat boards: 'up'|'down'|'left'|'right'; reversals and repeats are rejected, checked
   * against the last *queued* direction (fixes the 180° self-kill).
   * Cube: 'left'|'right' are turns relative to the snake's heading; 'up'/'down' are ignored.
   */
  function queueTurn(state, dir) {
    if (!DIRS[dir]) return false;
    if (state.status !== 'ready' && state.status !== 'playing') return false;
    if (state.queue.length >= CONFIG.maxQueuedTurns) return false;
    if (isCube(state)) {
      if (dir !== 'left' && dir !== 'right') return false;
    } else {
      var last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
      if (dir === last || dir === OPPOSITE[last]) return false;
    }
    state.queue.push(dir);
    state.inputs.push([state.tick, dir]);
    return true;
  }

  function speedMult(state) {
    return CONFIG.speeds[state.speed].mult;
  }

  /** Points an apple is worth right now (after the combo update for this bite). */
  function applePoints(state) {
    return CONFIG.applePoints * state.level * state.combo * speedMult(state);
  }

  // Next head cell, or null when it hits the edge of a walled board.
  function nextHead(state) {
    var head = state.snake[0];
    if (isCube(state)) {
      var N = state.size;
      if (state.queue.length) state.dirVec = turnCube(state.dirVec, normalOf(head), state.queue.shift());
      var d = state.dirVec;
      var nx = head.x + d.x;
      var ny = head.y + d.y;
      var nz = head.z + d.z;
      if (nx < 0 || ny < 0 || nz < 0 || nx >= N || ny >= N || nz >= N) {
        // Over the edge: same lattice position, new face normal = old heading,
        // new heading = old inward direction.
        state.dirVec = { x: -head.nx || 0, y: -head.ny || 0, z: -head.nz || 0 };
        return { x: head.x, y: head.y, z: head.z, nx: d.x, ny: d.y, nz: d.z };
      }
      return { x: nx, y: ny, z: nz, nx: head.nx, ny: head.ny, nz: head.nz };
    }
    if (state.queue.length) state.dir = state.queue.shift();
    var v = DIRS[state.dir];
    var x = head.x + v.x;
    var y = head.y + v.y;
    if (state.mode === 'wrap') {
      return { x: (x + state.cols) % state.cols, y: (y + state.rows) % state.rows };
    }
    if (x < 0 || x >= state.cols || y < 0 || y >= state.rows) return null;
    return { x: x, y: y };
  }

  /** Advance exactly one tick. Returns an array of events. */
  function step(state) {
    if (state.status !== 'playing') return [];
    var events = [];
    state.prevSnake = copyCells(state.snake);

    var next = nextHead(state);
    if (!next) return die(state, events, 'wall');
    if (state.obstacleSet[next.x + ',' + next.y] && !isCube(state)) return die(state, events, 'obstacle');

    var eating = !!state.food && same(next, state.food);
    // The tail moves away this tick unless we are growing, so its cell is safe.
    var checkLen = eating ? state.snake.length : state.snake.length - 1;
    for (var i = 0; i < checkLen; i++) {
      if (same(state.snake[i], next)) return die(state, events, 'self');
    }

    state.timeMs += tickMs(state);
    state.snake.unshift(next);
    if (!eating) state.snake.pop();
    state.tick++;

    var bonusBefore = state.bonus;
    if (state.bonus && same(next, state.bonus)) {
      var bp = state.bonus.value;
      state.score += bp;
      state.bonusEaten++;
      events.push({ type: 'bonusEaten', x: next.x, y: next.y, cell: copyCell(next), points: bp });
      state.bonus = null;
    }

    if (eating) {
      if (state.comboTicksLeft > 0 && state.combo < CONFIG.maxCombo) {
        state.combo++;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        events.push({ type: 'comboUp', combo: state.combo });
      }
      state.comboTicksLeft = CONFIG.comboWindow;
      var points = applePoints(state);
      state.score += points;
      state.apples++;
      if (!isCube(state) && state.mode !== 'wrap' && state.level >= 6 &&
          (next.x === 0 || next.y === 0 || next.x === state.cols - 1 || next.y === state.rows - 1)) {
        state.closeCalls++;
      }
      events.push({ type: 'ate', x: next.x, y: next.y, cell: copyCell(next), points: points, combo: state.combo });

      var level = Math.min(CONFIG.maxLevel, 1 + Math.floor(state.apples / CONFIG.applesPerLevel));
      if (level > state.level) {
        state.level = level;
        events.push({ type: 'levelUp', level: level });
      }

      if (state.goal && state.apples >= state.goal) {
        var stageBonus = CONFIG.stageBonus * state.stage * speedMult(state);
        state.status = 'won';
        state.score += stageBonus;
        state.food = null;
        state.bonus = null;
        events.push({ type: 'won', bonus: stageBonus, reason: 'goal' });
        return events;
      }

      state.food = randomFreeCell(state);
      if (!state.food && state.bonus) {
        // Last free cell is under the bonus: turn it into the final apple.
        events.push({ type: 'bonusExpired', x: state.bonus.x, y: state.bonus.y, cell: copyCell(state.bonus) });
        state.food = copyCell(state.bonus);
        state.bonus = null;
      }
      if (!state.food) {
        state.status = 'won';
        state.score += CONFIG.winBonus;
        events.push({ type: 'won', bonus: CONFIG.winBonus, reason: 'board' });
        return events;
      }

      if (state.apples % CONFIG.bonusEvery === 0 && !state.bonus) {
        var cell = randomFreeCell(state);
        if (cell) {
          state.bonus = copyCell(cell);
          state.bonus.ticksLeft = CONFIG.bonusLifetime;
          state.bonus.lifetime = CONFIG.bonusLifetime;
          state.bonus.value = bonusValue(state);
          events.push({ type: 'bonusSpawned', x: cell.x, y: cell.y, cell: copyCell(cell), lifetime: CONFIG.bonusLifetime });
        }
      }
    } else if (state.comboTicksLeft > 0) {
      state.comboTicksLeft--;
      if (state.comboTicksLeft === 0 && state.combo > 1) {
        state.combo = 1;
        events.push({ type: 'comboLost' });
      }
    }

    if (state.bonus && state.bonus === bonusBefore) {
      state.bonus.ticksLeft--;
      if (state.bonus.ticksLeft <= 0) {
        events.push({ type: 'bonusExpired', x: state.bonus.x, y: state.bonus.y, cell: copyCell(state.bonus) });
        state.bonus = null;
      } else {
        state.bonus.value = bonusValue(state);
      }
    }
    return events;
  }

  function bonusValue(state) {
    var b = state.bonus;
    var p = CONFIG.bonusMinPoints + (CONFIG.bonusMaxPoints - CONFIG.bonusMinPoints) * (b.ticksLeft / b.lifetime);
    return state.level * Math.round(p) * speedMult(state);
  }

  function die(state, events, cause) {
    state.status = 'dead';
    state.deathCause = cause;
    state.prevSnake = copyCells(state.snake);
    state.tick++;
    events.push({ type: 'died', cause: cause });
    return events;
  }

  /** Ticks per second right now. */
  function tickRate(state) {
    var sp = CONFIG.speeds[(state && state.speed) || CONFIG.defaultSpeed];
    if (sp.perApple) return Math.min(sp.maxRate, sp.rate + ((state && state.apples) || 0) * sp.perApple);
    return sp.rate;
  }

  /** Milliseconds per tick right now. */
  function tickMs(state) {
    return 1000 / tickRate(state);
  }

  /** Serializable record of a run: enough to replay it exactly. */
  function exportRun(state) {
    return {
      version: CONFIG.runVersion,
      mode: state.mode,
      speed: state.speed,
      stage: state.stage,
      cols: state.cols,
      rows: state.rows,
      seed: state.seed,
      date: state.date,
      inputs: state.inputs.map(function (inp) { return [inp[0], inp[1]]; })
    };
  }

  function gameFromRun(run) {
    var opts = { mode: run.mode, seed: run.seed, date: run.date || null, speed: run.speed || undefined };
    if (run.mode === 'levels') opts.stage = run.stage || 1;
    else if (run.mode !== 'cube') { opts.cols = run.cols; opts.rows = run.rows; }
    return createGame(opts);
  }

  /**
   * Step through a recorded run tick by tick (for replays and ghosts).
   * const r = createReplayer(run); while (!r.done) { const events = r.step(); draw(r.state); }
   */
  function createReplayer(run) {
    var state = gameFromRun(run);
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

  /**
   * Re-simulate a submitted run and check its score (for the online leaderboard).
   * Returns { valid, score, status, reason, state }.
   */
  function verifyRun(run, claimedScore, maxTicks) {
    var fail = function (reason) { return { valid: false, score: null, status: null, reason: reason, state: null }; };
    if (!run || run.version !== CONFIG.runVersion) return fail('bad version');
    if (!MODES[run.mode]) return fail('bad mode');
    if (run.speed !== undefined && !CONFIG.speeds[run.speed]) return fail('bad speed');
    if (run.mode === 'levels' && !(run.stage >= 1 && run.stage <= Levels.count)) return fail('bad stage');
    if (run.mode !== 'cube' && run.mode !== 'levels' &&
        !(run.cols >= 5 && run.cols <= 100 && run.rows >= 5 && run.rows <= 100)) return fail('bad board');
    if (!Array.isArray(run.inputs) || run.inputs.length > 50000) return fail('bad inputs');
    var lastTick = 0;
    for (var i = 0; i < run.inputs.length; i++) {
      var inp = run.inputs[i];
      if (!Array.isArray(inp) || !(inp[0] >= lastTick) || inp[0] % 1 !== 0 || !DIRS[inp[1]]) return fail('bad input ' + i);
      lastTick = inp[0];
    }
    if (run.mode === 'daily' && run.date && run.seed !== dailySeed(run.date)) return fail('seed does not match date');
    var end;
    try {
      end = replay(run, maxTicks || 200000);
    } catch (e) {
      return fail('replay failed');
    }
    if (end.status !== 'dead' && end.status !== 'won') return fail('run did not finish');
    if (end.score !== claimedScore) {
      return { valid: false, score: end.score, status: end.status, reason: 'score mismatch', state: end };
    }
    return { valid: true, score: end.score, status: end.status, reason: null, state: end };
  }

  /** End-of-run summary to pass to SnakeStorage.recordRun / addTop10. */
  function summarize(state) {
    return {
      mode: state.mode,
      speed: state.speed,
      stage: state.stage,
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
    MODES: Object.keys(MODES),
    SPEEDS: Object.keys(CONFIG.speeds),
    createGame: createGame,
    start: start,
    queueTurn: queueTurn,
    step: step,
    tickMs: tickMs,
    tickRate: tickRate,
    exportRun: exportRun,
    createReplayer: createReplayer,
    replay: replay,
    verifyRun: verifyRun,
    summarize: summarize,
    dailySeed: dailySeed,
    randomSeed: randomSeed,
    today: today,
    cellKey: key,
    sameCell: same
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SnakeEngine;
  else root.SnakeEngine = SnakeEngine;
})(this);
