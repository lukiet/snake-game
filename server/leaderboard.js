'use strict';
/*
 * Python Rush world leaderboard: pure logic, no HTTP and no database client.
 * `db(commands)` runs a list of Redis commands (e.g. [['ZADD', key, 10, m]])
 * and resolves to the list of their results. api/scores.js wires it to Upstash.
 *
 * Every submitted run is re-played by the engine: the score that is stored is
 * the score the engine computes, so a posted score cannot be faked by editing
 * the request (only by actually playing well, or by writing a bot).
 */
const Engine = require('../js/engine.js');

const WORLD_MODES = ['classic', 'wrap', 'cube', 'daily'];
const KEEP = 100;               // entries kept per board
const SHOW = 20;                // entries returned by GET
const RATE_LIMIT = 6;           // posts per IP per window
const RATE_WINDOW_S = 60;
const DAILY_TTL_S = 8 * 24 * 3600;
const RUN_TTL_S = 30 * 24 * 3600;
const MAX_TICKS = 200000;
const MAX_BODY_CHARS = 600000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanInitials(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
}

function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function dayDiff(a, b) {
  return Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
}

function boardKey(mode, date) {
  return mode === 'daily' ? 'pr:lb:daily:' + date : 'pr:lb:' + mode;
}

function runHash(run) {
  // FNV-1a over the parts that define a run: two identical runs are the same run
  const text = [run.mode, run.speed, run.seed, run.date || '', JSON.stringify(run.inputs)].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0') + text.length.toString(16);
}

function reply(status, json) {
  return { status: status, json: json };
}

function parseEntry(member, score, rank) {
  let m = {};
  try {
    m = JSON.parse(member);
  } catch (e) {
    m = {};
  }
  return {
    rank: rank,
    initials: cleanInitials(m.i) || '???',
    score: Number(score),
    apples: m.a | 0,
    level: m.l | 0,
    speed: typeof m.sp === 'string' ? m.sp : '',
    date: typeof m.d === 'string' ? m.d : ''
  };
}

async function top(db, query, now) {
  const mode = String((query && query.mode) || 'classic');
  if (WORLD_MODES.indexOf(mode) === -1) return reply(400, { error: 'unknown mode' });
  let date = null;
  if (mode === 'daily') {
    date = query.date ? String(query.date) : utcDay(now);
    if (!DAY_RE.test(date)) return reply(400, { error: 'bad date' });
  }
  const res = await db([['ZREVRANGE', boardKey(mode, date), 0, SHOW - 1, 'WITHSCORES']]);
  const flat = res[0] || [];
  const entries = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    entries.push(parseEntry(flat[i], flat[i + 1], entries.length + 1));
  }
  return reply(200, { mode: mode, date: date, entries: entries });
}

async function submit(db, body, ip, now) {
  if (typeof body === 'string') {
    if (body.length > MAX_BODY_CHARS) return reply(413, { error: 'too large' });
    try {
      body = JSON.parse(body);
    } catch (e) {
      return reply(400, { error: 'bad json' });
    }
  }
  if (!body || typeof body !== 'object') return reply(400, { error: 'bad body' });
  const run = body.run;
  const initials = cleanInitials(body.initials);
  if (!initials) return reply(400, { error: 'initials required' });
  if (!run || typeof run !== 'object') return reply(400, { error: 'run required' });
  if (WORLD_MODES.indexOf(run.mode) === -1) return reply(400, { error: 'mode not on the world board' });
  if (run.mode !== 'cube' && (run.cols !== Engine.CONFIG.cols || run.rows !== Engine.CONFIG.rows)) {
    return reply(400, { error: 'board size' });
  }
  if (typeof body.score !== 'number') return reply(400, { error: 'score required' });

  const today = utcDay(now);
  if (run.mode === 'daily') {
    if (typeof run.date !== 'string' || !DAY_RE.test(run.date)) return reply(400, { error: 'bad date' });
    // players are in every time zone: accept yesterday, today and tomorrow (UTC)
    if (Math.abs(dayDiff(run.date, today)) > 1) return reply(400, { error: 'daily is closed' });
  }

  const rateKey = 'pr:rl:' + String(ip || 'unknown').slice(0, 64);
  const count = Number((await db([['INCR', rateKey]]))[0]);
  if (count === 1) await db([['EXPIRE', rateKey, RATE_WINDOW_S]]);
  if (count > RATE_LIMIT) return reply(429, { error: 'slow down' });

  const check = Engine.verifyRun(run, body.score, MAX_TICKS);
  if (!check.valid) return reply(422, { error: 'run rejected: ' + check.reason });
  if (check.score <= 0) return reply(422, { error: 'score is zero' });

  const hash = runHash(run);
  const fresh = await db([['SET', 'pr:run:' + hash, '1', 'NX', 'EX', RUN_TTL_S]]);
  if (fresh[0] !== 'OK') return reply(409, { error: 'already posted' });

  const end = check.state;
  const key = boardKey(run.mode, run.date);
  const member = JSON.stringify({
    i: initials,
    a: end.apples,
    l: end.level,
    sp: end.speed,
    d: run.mode === 'daily' ? run.date : today,
    h: hash
  });
  const cmds = [
    ['ZADD', key, check.score, member],
    ['ZREMRANGEBYRANK', key, 0, -(KEEP + 1)],
    ['ZREVRANK', key, member]
  ];
  if (run.mode === 'daily') cmds.push(['EXPIRE', key, DAILY_TTL_S]);
  const res = await db(cmds);
  const rank = res[2] === null || res[2] === undefined ? null : Number(res[2]) + 1;
  return reply(201, { ok: true, score: check.score, rank: rank, kept: KEEP });
}

/** Redis-over-HTTP client for Upstash (Vercel KV / Marketplace Redis). */
function upstash(url, token, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  return async function (commands) {
    const res = await doFetch(url.replace(/\/$/, '') + '/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands)
    });
    if (!res.ok) throw new Error('db http ' + res.status);
    const out = await res.json();
    return out.map(function (r) {
      if (r && r.error) throw new Error('db: ' + r.error);
      return r ? r.result : null;
    });
  };
}

function dbFromEnv(env, fetchImpl) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? upstash(url, token, fetchImpl) : null;
}

module.exports = {
  WORLD_MODES: WORLD_MODES,
  KEEP: KEEP,
  SHOW: SHOW,
  RATE_LIMIT: RATE_LIMIT,
  cleanInitials: cleanInitials,
  runHash: runHash,
  top: top,
  submit: submit,
  upstash: upstash,
  dbFromEnv: dbFromEnv
};
