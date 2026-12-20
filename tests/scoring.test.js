'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const C = E.CONFIG;

function game(opts) {
  const s = E.createGame(Object.assign({ seed: 9 }, opts));
  E.start(s);
  return s;
}
// Put the apple right in front of the head and step.
function eatNext(s) {
  const h = s.snake[0], d = E.DIRS[s.dir];
  s.food = { x: h.x + d.x, y: h.y + d.y };
  return E.step(s);
}
// Long snake-free board so we can move without dying.
function big() { return game({ cols: 100, rows: 5 }); }

test('wrap: leaving an edge enters the opposite edge', () => {
  const s = game({ mode: 'wrap', cols: 10, rows: 5 });
  s.food = null;
  for (let i = 0; i < 10; i++) E.step(s);
  assert.equal(s.status, 'playing');
  assert.equal(s.snake[0].x, (2 + 10) % 10);
});

test('combo rises when eating within the window and caps at max', () => {
  const s = big();
  const combos = [];
  for (let i = 0; i < 7; i++) { eatNext(s); combos.push(s.combo); }
  assert.deepEqual(combos, [1, 2, 3, 4, 5, 5, 5]);
  assert.equal(s.maxCombo, 5);
});

test('combo resets after the window expires', () => {
  const s = big();
  eatNext(s); eatNext(s);
  assert.equal(s.combo, 2);
  s.food = null;
  let lost = false;
  for (let i = 0; i < C.comboWindow; i++) lost = E.step(s).some((e) => e.type === 'comboLost') || lost;
  assert.ok(lost);
  assert.equal(s.combo, 1);
});

test('eating on the last tick of the window keeps the combo', () => {
  const s = big();
  eatNext(s);
  s.food = null;
  for (let i = 0; i < C.comboWindow - 1; i++) E.step(s);
  eatNext(s);
  assert.equal(s.combo, 2);
});

test('apple points = 10 × level × combo × speed multiplier', () => {
  const s = game({ cols: 100, rows: 5, speed: 'slow' });
  const e1 = eatNext(s).find((e) => e.type === 'ate');
  assert.equal(e1.points, 10);
  const e2 = eatNext(s).find((e) => e.type === 'ate');
  assert.equal(e2.points, 20);
  const t = game({ cols: 100, rows: 5, speed: 'turbo' });
  assert.equal(eatNext(t).find((e) => e.type === 'ate').points, 40);
});

test('level up every 5 apples, caps at max; fixed speeds stay fixed', () => {
  const s = big();
  const before = E.tickMs(s);
  let ups = 0;
  for (let i = 0; i < 60; i++) ups += eatNext(s).filter((e) => e.type === 'levelUp').length;
  assert.equal(s.level, C.maxLevel);
  assert.equal(ups, C.maxLevel - 1);
  assert.equal(E.tickMs(s), before);
});

test('rush speed rises with every apple and caps; daily always uses rush', () => {
  const s = game({ cols: 100, rows: 5, speed: 'rush' });
  const r0 = E.tickRate(s);
  eatNext(s);
  assert.ok(E.tickRate(s) > r0);
  for (let i = 0; i < 80; i++) eatNext(s);
  assert.equal(E.tickRate(s), C.speeds.rush.maxRate);
  assert.equal(E.createGame({ mode: 'daily', date: '2026-12-25', speed: 'slow' }).speed, 'rush');
});

test('bonus food spawns on the 7th apple, decays, expires', () => {
  const s = big();
  let spawned = false;
  for (let i = 0; i < C.bonusEvery; i++) spawned = eatNext(s).some((e) => e.type === 'bonusSpawned') || spawned;
  assert.ok(spawned && s.bonus);
  const v0 = s.bonus.value;
  s.food = null;
  // move along row away from the bonus is not guaranteed; just step and watch
  let expired = false;
  for (let i = 0; i < C.bonusLifetime && s.status === 'playing'; i++) {
    const ev = E.step(s);
    if (s.bonus) assert.ok(s.bonus.value <= v0);
    if (ev.some((e) => e.type === 'bonusExpired' || e.type === 'bonusEaten')) { expired = true; break; }
  }
  assert.ok(expired || s.status !== 'playing');
});

test('eating bonus scores its value and does not grow the snake', () => {
  const s = big();
  const h = s.snake[0];
  s.food = null;
  s.bonus = { x: h.x + 1, y: h.y, ticksLeft: 50, lifetime: 50, value: 200 };
  const len = s.snake.length;
  const ev = E.step(s);
  assert.ok(ev.some((e) => e.type === 'bonusEaten' && e.points === 200));
  assert.equal(s.score, 200);
  assert.equal(s.snake.length, len);
  assert.equal(s.bonus, null);
});

test('verifyRun accepts a real run and rejects a faked score', () => {
  const s = game({ seed: 31 });
  const turns = ['down', 'right', 'up', 'right'];
  let t = 0;
  while (s.status === 'playing' && s.tick < 2000) {
    if (s.tick % 3 === 0) E.queueTurn(s, turns[t++ % 4]);
    E.step(s);
  }
  const run = E.exportRun(s);
  assert.equal(E.verifyRun(run, s.score).valid, true);
  assert.equal(E.verifyRun(run, s.score + 10).valid, false);
  assert.equal(E.verifyRun(Object.assign({}, run, { version: 99 }), s.score).valid, false);
});

test('daily game seed comes from its date and summarize carries it', () => {
  const s = E.createGame({ mode: 'daily', date: '2026-12-25' });
  assert.equal(s.seed, E.dailySeed('2026-12-25'));
  assert.equal(E.summarize(s).date, '2026-12-25');
});
