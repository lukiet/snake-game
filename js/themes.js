(function (root) {
  'use strict';

  const THEMES = {
    grove: {
      id: 'grove',
      name: 'Twilight Grove',
      bg: 'images/tree.webp',
      board: '#0b0b12',
      grid: '#171724',
      border: '#ff2a85',
      head: '#ff4f9a',
      body: '#c21e66',
      eye: '#0b0b12',
      pupil: '#ffffff',
      food: '#ffffff',
      foodShade: '#cbd5e1',
      bonus: '#ffd400',
      accent: '#ff2a85',
      text: '#f8fafc',
      scrim: 'rgba(6, 6, 14, 0.72)',
      particle: '#ff74b0',
      popup: '#ffffff',
      bonusPopup: '#ffe066',
      isDark: true
    },
    courtyard: {
      id: 'courtyard',
      name: 'Courtyard',
      bg: 'images/bg1.webp',
      board: '#0f1f18',
      grid: '#173024',
      border: '#22c55e',
      head: '#f59e0b',
      body: '#b45309',
      eye: '#0f1f18',
      pupil: '#ffffff',
      food: '#f8fafc',
      foodShade: '#ef4444',
      bonus: '#fde047',
      accent: '#22c55e',
      text: '#f8fafc',
      scrim: 'rgba(7, 16, 12, 0.74)',
      particle: '#fbbf24',
      popup: '#fef08a',
      bonusPopup: '#ffffff',
      isDark: true
    },
    sapphire: {
      id: 'sapphire',
      name: 'Sapphire',
      bg: 'images/sapphire-night.webp',
      board: '#0b1120',
      grid: '#13203a',
      border: '#38bdf8',
      head: '#fb7185',
      body: '#be123c',
      eye: '#0b1120',
      pupil: '#ffffff',
      food: '#38bdf8',
      foodShade: '#e0f2fe',
      bonus: '#fde047',
      accent: '#38bdf8',
      text: '#f8fafc',
      scrim: 'rgba(6, 12, 26, 0.74)',
      particle: '#7dd3fc',
      popup: '#e0f2fe',
      bonusPopup: '#fde047',
      isDark: true
    },
    retro: {
      id: 'retro',
      name: 'Retro LCD',
      bg: null,
      board: '#9bbc0f',
      grid: '#8bac0f',
      border: '#0f380f',
      head: '#0f380f',
      body: '#306230',
      eye: '#9bbc0f',
      pupil: '#0f380f',
      food: '#0f380f',
      foodShade: '#306230',
      bonus: '#0f380f',
      accent: '#0f380f',
      text: '#0f380f',
      scrim: 'rgba(139, 172, 15, 0.88)',
      particle: '#0f380f',
      popup: '#0f380f',
      bonusPopup: '#0f380f',
      isDark: false
    }
  };

  const ORDER = ['grove', 'courtyard', 'sapphire', 'retro'];

  function get(id) {
    return Object.prototype.hasOwnProperty.call(THEMES, id) ? THEMES[id] : THEMES.grove;
  }

  function list() {
    return ORDER.map(function (id) {
      return THEMES[id];
    });
  }

  function nextId(currentId) {
    const idx = ORDER.indexOf(currentId);
    if (idx === -1) {
      return ORDER[0];
    }
    return ORDER[(idx + 1) % ORDER.length];
  }

  function apply(themeId, options) {
    const theme = get(themeId);
    const rootEl = document.documentElement;
    const deferBg = options && options.deferBg;

    rootEl.dataset.theme = theme.id;
    rootEl.style.setProperty('--theme-accent', theme.accent);
    rootEl.style.setProperty('--theme-border', theme.border);
    rootEl.style.setProperty('--theme-board', theme.board);
    rootEl.style.setProperty('--theme-text', theme.text);
    rootEl.style.setProperty('--theme-scrim', theme.scrim);

    if (!theme.bg) {
      rootEl.style.setProperty('--theme-bg-image', 'none');
    } else if (!deferBg) {
      loadBackground(theme);
    }

    return theme;
  }

  function loadBackground(theme) {
    if (!theme || !theme.bg) {
      document.documentElement.style.setProperty('--theme-bg-image', 'none');
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = function () {
      if (document.documentElement.dataset.theme === theme.id) {
        document.documentElement.style.setProperty('--theme-bg-image', 'url("' + new URL(theme.bg, document.baseURI).href + '")');
      }
    };
    img.src = theme.bg;
  }

  root.SnakeThemes = {
    THEMES: THEMES,
    ORDER: ORDER,
    get: get,
    list: list,
    nextId: nextId,
    apply: apply,
    loadBackground: loadBackground
  };
}(window));
