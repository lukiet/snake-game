'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const Bot = require('../js/bot.js');

function run(opts, maxTicks) {
  const s = E.createGame(Object.assign({ seed: 11 }, opts));
  E.start(s);
  while (s.status === 'playing' && s.tick < maxTicks) {
    const d = Bot.choose(s);
    if (d) E.queueTurn(s, d);
    E.step(s);
  }
  return s;
}

for (const opts of [{ mode: 'classic' }, { mode: 'wrap' }, { mode: 'levels', stage: 10 }, { mode: 'cube' }]) {
  test(`demo bot eats apples in ${opts.mode}${opts.stage ? ' ' + opts.stage : ''}`, () => {
    const s = run(opts, 3000);
    assert.ok(s.apples >= 10, `only ${s.apples} apples (status ${s.status}, cause ${s.deathCause})`);
  });
}
