'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStorage } = require('../js/storage.js');

function mem() {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m };
}
function sum(o) {
  return Object.assign({ mode: 'classic', score: 100, apples: 5, length: 8, ticks: 200, timeMs: 30000,
    level: 2, maxCombo: 2, bonusEaten: 0, closeCalls: 0, won: false, run: { seed: 1, inputs: [] }, date: '2026-12-21' }, o);
}

test('best score, persistence across instances', () => {
  const b = mem();
  const s = createStorage(b);
  assert.equal(s.recordRun(sum({ score: 100 })).newBest, true);
  assert.equal(s.recordRun(sum({ score: 50 })).newBest, false);
  assert.equal(createStorage(b).getBest('classic'), 100);
});

test('blocked storage never throws', () => {
  const s = createStorage({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } });
  assert.doesNotThrow(() => s.recordRun(sum()));
  assert.doesNotThrow(() => s.setSettings({ sound: false }));
});

test('top 10: qualifies, ranks, sanitizes initials, caps at 10', () => {
  const s = createStorage(mem());
  for (let i = 1; i <= 12; i++) {
    const r = s.recordRun(sum({ score: i * 10 }));
    assert.equal(r.qualifiesTop10, true);
    s.addTop10('classic', 'ab!', sum({ score: i * 10 }));
  }
  const list = s.getTop10('classic');
  assert.equal(list.length, 10);
  assert.equal(list[0].score, 120);
  assert.equal(list[0].initials, 'AB');
  assert.equal(s.recordRun(sum({ score: 5 })).qualifiesTop10, false);
  assert.equal(s.recordRun(sum({ score: 0 })).qualifiesTop10, false);
});

test('daily: first attempt official, streak, best run, share text', () => {
  const s = createStorage(mem());
  const r1 = s.recordRun(sum({ mode: 'daily', score: 1340, apples: 37, level: 7, maxCombo: 5, date: '2026-12-21' }));
  assert.equal(r1.dailyOfficial, true);
  const r2 = s.recordRun(sum({ mode: 'daily', score: 2000, date: '2026-12-21', run: { seed: 2 } }));
  assert.equal(r2.dailyOfficial, false);
  const d = s.getDaily('2026-12-21');
  assert.equal(d.officialScore, 1340);
  assert.equal(d.bestScore, 2000);
  assert.deepEqual(d.bestRun, { seed: 2 });
  assert.equal(d.number, 2);
  assert.equal(s.dailyShareText('2026-12-21'), 'Python Rush Daily #2 🐍\n1,340 pts · 🍎×37 · Lv 7 · Combo ×5');
  s.recordRun(sum({ mode: 'daily', score: 10, date: '2026-12-22' }));
  assert.equal(s.getDaily('2026-12-22').streak, 2);
  assert.match(s.dailyShareText('2026-12-22'), /2-day streak/);
  s.recordRun(sum({ mode: 'daily', score: 10, date: '2026-12-25' }));
  assert.equal(s.getDaily('2026-12-25').streak, 1);
});

test('achievements unlock once and are listed', () => {
  const s = createStorage(mem());
  const r = s.recordRun(sum({ maxCombo: 5, level: 10, won: true }));
  const ids = r.unlocked.map((a) => a.id).sort();
  assert.deepEqual(ids, ['board-master', 'combo-king', 'first-bite', 'speed-demon']);
  assert.equal(s.recordRun(sum({ maxCombo: 5 })).unlocked.length, 0);
  assert.equal(s.getAchievements().filter((a) => a.unlocked).length, 4);
  assert.equal(s.getAchievements().length, 10);
});

test('stats accumulate', () => {
  const s = createStorage(mem());
  s.recordRun(sum({ apples: 3, length: 10, maxCombo: 3 }));
  s.recordRun(sum({ apples: 4, length: 6, won: true }));
  const st = s.getStats();
  assert.equal(st.runs, 2);
  assert.equal(st.apples, 7);
  assert.equal(st.bestLength, 10);
  assert.equal(st.maxCombo, 3);
  assert.equal(st.wins, 1);
});

test('levels: best per stage, unlock next on win, never in top 10', () => {
  const s = createStorage(mem());
  assert.equal(s.getLevels().unlocked, 1);
  const r = s.recordRun(sum({ mode: 'levels', stage: 1, score: 300, won: false }));
  assert.equal(r.qualifiesTop10, false);
  assert.equal(s.getLevels().unlocked, 1);
  s.recordRun(sum({ mode: 'levels', stage: 1, score: 900, won: true }));
  assert.equal(s.getLevels().unlocked, 2);
  assert.equal(s.getLevels().best['1'], 900);
  s.recordRun(sum({ mode: 'levels', stage: 1, score: 100, won: true }));
  assert.equal(s.getLevels().best['1'], 900);
  const fin = s.recordRun(sum({ mode: 'levels', stage: 10, score: 5000, won: true }));
  assert.equal(s.getLevels().unlocked, 10);
  assert.ok(fin.unlocked.some((a) => a.id === 'maze-runner'));
  assert.ok(!fin.unlocked.some((a) => a.id === 'board-master'));
});

test('top 10 entries remember the speed', () => {
  const s = createStorage(mem());
  s.recordRun(sum({ score: 500, speed: 'turbo' }));
  s.addTop10('classic', 'ABC', sum({ score: 500, speed: 'turbo' }));
  assert.equal(s.getTop10('classic')[0].speed, 'turbo');
});
