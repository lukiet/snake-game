/*
 * Python Rush demo bot: plays behind the title screen ("attract mode").
 * Pure logic, uses only SnakeEngine. Not used for real games or scores.
 *   SnakeBot.choose(state) → a turn to pass to SnakeEngine.queueTurn, or null to go straight.
 * Flat boards: breadth-first path to the food; if none, the safe move with the most room.
 * Cube: simulates each option a few ticks ahead and prefers safe moves towards the food.
 */
(function (root) {
  'use strict';

  const Engine = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.SnakeEngine;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

  function chooseFlat(s) {
    const W = s.cols;
    const H = s.rows;
    const wrap = s.mode === 'wrap';
    const blocked = new Uint8Array(W * H);
    for (const k in s.obstacleSet) {
      const p = k.split(',');
      blocked[+p[1] * W + +p[0]] = 1;
    }
    // the tail moves away next tick, so it is not an obstacle
    for (let i = 0; i < s.snake.length - 1; i++) blocked[s.snake[i].y * W + s.snake[i].x] = 1;

    function neighbour(x, y, d) {
      let nx = x + DIRS[d][0];
      let ny = y + DIRS[d][1];
      if (wrap) { nx = (nx + W) % W; ny = (ny + H) % H; } else if (nx < 0 || ny < 0 || nx >= W || ny >= H) return -1;
      return ny * W + nx;
    }

    function room(start) {
      const seen = new Uint8Array(W * H);
      const q = [start];
      seen[start] = 1;
      let n = 0;
      while (q.length && n < 400) {
        const c = q.pop();
        n++;
        for (const d in DIRS) {
          const nb = neighbour(c % W, (c / W) | 0, d);
          if (nb >= 0 && !blocked[nb] && !seen[nb]) { seen[nb] = 1; q.push(nb); }
        }
      }
      return n;
    }

    const head = s.snake[0];
    const current = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
    const options = Object.keys(DIRS).filter((d) => d !== OPP[current]);
    const target = s.bonus || s.food;

    // BFS from each first move to the target
    if (target) {
      const goal = target.y * W + target.x;
      const prev = new Int32Array(W * H).fill(-2);
      const first = new Array(W * H);
      const q = [];
      for (const d of options) {
        const nb = neighbour(head.x, head.y, d);
        if (nb >= 0 && !blocked[nb] && prev[nb] === -2) { prev[nb] = -1; first[nb] = d; q.push(nb); }
      }
      for (let qi = 0; qi < q.length; qi++) {
        const c = q[qi];
        if (c === goal) {
          // only follow the path if there is room to survive afterwards
          if (room(first[c] ? neighbour(head.x, head.y, first[c]) : c) > s.snake.length) return first[c];
          break;
        }
        for (const d in DIRS) {
          const nb = neighbour(c % W, (c / W) | 0, d);
          if (nb >= 0 && !blocked[nb] && prev[nb] === -2) { prev[nb] = c; first[nb] = first[c]; q.push(nb); }
        }
      }
    }
    // no safe path: take the move with the most room
    let best = null;
    let bestRoom = -1;
    for (const d of options) {
      const nb = neighbour(head.x, head.y, d);
      if (nb < 0 || blocked[nb]) continue;
      const r = room(nb);
      if (r > bestRoom) { bestRoom = r; best = d; }
    }
    return best;
  }

  function clone(s) {
    return JSON.parse(JSON.stringify(s));
  }

  function survives(s, action, depth) {
    const c = clone(s);
    if (action) Engine.queueTurn(c, action);
    for (let i = 0; i < depth; i++) {
      Engine.step(c);
      if (c.status !== 'playing') return { ok: c.status === 'won', state: c };
    }
    return { ok: true, state: c };
  }

  function dist(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs((a.z || 0) - (b.z || 0)) +
      (a.nx !== undefined && (a.nx !== b.nx || a.ny !== b.ny || a.nz !== b.nz) ? 2 : 0);
  }

  function chooseCube(s) {
    const target = s.bonus || s.food;
    let best = null;
    let bestScore = -Infinity;
    for (const action of [null, 'left', 'right']) {
      const r = survives(s, action, 4);
      if (!r.ok) continue;
      const head = r.state.snake[0];
      const score = target ? -dist(head, target) : 0;
      if (score > bestScore) { bestScore = score; best = action; }
    }
    return best;
  }

  function choose(state) {
    if (state.status !== 'playing' && state.status !== 'ready') return null;
    if (state.mode === 'cube') return chooseCube(state);
    const d = chooseFlat(state);
    const current = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
    return d && d !== current ? d : null;
  }

  const SnakeBot = { choose: choose };
  if (typeof module !== 'undefined' && module.exports) module.exports = SnakeBot;
  else root.SnakeBot = SnakeBot;
})(this);
