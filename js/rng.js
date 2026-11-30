(function (global) {
  'use strict';

  const SUITS_MS_ORDER = ['C', 'D', 'H', 'S'];

  /**
   * Normalize user-supplied seed input.
   * Numeric seeds 1..2147483647 use classic Microsoft FreeCell numbering.
   * Arbitrary strings are trimmed and hashed deterministically.
   */
  function normalizeSeed(raw) {
    if (raw === undefined || raw === null) {
      return String(randomSeedNumber());
    }
    const str = String(raw).trim().replace(/^#/, '');
    if (!str) {
      return String(randomSeedNumber());
    }
    if (/^\d+$/.test(str)) {
      const n = parseInt(str, 10);
      if (n >= 1 && n <= 2147483647) {
        return String(n);
      }
    }
    return str.slice(0, 32);
  }

  function randomSeedNumber() {
    if (global.crypto && global.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      global.crypto.getRandomValues(buf);
      return (buf[0] % 999999) + 1;
    }
    return Math.floor(Math.random() * 999999) + 1;
  }

  function hashStringToUint32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createMulberry32(seedInt) {
    let a = seedInt >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) & 0x7fffffff;
    };
  }

  /**
   * Classic Microsoft FreeCell LCG deal for integer seeds 1..2147483647.
   * Non-numeric string seeds use FNV-1a + Mulberry32.
   */
  function dealCardsForSeed(rawSeed) {
    const seed = normalizeSeed(rawSeed);
    const isNumeric = /^\d+$/.test(seed);
    const numSeed = isNumeric ? parseInt(seed, 10) : null;

    let nextRand;
    if (isNumeric && numSeed >= 1 && numSeed <= 2147483647) {
      let state = numSeed | 0;
      nextRand = function () {
        state = (Math.imul(state, 214013) + 2531011) | 0;
        return (state >>> 16) & 0x7fff;
      };
    } else {
      nextRand = createMulberry32(hashStringToUint32(seed));
    }

    const deck = [];
    for (let rank = 1; rank <= 13; rank++) {
      for (let s = 0; s < 4; s++) {
        const suit = SUITS_MS_ORDER[s];
        deck.push({
          id: rank + suit,
          rank: rank,
          suit: suit,
          color: suit === 'H' || suit === 'D' ? 'red' : 'black'
        });
      }
    }

    const tableau = [[], [], [], [], [], [], [], []];
    let i = 0;
    while (deck.length > 0) {
      const idx = nextRand() % deck.length;
      const card = deck[idx];
      deck[idx] = deck[deck.length - 1];
      deck.pop();
      tableau[i % 8].push(card);
      i++;
    }

    return { seed: seed, tableau: tableau };
  }

  global.FreeCellRNG = {
    normalizeSeed: normalizeSeed,
    randomSeedNumber: randomSeedNumber,
    dealCardsForSeed: dealCardsForSeed
  };
})(window);
