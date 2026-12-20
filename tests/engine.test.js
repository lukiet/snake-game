'use strict';
// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');

function playing(opts) {
  const s = E.createGame(Object.assign({ seed: 42 }, opts));
  E.start(s);
  return s;
}

function onSnake(s, cell) {
  return s.snake.some((c) => c.x === cell.x && c.y === cell.y);
}

test('nothing moves before start()', () => {
  const s = E.createGame({ seed: 1 });
  const before = JSON.stringify(s.snake);
  assert.deepEqual(E.step(s), []);
  assert.equal(JSON.stringify(s.snake), before);
  assert.equal(s.status, 'ready');
});

test('food never spawns on the snake (1000 seeds), so no instant death (bug 3.4)', () => {
  for (let seed = 0; seed < 1000; seed++) {
    const s = E.createGame({ seed });
    assert.ok(s.food, 'food exists');
    assert.ok(!onSnake(s, s.food), 'food not on snake for seed ' + seed);
  }
});

test('wall: leaving the last column ends the game immediately (bug 3.1)', () => {
  const s = playing({ cols: 10, rows: 5 });
  s.food = null; // keep the path clear
  let events = [];
  while (s.status === 'playing') events = E.step(s);
  assert.equal(s.status, 'dead');
  assert.equal(s.deathCause, 'wall');
  assert.equal(s.snake[0].x, 9, 'head stays on the last valid column');
  assert.equal(events[0].type, 'died');
});

test('fast Up then Left while moving right does not reverse into the body (bug 3.2)', () => {
  const s = playing();
  s.food = null;
  assert.equal(E.queueTurn(s, 'up'), true);
  assert.equal(E.queueTurn(s, 'left'), true);
  E.step(s);
  assert.equal(s.dir, 'up');
  E.step(s);
  assert.equal(s.dir, 'left');
  assert.equal(s.status, 'playing');
});

test('reversal and repeat turns are rejected; queue holds at most 2', () => {
  const s = playing();
  assert.equal(E.queueTurn(s, 'left'), false);
  assert.equal(E.queueTurn(s, 'right'), false);
  assert.equal(E.queueTurn(s, 'up'), true);
  assert.equal(E.queueTurn(s, 'right'), true);
  assert.equal(E.queueTurn(s, 'down'), false);
  assert.equal(s.inputs.length, 2, 'only accepted turns are recorded');
});

test('eating grows the snake by one and scores', () => {
  const s = playing();
  const head = s.snake[0];
  s.food = { x: head.x + 1, y: head.y };
  const len = s.snake.length;
  const events = E.step(s);
  assert.equal(events[0].type, 'ate');
  assert.equal(s.snake.length, len + 1);
  assert.equal(s.apples, 1);
  assert.ok(s.score > 0);
  assert.ok(!onSnake(s, s.food));
});

test('moving into the cell the tail is leaving is allowed', () => {
  // 2x2 loop: snake of length 4 filling a 2x2 square chases its own tail.
  const s = playing({ cols: 4, rows: 4 });
  s.snake = [{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
  s.dir = 'right';
  s.food = { x: 3, y: 3 };
  E.queueTurn(s, 'down');
  E.step(s); // head → (1,1), where the tail was
  assert.equal(s.status, 'playing');
});

test('filling the board wins without an infinite loop', () => {
  const s = playing({ cols: 4, rows: 1 });
  // snake occupies x=2,1,0; food must be at x=3
  assert.deepEqual(s.food, { x: 3, y: 0 });
  const events = E.step(s);
  assert.equal(s.status, 'won');
  assert.ok(events.some((e) => e.type === 'won'));
  assert.equal(s.food, null);
});

test('determinism: replaying a run reproduces the exact final state', () => {
  const s = playing({ seed: 777 });
  const turns = ['up', 'right', 'down', 'right', 'up', 'left', 'up', 'right'];
  let t = 0;
  while (s.status === 'playing' && s.tick < 500) {
    if (s.tick % 4 === 0) E.queueTurn(s, turns[t++ % turns.length]);
    E.step(s);
  }
  const replayed = E.replay(E.exportRun(s));
  assert.equal(replayed.score, s.score);
  assert.equal(replayed.tick, s.tick);
  assert.equal(replayed.status, s.status);
  assert.deepEqual(replayed.snake, s.snake);
});

test('dailySeed is stable and differs between days', () => {
  assert.equal(E.dailySeed('2026-12-21'), E.dailySeed('2026-12-21'));
  assert.notEqual(E.dailySeed('2026-12-21'), E.dailySeed('2026-12-22'));
});

test('tickMs follows the chosen speed', () => {
  assert.ok(Math.abs(E.tickMs(E.createGame({ speed: 'slow' })) - 1000 / 6) < 1e-9);
  assert.ok(Math.abs(E.tickMs(E.createGame({})) - 1000 / 9) < 1e-9);
  assert.ok(Math.abs(E.tickMs(E.createGame({ speed: 'turbo' })) - 1000 / 15) < 1e-9);
});
