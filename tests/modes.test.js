'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const L = require('../js/levels.js');

function play(opts) {
  const s = E.createGame(Object.assign({ seed: 5 }, opts));
  E.start(s);
  return s;
}

// ------------------------------------------------------------------ levels
test('every level map: connected, no dead ends, clear start, goal reachable in size', () => {
  assert.equal(L.count, 10);
  for (let stage = 1; stage <= L.count; stage++) {
    const lv = L.LEVELS[stage - 1];
    assert.equal(lv.map.length, 20);
    lv.map.forEach((row) => assert.equal(row.length, 30));
    const open = (x, y) => x >= 0 && y >= 0 && x < 30 && y < 20 && lv.map[y][x] === '.';
    for (const [x, y] of [[4, 10], [5, 10], [6, 10], [7, 10], [8, 10], [9, 10], [10, 10]]) {
      assert.ok(open(x, y), `stage ${stage}: start cell ${x},${y} blocked`);
    }
    const cells = [];
    for (let y = 0; y < 20; y++) for (let x = 0; x < 30; x++) if (open(x, y)) cells.push([x, y]);
    const seen = new Set([cells[0].join()]);
    const stack = [cells[0]];
    while (stack.length) {
      const [x, y] = stack.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${y + dy}`;
        if (open(x + dx, y + dy) && !seen.has(k)) { seen.add(k); stack.push([x + dx, y + dy]); }
      }
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(x + dx, y + dy)).length;
      assert.ok(nb >= 2, `stage ${stage}: dead end at ${x},${y}`);
    }
    assert.equal(seen.size, cells.length, `stage ${stage}: disconnected`);
    assert.ok(lv.goal > 0 && lv.goal < cells.length / 10);
  }
});

test('levels: food never spawns on an obstacle', () => {
  for (let stage = 1; stage <= L.count; stage++) {
    for (let seed = 0; seed < 50; seed++) {
      const s = E.createGame({ mode: 'levels', stage, seed });
      assert.ok(!s.obstacleSet[`${s.food.x},${s.food.y}`]);
    }
  }
});

test('levels: hitting an obstacle ends the game with cause obstacle', () => {
  const s = play({ mode: 'levels', stage: 3 }); // Divider: wall at x=15
  s.food = null;
  while (s.status === 'playing') E.step(s);
  assert.equal(s.deathCause, 'obstacle');
  assert.equal(s.snake[0].x, 14);
});

test('levels: reaching the goal wins with a stage bonus', () => {
  const s = play({ mode: 'levels', stage: 1, speed: 'slow' });
  let events = [];
  for (let i = 0; i < s.goal; i++) {
    const h = s.snake[0];
    s.food = { x: h.x + 1, y: h.y };
    if (h.x + 1 >= 29) { s.snake = [{ x: 6, y: 10 }, { x: 5, y: 10 }, { x: 4, y: 10 }]; s.food = { x: 7, y: 10 }; }
    events = E.step(s);
  }
  assert.equal(s.status, 'won');
  const won = events.find((e) => e.type === 'won');
  assert.equal(won.reason, 'goal');
  assert.equal(won.bonus, C().stageBonus * 1 * 1);
});
function C() { return E.CONFIG; }

// ------------------------------------------------------------------ cube
function onSurface(c, N) {
  const axis = c.nx ? 'x' : c.ny ? 'y' : 'z';
  const n = c.nx || c.ny || c.nz;
  return c[axis] === (n > 0 ? N - 1 : 0) && ['x', 'y', 'z'].every((a) => c[a] >= 0 && c[a] < N);
}

test('cube: going straight crosses 4 faces and returns to the start cell and heading', () => {
  const s = play({ mode: 'cube' });
  s.food = null;
  const N = s.size;
  const start = Object.assign({}, s.snake[0]);
  const d0 = Object.assign({}, s.dirVec);
  const faces = new Set();
  for (let i = 0; i < 4 * N; i++) {
    E.step(s);
    assert.equal(s.status, 'playing');
    assert.ok(onSurface(s.snake[0], N), 'head stays on the surface');
    faces.add(`${s.snake[0].nx},${s.snake[0].ny},${s.snake[0].nz}`);
  }
  assert.equal(faces.size, 4);
  assert.ok(E.sameCell(s.snake[0], start));
  assert.deepEqual(s.dirVec, d0);
});

test('cube: consecutive cells are always neighbours (body stays connected across edges)', () => {
  const s = play({ mode: 'cube', seed: 3 });
  const turns = ['left', 'right'];
  for (let t = 0; t < 400 && s.status === 'playing'; t++) {
    if (t % 5 === 0) E.queueTurn(s, turns[(t / 5) % 2]);
    E.step(s);
    for (let i = 1; i < s.snake.length; i++) {
      const a = s.snake[i - 1], b = s.snake[i];
      const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z);
      const sameFace = a.nx === b.nx && a.ny === b.ny && a.nz === b.nz;
      assert.ok((sameFace && dist === 1) || (!sameFace && dist === 0), 'segments adjacent');
    }
  }
});

test('cube: four left turns bring the heading back; up/down are ignored', () => {
  const s = play({ mode: 'cube' });
  s.food = null;
  assert.equal(E.queueTurn(s, 'up'), false);
  const d0 = Object.assign({}, s.dirVec);
  for (let i = 0; i < 4; i++) { E.queueTurn(s, 'left'); E.step(s); }
  assert.deepEqual(s.dirVec, d0);
  assert.equal(s.status, 'playing');
});

test('cube: food and spawns are valid surface cells, never on the snake', () => {
  for (let seed = 0; seed < 200; seed++) {
    const s = E.createGame({ mode: 'cube', seed });
    assert.ok(onSurface(s.food, s.size));
    assert.ok(!s.snake.some((c) => E.sameCell(c, s.food)));
  }
});

// ------------------------------------------------------------------ replays
test('replays and verifyRun work for levels, cube and rush runs', () => {
  for (const opts of [{ mode: 'levels', stage: 4, speed: 'fast' }, { mode: 'cube', speed: 'normal' }, { mode: 'classic', speed: 'rush' }]) {
    const s = play(Object.assign({ seed: 17 }, opts));
    const turns = ['down', 'right', 'up', 'right'];
    let t = 0;
    while (s.status === 'playing' && s.tick < 50000) {
      if (opts.mode === 'cube') {
        // fixed pseudo-random turns: the snake roams, grows, and eventually hits itself
        const r = (s.tick * 2654435761) >>> 0;
        if (r % 5 === 0) E.queueTurn(s, r % 2 ? 'left' : 'right');
      } else if (s.tick % 4 === 0) {
        E.queueTurn(s, turns[t++ % turns.length]);
      }
      E.step(s);
    }
    const run = E.exportRun(s);
    const v = E.verifyRun(JSON.parse(JSON.stringify(run)), s.score);
    assert.equal(v.valid, true, `${opts.mode}: ${v.reason}`);
    assert.equal(E.verifyRun(run, s.score + 1).valid, false);
  }
});
