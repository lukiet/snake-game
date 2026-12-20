(function (root) {
  'use strict';

  function create() {
    let container = null;
    let canvas = null;
    let ctx = null;
    let theme = null;
    let dpr = 1;
    let viewW = 600;
    let viewH = 400;
    let lastCols = 30;
    let lastRows = 20;
    let reducedMotion = false;
    let lastState = null;

    let particles = [];
    let popups = [];
    let shakeTime = 0;
    let shakeDuration = 0;
    let shakeMag = 0;
    let flashAlpha = 0;
    let lastEffectTime = performance.now();

    function init(targetContainer, initialTheme) {
      container = targetContainer;
      theme = initialTheme;
      canvas = document.createElement('canvas');
      canvas.className = 'game-canvas';
      canvas.setAttribute('aria-label', 'Python Rush game board');
      canvas.setAttribute('role', 'img');
      ctx = canvas.getContext('2d');
      container.innerHTML = '';
      container.appendChild(canvas);
      resize(container.clientWidth || 600, container.clientHeight || 400);
      return canvas;
    }

    function setTheme(nextTheme) {
      theme = nextTheme;
    }

    function setReducedMotion(val) {
      reducedMotion = Boolean(val);
      if (reducedMotion) {
        particles = [];
        popups = [];
        shakeTime = 0;
        flashAlpha = 0;
      }
    }

    function resize(width, height) {
      if (!canvas || !ctx) {
        return;
      }
      viewW = Math.max(120, Math.floor(width));
      viewH = Math.max(120, Math.floor(height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      canvas.style.width = viewW + 'px';
      canvas.style.height = viewH + 'px';
    }

    function getMetrics(cols, rows) {
      const cell = Math.max(6, Math.floor(Math.min(viewW / cols, viewH / rows)));
      const boardW = cell * cols;
      const boardH = cell * rows;
      const offsetX = Math.floor((viewW - boardW) / 2);
      const offsetY = Math.floor((viewH - boardH) / 2);
      return { cell: cell, boardW: boardW, boardH: boardH, offsetX: offsetX, offsetY: offsetY };
    }

    function roundRectPath(x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }

    function spawnParticles(gx, gy, count, color, speedScale) {
      if (reducedMotion || !theme) {
        return;
      }
      const m = getMetrics(lastCols, lastRows);
      const cx = m.offsetX + (gx + 0.5) * m.cell;
      const cy = m.offsetY + (gy + 0.5) * m.cell;
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = (1.2 + Math.random() * 2.4) * m.cell * (speedScale || 1);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          size: Math.max(2, m.cell * (0.12 + Math.random() * 0.1)),
          color: color
        });
      }
    }

    function spawnPopup(gx, gy, text, color, big) {
      if (reducedMotion || !theme) {
        return;
      }
      const m = getMetrics(lastCols, lastRows);
      popups.push({
        x: m.offsetX + (gx + 0.5) * m.cell,
        y: m.offsetY + (gy + 0.3) * m.cell,
        vy: -m.cell * 1.9,
        text: text,
        color: color,
        big: Boolean(big),
        life: big ? 0.95 : 0.68,
        maxLife: big ? 0.95 : 0.68
      });
    }

    function triggerShake(magnitude, duration) {
      if (reducedMotion) {
        return;
      }
      shakeMag = Math.max(shakeMag, magnitude);
      shakeDuration = duration;
      shakeTime = duration;
    }

    function onEvent(ev) {
      if (!ev || typeof ev.type !== 'string' || !theme) {
        return;
      }
      switch (ev.type) {
        case 'ate':
          spawnParticles(ev.x, ev.y, 10, theme.particle, 1.0);
          spawnPopup(
            ev.x,
            ev.y,
            '+' + String(ev.points || 10),
            (ev.combo || 1) >= 3 ? theme.bonusPopup : theme.popup,
            (ev.combo || 1) >= 4
          );
          if ((ev.combo || 1) >= 3) {
            triggerShake(2.2, 0.11);
          }
          break;
        case 'bonusEaten':
          spawnParticles(ev.x, ev.y, 18, theme.bonus, 1.45);
          spawnPopup(ev.x, ev.y, '+' + String(ev.points || 100), theme.bonusPopup, true);
          triggerShake(3.6, 0.16);
          flashAlpha = 0.18;
          break;
        case 'bonusExpired':
          spawnParticles(ev.x, ev.y, 6, theme.grid, 0.7);
          break;
        case 'levelUp':
          if (!reducedMotion) {
            flashAlpha = 0.32;
            triggerShake(3.0, 0.18);
          }
          break;
        case 'died':
          if (lastState && lastState.snake && lastState.snake[0]) {
            const h = lastState.snake[0];
            spawnParticles(h.x, h.y, 20, theme.head, 1.6);
          }
          triggerShake(7.5, 0.3);
          break;
        case 'won':
          if (lastState && lastState.snake && lastState.snake[0]) {
            const h = lastState.snake[0];
            spawnParticles(h.x, h.y, 26, theme.bonus, 1.9);
          }
          if (!reducedMotion) {
            flashAlpha = 0.38;
          }
          break;
        default:
          break;
      }
    }

    function updateEffects(dt) {
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime === 0) {
          shakeMag = 0;
        }
      }
      if (flashAlpha > 0) {
        flashAlpha = Math.max(0, flashAlpha - dt * 1.15);
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      }

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const pop = popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          popups.splice(i, 1);
          continue;
        }
        pop.y += pop.vy * dt;
      }
    }

    function drawEyes(cx, cy, cell, dir) {
      const eyeOffset = cell * 0.21;
      const forward = cell * 0.17;
      const eyeR = Math.max(1.5, cell * 0.135);
      const pupilR = Math.max(0.8, cell * 0.068);
      let e1x = 0;
      let e1y = 0;
      let e2x = 0;
      let e2y = 0;
      let px = 0;
      let py = 0;

      if (dir === 'right') {
        e1x = forward;
        e1y = -eyeOffset;
        e2x = forward;
        e2y = eyeOffset;
        px = eyeR * 0.34;
      } else if (dir === 'left') {
        e1x = -forward;
        e1y = -eyeOffset;
        e2x = -forward;
        e2y = eyeOffset;
        px = -eyeR * 0.34;
      } else if (dir === 'up') {
        e1x = -eyeOffset;
        e1y = -forward;
        e2x = eyeOffset;
        e2y = -forward;
        py = -eyeR * 0.34;
      } else {
        e1x = -eyeOffset;
        e1y = forward;
        e2x = eyeOffset;
        e2y = forward;
        py = eyeR * 0.34;
      }

      ctx.fillStyle = theme.eye;
      ctx.beginPath();
      ctx.arc(cx + e1x, cy + e1y, eyeR, 0, Math.PI * 2);
      ctx.arc(cx + e2x, cy + e2y, eyeR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.pupil;
      ctx.beginPath();
      ctx.arc(cx + e1x + px, cy + e1y + py, pupilR, 0, Math.PI * 2);
      ctx.arc(cx + e2x + px, cy + e2y + py, pupilR, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawFood(food, m, nowSec) {
      if (!food) {
        return;
      }
      const cx = m.offsetX + (food.x + 0.5) * m.cell;
      const cy = m.offsetY + (food.y + 0.5) * m.cell;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(nowSec * 6) * 0.08;
      const r = m.cell * 0.35 * pulse;

      // Distinct circle shape with highlight + stem for grayscale readability
      ctx.fillStyle = theme.food;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = theme.foodShade;
      ctx.lineWidth = Math.max(1, m.cell * 0.08);
      ctx.stroke();

      ctx.fillStyle = theme.foodShade;
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = theme.food;
      ctx.lineWidth = Math.max(1, m.cell * 0.08);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.28, cy - r * 1.32);
      ctx.stroke();
    }

    function drawBonus(bonus, m, nowSec) {
      if (!bonus) {
        return;
      }
      const cx = m.offsetX + (bonus.x + 0.5) * m.cell;
      const cy = m.offsetY + (bonus.y + 0.5) * m.cell;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(nowSec * 10) * 0.1;
      const r = m.cell * 0.32 * pulse;
      const ratio = bonus.lifetime > 0 ? Math.max(0, Math.min(1, bonus.ticksLeft / bonus.lifetime)) : 0;

      // Background track ring
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = Math.max(2, m.cell * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, m.cell * 0.48, 0, Math.PI * 2);
      ctx.stroke();

      // Shrinking countdown ring
      ctx.strokeStyle = theme.bonus;
      ctx.lineWidth = Math.max(2, m.cell * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, m.cell * 0.48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      // Diamond shape (visually distinct from circle food and rounded-square snake)
      ctx.fillStyle = theme.bonus;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = theme.board;
      ctx.lineWidth = Math.max(1, m.cell * 0.06);
      ctx.stroke();
    }

    // Obstacles: raised blocks in the theme's border colour with a cross-hatch,
    // so they read differently from the snake and food even in grayscale.
    function drawObstacles(list, m) {
      if (!list || !list.length) {
        return;
      }
      const inset = Math.max(1, m.cell * 0.06);
      ctx.save();
      for (let i = 0; i < list.length; i += 1) {
        const x = m.offsetX + list[i].x * m.cell + inset;
        const y = m.offsetY + list[i].y * m.cell + inset;
        const s = m.cell - inset * 2;
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = theme.grid;
        roundRectPath(x, y, s, s, m.cell * 0.18);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = Math.max(1.5, m.cell * 0.09);
        ctx.stroke();
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(x + s * 0.25, y + s * 0.25);
        ctx.lineTo(x + s * 0.75, y + s * 0.75);
        ctx.moveTo(x + s * 0.75, y + s * 0.25);
        ctx.lineTo(x + s * 0.25, y + s * 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBoard(m, cols, rows, mode) {
      ctx.fillStyle = theme.board;
      ctx.fillRect(m.offsetX, m.offsetY, m.boardW, m.boardH);

      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= cols; x += 1) {
        const px = m.offsetX + x * m.cell + 0.5;
        ctx.moveTo(px, m.offsetY);
        ctx.lineTo(px, m.offsetY + m.boardH);
      }
      for (let y = 0; y <= rows; y += 1) {
        const py = m.offsetY + y * m.cell + 0.5;
        ctx.moveTo(m.offsetX, py);
        ctx.lineTo(m.offsetX + m.boardW, py);
      }
      ctx.stroke();

      ctx.save();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = Math.max(2, Math.min(4, m.cell * 0.14));
      if (mode === 'wrap') {
        ctx.setLineDash([m.cell * 0.45, m.cell * 0.35]);
      }
      ctx.strokeRect(m.offsetX + 1, m.offsetY + 1, m.boardW - 2, m.boardH - 2);
      ctx.restore();

      if (flashAlpha > 0 && !reducedMotion) {
        ctx.save();
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha = flashAlpha;
        ctx.fillRect(m.offsetX, m.offsetY, m.boardW, m.boardH);
        ctx.restore();
      }
    }

    function interpolatePos(curr, prev, alpha) {
      if (!prev || alpha <= 0) {
        return { x: curr.x, y: curr.y };
      }
      // Do not streak across the board when wrapping from one edge to the opposite edge.
      if (Math.abs(curr.x - prev.x) > 1 || Math.abs(curr.y - prev.y) > 1) {
        return { x: curr.x, y: curr.y };
      }
      return {
        x: prev.x + (curr.x - prev.x) * alpha,
        y: prev.y + (curr.y - prev.y) * alpha
      };
    }

    function drawSnake(snake, prevSnake, dir, alpha, m, isGhost) {
      if (!snake || !snake.length) {
        return;
      }
      const len = snake.length;
      const canLerp = !reducedMotion && prevSnake && prevSnake.length > 0 && alpha > 0;

      ctx.save();
      if (isGhost) {
        ctx.globalAlpha = 0.28;
      }

      for (let i = len - 1; i >= 0; i -= 1) {
        const curr = snake[i];
        const prev = canLerp && i < prevSnake.length ? prevSnake[i] : null;
        const pos = interpolatePos(curr, prev, canLerp && prev ? alpha : 0);
        const isHead = i === 0;
        // Slight taper toward the tail while keeping cells crisp and readable
        const t = len > 1 ? i / (len - 1) : 0;
        const taper = isHead ? 0 : t * 0.16;
        const pad = m.cell * (isHead ? 0.05 : 0.09 + taper * 0.5);
        const size = Math.max(2, m.cell - pad * 2);
        const px = m.offsetX + pos.x * m.cell + pad;
        const py = m.offsetY + pos.y * m.cell + pad;

        ctx.fillStyle = isHead ? (isGhost ? theme.food : theme.head) : (isGhost ? theme.foodShade : theme.body);
        roundRectPath(px, py, size, size, isHead ? m.cell * 0.28 : m.cell * 0.22);
        ctx.fill();

        if (isHead && !isGhost) {
          drawEyes(px + size / 2, py + size / 2, m.cell, dir);
        }
      }

      ctx.restore();
    }

    function drawEffects() {
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const a = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * a), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < popups.length; i += 1) {
        const pop = popups[i];
        const a = Math.max(0, Math.min(1, pop.life / pop.maxLife));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = (pop.big ? '800 18px ' : '700 13px ') + 'ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = theme.board;
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }
    }

    function render(state, prevSnake, alpha, options) {
      if (!ctx || !theme || !state) {
        return;
      }
      const now = performance.now();
      const dt = Math.min(Math.max((now - lastEffectTime) / 1000, 0), 0.1);
      lastEffectTime = now;
      updateEffects(dt);

      lastState = state;
      lastCols = state.cols;
      lastRows = state.rows;

      let sx = 0;
      let sy = 0;
      if (shakeTime > 0 && shakeDuration > 0 && !reducedMotion) {
        const intensity = (shakeTime / shakeDuration) * shakeMag;
        sx = (Math.random() - 0.5) * 2 * intensity;
        sy = (Math.random() - 0.5) * 2 * intensity;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, viewW, viewH);

      ctx.save();
      ctx.translate(sx, sy);

      const m = getMetrics(lastCols, lastRows);
      drawBoard(m, state.cols, state.rows, state.mode);
      if (state.mode === 'cube') {
        // Cube mode is drawn by the 3D renderer only; main.js switches views for it.
        ctx.restore();
        return;
      }
      drawObstacles(state.obstacles, m);

      if (options && options.ghost && options.ghost.snake) {
        drawSnake(options.ghost.snake, options.ghost.prevSnake, options.ghost.dir, alpha || 0, m, true);
      }

      drawFood(state.food, m, now / 1000);
      drawBonus(state.bonus, m, now / 1000);
      drawSnake(state.snake, prevSnake || state.prevSnake, state.dir, alpha || 0, m, false);
      drawEffects();

      ctx.restore();
    }

    function dispose() {
      if (canvas && canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
      canvas = null;
      ctx = null;
      container = null;
      particles = [];
      popups = [];
    }

    return {
      init: init,
      render: render,
      onEvent: onEvent,
      setTheme: setTheme,
      setReducedMotion: setReducedMotion,
      resize: resize,
      dispose: dispose
    };
  }

  root.SnakeRender2D = {
    create: create
  };
}(window));
