'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');
const Bot = require('../js/bot.js');
const Board = require('../server/leaderboard.js');

// Minimal in-memory Redis with the commands the leaderboard uses.
function fakeDb() {
  const kv = new Map();
  const z = new Map();
  const sorted = function (key) {
    const m = z.get(key) || new Map();
    return Array.from(m.entries()).sort(function (a, b) {
      return b[1] - a[1] || (a[0] < b[0] ? 1 : -1);
    });
  };
  const db = async function (cmds) {
    return cmds.map(function (c) {
      const op = c[0];
      if (op === 'INCR') { const v = (kv.get(c[1]) || 0) + 1; kv.set(c[1], v); return v; }
      if (op === 'EXPIRE') return 1;
      if (op === 'SET') { if (kv.has(c[1])) return null; kv.set(c[1], c[2]); return 'OK'; }
      if (op === 'ZADD') { if (!z.has(c[1])) z.set(c[1], new Map()); z.get(c[1]).set(c[3], Number(c[2])); return 1; }
      if (op === 'ZREMRANGEBYRANK') {
        const all = sorted(c[1]).reverse(); // ascending
        const stop = all.length + c[3];
        for (let i = 0; i <= stop; i += 1) z.get(c[1]).delete(all[i][0]);
        return Math.max(stop + 1, 0);
      }
      if (op === 'ZREVRANK') { const i = sorted(c[1]).findIndex(function (e) { return e[0] === c[2]; }); return i < 0 ? null : i; }
      if (op === 'ZREVRANGE') {
        const out = [];
        sorted(c[1]).slice(c[2], c[3] + 1).forEach(function (e) { out.push(e[0], String(e[1])); });
        return out;
      }
      throw new Error('unsupported ' + op);
    });
  };
  db.kv = kv;
  return db;
}

function playRun(opts, maxTicks) {
  const s = Engine.createGame(opts);
  Engine.start(s);
  while (s.status === 'playing' && s.tick < (maxTicks || 3000)) {
    const t = Bot.choose(s);
    if (t) Engine.queueTurn(s, t);
    Engine.step(s);
  }
  // end it: a tight U-turn into its own neck (works in wrap mode too)
  const PERP = { up: 'left', down: 'right', left: 'down', right: 'up' };
  while (s.status === 'playing') {
    const d = s.dir;
    const p = PERP[d];
    [p, Engine.OPPOSITE[d], Engine.OPPOSITE[p]].forEach(function (t) {
      if (s.status === 'playing') {
        Engine.queueTurn(s, t);
        Engine.step(s);
      }
    });
  }
  return { run: Engine.exportRun(s), score: s.score };
}

const NOW = Date.parse('2026-12-20T12:00:00Z');

test('a played run is verified, stored and listed', async function () {
  const db = fakeDb();
  const p = playRun({ mode: 'classic', seed: 42 }, 400);
  assert.ok(p.score > 0);
  const out = await Board.submit(db, { initials: 'ab!c', score: p.score, run: p.run }, '1.2.3.4', NOW);
  assert.equal(out.status, 201, JSON.stringify(out.json));
  assert.equal(out.json.rank, 1);
  const list = await Board.top(db, { mode: 'classic' }, NOW);
  assert.equal(list.status, 200);
  assert.equal(list.json.entries.length, 1);
  assert.equal(list.json.entries[0].initials, 'ABC');
  assert.equal(list.json.entries[0].score, p.score);
});

test('faked score, duplicate run, bad board and levels are rejected', async function () {
  const db = fakeDb();
  const p = playRun({ mode: 'wrap', seed: 7 }, 300);
  const fake = await Board.submit(db, { initials: 'X', score: p.score + 10, run: p.run }, 'ip', NOW);
  assert.equal(fake.status, 422);
  const ok = await Board.submit(db, { initials: 'X', score: p.score, run: p.run }, 'ip', NOW);
  assert.equal(ok.status, 201);
  const dup = await Board.submit(db, { initials: 'Y', score: p.score, run: p.run }, 'ip', NOW);
  assert.equal(dup.status, 409);
  const big = Object.assign({}, p.run, { cols: 40 });
  assert.equal((await Board.submit(db, { initials: 'X', score: 1, run: big }, 'ip', NOW)).status, 400);
  const lv = playRun({ mode: 'levels', stage: 1, seed: 1 }, 100);
  assert.equal((await Board.submit(db, { initials: 'X', score: lv.score, run: lv.run }, 'ip', NOW)).status, 400);
  assert.equal((await Board.submit(db, { score: 1, run: p.run }, 'ip', NOW)).status, 400);
});

test('daily runs post to the board for their date, only near today', async function () {
  const db = fakeDb();
  const p = playRun({ mode: 'daily', date: '2026-12-20' }, 300);
  const ok = await Board.submit(db, { initials: 'DAY', score: p.score, run: p.run }, 'ip', NOW);
  assert.equal(ok.status, 201, JSON.stringify(ok.json));
  const list = await Board.top(db, { mode: 'daily', date: '2026-12-20' }, NOW);
  assert.equal(list.json.entries[0].initials, 'DAY');
  const old = playRun({ mode: 'daily', date: '2026-12-10' }, 100);
  assert.equal((await Board.submit(db, { initials: 'OLD', score: old.score, run: old.run }, 'ip2', NOW)).status, 400);
});

test('rate limit per IP', async function () {
  const db = fakeDb();
  let last = null;
  for (let i = 0; i <= Board.RATE_LIMIT; i += 1) {
    last = await Board.submit(db, { initials: 'R', score: 1, run: { mode: 'classic', cols: 30, rows: 20 } }, '9.9.9.9', NOW);
  }
  assert.equal(last.status, 429);
});

test('board keeps only the top entries', async function () {
  const db = fakeDb();
  const key = 'pr:lb:classic';
  const cmds = [];
  for (let i = 0; i < Board.KEEP + 5; i += 1) cmds.push(['ZADD', key, i, JSON.stringify({ i: 'Z', h: i })]);
  await db(cmds);
  const p = playRun({ mode: 'classic', seed: 3 }, 300);
  const out = await Board.submit(db, { initials: 'TOP', score: p.score, run: p.run }, 'ip', NOW);
  assert.equal(out.status, 201);
  const list = await Board.top(db, { mode: 'classic' }, NOW);
  assert.equal(list.json.entries.length, Board.SHOW);
});

test('upstash client sends a pipeline and unwraps results', async function () {
  let seen = null;
  const fakeFetch = async function (url, init) {
    seen = { url: url, init: init };
    return { ok: true, json: async function () { return [{ result: 'OK' }, { result: 3 }]; } };
  };
  const db = Board.dbFromEnv({ KV_REST_API_URL: 'https://x.upstash.io/', KV_REST_API_TOKEN: 't' }, fakeFetch);
  const out = await db([['SET', 'a', '1'], ['INCR', 'b']]);
  assert.deepEqual(out, ['OK', 3]);
  assert.equal(seen.url, 'https://x.upstash.io/pipeline');
  assert.equal(seen.init.headers.Authorization, 'Bearer t');
  assert.equal(Board.dbFromEnv({}), null);
});
