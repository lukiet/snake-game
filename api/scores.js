'use strict';
// Vercel serverless function: GET /api/scores?mode=classic|wrap|cube|daily[&date=YYYY-MM-DD]
//                             POST /api/scores { initials, score, run }
// Needs a Redis database from Upstash (Vercel Marketplace), which sets
// KV_REST_API_URL / KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL / _TOKEN.
const Board = require('../server/leaderboard.js');

function send(res, status, json, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.end(JSON.stringify(json));
}

module.exports = async function handler(req, res) {
  const db = Board.dbFromEnv(process.env);
  if (!db) {
    send(res, 503, { error: 'world leaderboard is not set up' });
    return;
  }
  try {
    if (req.method === 'GET') {
      const out = await Board.top(db, req.query || {}, Date.now());
      send(res, out.status, out.json, out.status === 200 ? 'public, s-maxage=15, stale-while-revalidate=60' : null);
      return;
    }
    if (req.method === 'POST') {
      const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const ip = fwd || req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || '';
      const out = await Board.submit(db, req.body, ip, Date.now());
      send(res, out.status, out.json);
      return;
    }
    res.setHeader('Allow', 'GET, POST');
    send(res, 405, { error: 'method not allowed' });
  } catch (e) {
    console.error('scores:', e && e.message);
    send(res, 502, { error: 'database unavailable' });
  }
};
