(function (global) {
  'use strict';

  let audioCtx = null;

  function ensureContext() {
    if (!audioCtx) {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type, gainPeak, delay) {
    const ctx = ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak || 0.04, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function vibrate(pattern) {
    try {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(pattern);
      }
    } catch (e) {}
  }

  global.FreeCellFeedback = {
    pick: function (settings) {
      if (settings.haptics) vibrate(8);
      if (settings.sound) playTone(380, 0.045, 'triangle', 0.03);
    },
    place: function (settings) {
      if (settings.haptics) vibrate(12);
      if (settings.sound) playTone(260, 0.055, 'sine', 0.04);
    },
    foundation: function (settings, rank) {
      if (settings.haptics) vibrate(14);
      if (settings.sound) {
        const pitch = 440 + (rank || 1) * 28;
        playTone(pitch, 0.09, 'sine', 0.045);
      }
    },
    undo: function (settings) {
      if (settings.haptics) vibrate(8);
      if (settings.sound) playTone(210, 0.05, 'triangle', 0.028);
    },
    invalid: function (settings) {
      if (settings.haptics) vibrate([16, 28, 16]);
      if (settings.sound) playTone(150, 0.08, 'sawtooth', 0.018);
    },
    win: function (settings) {
      if (settings.haptics) vibrate([20, 40, 20, 40, 40]);
      if (settings.sound) {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, idx) => {
          playTone(f, 0.24, 'sine', 0.05, idx * 0.085);
        });
      }
    }
  };
})(window);
