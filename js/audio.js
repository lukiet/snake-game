(function (root) {
  'use strict';

  // Pentatonic frequencies (C5..G6) for combo-ascending eat blips.
  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

  function create() {
    let ctx = null;
    let enabled = true;

    function ensureContext() {
      if (ctx) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(function () {});
        }
        return ctx;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      try {
        ctx = new AudioCtx();
      } catch (err) {
        ctx = null;
      }
      return ctx;
    }

    function tone(freq, endFreq, duration, type, volume, delay) {
      if (!enabled) {
        return;
      }
      const c = ensureContext();
      if (!c) {
        return;
      }
      const start = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(volume || 0.12, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }

    function unlock() {
      ensureContext();
    }

    function setEnabled(val) {
      enabled = Boolean(val);
    }

    function isEnabled() {
      return enabled;
    }

    function play(kind, value) {
      if (!enabled) {
        return;
      }
      switch (kind) {
        case 'ate': {
          const idx = Math.max(0, Math.min(PENTATONIC.length - 1, (Number(value) || 1) - 1));
          const base = PENTATONIC[idx];
          tone(base, base * 1.18, 0.1, 'triangle', 0.14, 0);
          break;
        }
        case 'bonusSpawned':
          tone(659.25, 659.25, 0.09, 'sine', 0.09, 0);
          tone(987.77, 987.77, 0.14, 'sine', 0.1, 0.09);
          break;
        case 'bonusEaten':
          tone(523.25, 523.25, 0.08, 'triangle', 0.12, 0);
          tone(659.25, 659.25, 0.08, 'triangle', 0.12, 0.06);
          tone(783.99, 783.99, 0.09, 'triangle', 0.12, 0.12);
          tone(1046.5, 1046.5, 0.18, 'triangle', 0.14, 0.18);
          break;
        case 'levelUp':
          tone(392.0, 493.88, 0.1, 'sawtooth', 0.06, 0);
          tone(523.25, 659.25, 0.11, 'triangle', 0.1, 0.08);
          tone(783.99, 1046.5, 0.2, 'triangle', 0.13, 0.16);
          break;
        case 'comboUp': {
          const cIdx = Math.max(0, Math.min(PENTATONIC.length - 1, (Number(value) || 2) - 1));
          tone(PENTATONIC[cIdx] * 1.25, PENTATONIC[cIdx] * 1.25, 0.06, 'sine', 0.06, 0);
          break;
        }
        case 'comboLost':
          tone(280, 190, 0.12, 'sine', 0.045, 0);
          break;
        case 'died':
          tone(220, 72, 0.34, 'sawtooth', 0.11, 0);
          tone(140, 52, 0.38, 'triangle', 0.1, 0.04);
          break;
        case 'newBest':
          tone(523.25, 523.25, 0.11, 'triangle', 0.11, 0);
          tone(659.25, 659.25, 0.11, 'triangle', 0.11, 0.1);
          tone(783.99, 783.99, 0.11, 'triangle', 0.12, 0.2);
          tone(1046.5, 1046.5, 0.28, 'triangle', 0.14, 0.3);
          break;
        case 'won':
          tone(523.25, 523.25, 0.14, 'triangle', 0.12, 0);
          tone(659.25, 659.25, 0.14, 'triangle', 0.12, 0.12);
          tone(783.99, 783.99, 0.14, 'triangle', 0.12, 0.24);
          tone(1046.5, 1046.5, 0.4, 'sine', 0.14, 0.36);
          break;
        case 'countdown':
          tone(440, 440, 0.08, 'sine', 0.08, 0);
          break;
        case 'go':
          tone(880, 1046.5, 0.14, 'triangle', 0.12, 0);
          break;
        default:
          break;
      }
    }

    return {
      unlock: unlock,
      setEnabled: setEnabled,
      isEnabled: isEnabled,
      play: play
    };
  }

  root.SnakeAudio = {
    create: create
  };
}(window));
