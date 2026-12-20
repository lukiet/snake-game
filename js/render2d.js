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

    function init(targetContainer, initialTheme) {
      container = targetContainer;
      theme = initialTheme;
      canvas = document.createElement('canvas');
      canvas.className = 'game-canvas';
      canvas.setAttribute('aria-label', 'Snake game board');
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

    function drawEyes(cx, cy, cell, dir) {
      const eyeOffset = cell * 0.2;
      const forward = cell * 0.16;
      const eyeR = Math.max(1.5, cell * 0.13);
      const pupilR = Math.max(0.8, cell * 0.065);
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
        px = eyeR * 0.3;
      } else if (dir === 'left') {
        e1x = -forward;
        e1y = -eyeOffset;
        e2x = -forward;
        e2y = eyeOffset;
        px = -eyeR * 0.3;
      } else if (dir === 'up') {
        e1x = -eyeOffset;
        e1y = -forward;
        e2x = eyeOffset;
        e2y = -forward;
        py = -eyeR * 0.3;
      } else {
        e1x = -eyeOffset;
        e1y = forward;
        e2x = eyeOffset;
        e2y = forward;
        py = eyeR * 0.3;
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

    function drawFood(food, m) {
      if (!food) {
        return;
      }
      const cx = m.offsetX + (food.x + 0.5) * m.cell;
      const cy = m.offsetY + (food.y + 0.5) * m.cell;
      const r = m.cell * 0.36;

      // Distinct circle shape with highlight for grayscale readability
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

      // Tiny stem so silhouette differs clearly from snake segments
      ctx.strokeStyle = theme.food;
      ctx.lineWidth = Math.max(1, m.cell * 0.08);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.25, cy - r * 1.32);
      ctx.stroke();
    }

    function drawBonus(bonus, m) {
      if (!bonus) {
        return;
      }
      const cx = m.offsetX + (bonus.x + 0.5) * m.cell;
      const cy = m.offsetY + (bonus.y + 0.5) * m.cell;
      const r = m.cell * 0.34;
      const ratio = bonus.lifetime > 0 ? Math.max(0, Math.min(1, bonus.ticksLeft / bonus.lifetime)) : 0;

      // Countdown ring
      ctx.strokeStyle = theme.bonus;
      ctx.lineWidth = Math.max(1.5, m.cell * 0.09);
      ctx.beginPath();
      ctx.arc(cx, cy, m.cell * 0.48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      // Diamond shape
      ctx.fillStyle = theme.bonus;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();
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

      // Board border (dashed for wrap mode so edges visually signal pass-through)
      ctx.save();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = Math.max(2, Math.min(4, m.cell * 0.14));
      if (mode === 'wrap') {
        ctx.setLineDash([m.cell * 0.45, m.cell * 0.35]);
      }
      ctx.strokeRect(m.offsetX + 1, m.offsetY + 1, m.boardW - 2, m.boardH - 2);
      ctx.restore();
    }

    function drawSnake(snake, dir, m) {
      for (let i = snake.length - 1; i >= 0; i -= 1) {
        const seg = snake[i];
        const isHead = i === 0;
        const pad = isHead ? m.cell * 0.06 : m.cell * 0.1;
        const size = m.cell - pad * 2;
        const px = m.offsetX + seg.x * m.cell + pad;
        const py = m.offsetY + seg.y * m.cell + pad;

        ctx.fillStyle = isHead ? theme.head : theme.body;
        roundRectPath(px, py, size, size, isHead ? m.cell * 0.24 : m.cell * 0.16);
        ctx.fill();

        if (isHead) {
          drawEyes(px + size / 2, py + size / 2, m.cell, dir);
        }
      }
    }

    function render(state) {
      if (!ctx || !theme || !state) {
        return;
      }
      lastCols = state.cols;
      lastRows = state.rows;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, viewW, viewH);

      const m = getMetrics(lastCols, lastRows);
      drawBoard(m, state.cols, state.rows, state.mode);
      drawFood(state.food, m);
      drawBonus(state.bonus, m);
      drawSnake(state.snake, state.dir, m);
    }

    function onEvent() {
      // Phase 2 adds particles, popups, shake, and level-up flashes.
    }

    function dispose() {
      if (canvas && canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
      canvas = null;
      ctx = null;
      container = null;
    }

    return {
      init: init,
      render: render,
      onEvent: onEvent,
      setTheme: setTheme,
      resize: resize,
      dispose: dispose
    };
  }

  root.SnakeRender2D = {
    create: create
  };
}(window));
