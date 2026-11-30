(function (global) {
  'use strict';

  const KEYS = {
    SETTINGS: 'freecell_minimal_settings_v2',
    SAVED_SEEDS: 'freecell_minimal_saved_seeds_v1',
    LEADERBOARD: 'freecell_minimal_leaderboard_v1',
    STATS: 'freecell_minimal_stats_v1',
    ACTIVE_GAME: 'freecell_minimal_active_game_v1'
  };

  const DEFAULT_SETTINGS = {
    theme: 'linen',
    cardFace: 'minimal',
    cardBack: 'geometric',
    fourColor: false,
    cardRadius: 'soft',
    safeAutoMove: true,
    tapAutoMove: true,
    sound: true,
    haptics: true
  };

  const DEFAULT_STATS = {
    gamesStarted: 0,
    gamesWon: 0,
    currentStreak: 0,
    bestStreak: 0
  };

  function safeRead(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getSettings() {
    const saved = safeRead(KEYS.SETTINGS, null);
    return { ...DEFAULT_SETTINGS, ...(saved || {}) };
  }

  function saveSettings(partial) {
    const next = { ...getSettings(), ...partial };
    safeWrite(KEYS.SETTINGS, next);
    return next;
  }

  function getSavedSeeds() {
    const list = safeRead(KEYS.SAVED_SEEDS, []);
    return Array.isArray(list) ? list : [];
  }

  function isSeedSaved(seed) {
    const target = String(seed);
    return getSavedSeeds().some((item) => String(item.seed) === target);
  }

  function saveSeed(seed, note) {
    const target = String(seed);
    const list = getSavedSeeds();
    const existing = list.find((item) => String(item.seed) === target);
    const now = Date.now();
    if (existing) {
      if (typeof note === 'string') existing.note = note.trim().slice(0, 60);
      existing.savedAt = existing.savedAt || now;
      safeWrite(KEYS.SAVED_SEEDS, list);
      return list;
    }
    const entry = {
      seed: target,
      note: typeof note === 'string' ? note.trim().slice(0, 60) : '',
      savedAt: now,
      lastPlayedAt: now,
      playCount: 1,
      winCount: 0,
      bestTimeMs: null,
      bestMoves: null
    };
    list.unshift(entry);
    safeWrite(KEYS.SAVED_SEEDS, list);
    return list;
  }

  function updateSavedSeedNote(seed, note) {
    const target = String(seed);
    const list = getSavedSeeds();
    const existing = list.find((item) => String(item.seed) === target);
    if (existing) {
      existing.note = String(note || '').trim().slice(0, 60);
      safeWrite(KEYS.SAVED_SEEDS, list);
    }
    return list;
  }

  function recordSeedPlay(seed) {
    const target = String(seed);
    const list = getSavedSeeds();
    const existing = list.find((item) => String(item.seed) === target);
    if (existing) {
      existing.lastPlayedAt = Date.now();
      existing.playCount = (existing.playCount || 0) + 1;
      safeWrite(KEYS.SAVED_SEEDS, list);
    }
  }

  function recordSeedWin(seed, durationMs, moves) {
    const target = String(seed);
    const list = getSavedSeeds();
    const existing = list.find((item) => String(item.seed) === target);
    if (existing) {
      existing.lastPlayedAt = Date.now();
      existing.winCount = (existing.winCount || 0) + 1;
      if (existing.bestTimeMs === null || durationMs < existing.bestTimeMs) {
        existing.bestTimeMs = durationMs;
      }
      if (existing.bestMoves === null || moves < existing.bestMoves) {
        existing.bestMoves = moves;
      }
      safeWrite(KEYS.SAVED_SEEDS, list);
    }
  }

  function removeSavedSeed(seed) {
    const target = String(seed);
    const list = getSavedSeeds().filter((item) => String(item.seed) !== target);
    safeWrite(KEYS.SAVED_SEEDS, list);
    return list;
  }

  function getLeaderboard() {
    const list = safeRead(KEYS.LEADERBOARD, []);
    return Array.isArray(list) ? list : [];
  }

  function addLeaderboardEntry(entry) {
    const list = getLeaderboard();
    const record = {
      id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      seed: String(entry.seed),
      durationMs: Math.max(0, Math.round(entry.durationMs || 0)),
      moves: Math.max(0, Math.round(entry.moves || 0)),
      undoCount: Math.max(0, Math.round(entry.undoCount || 0)),
      playedAt: entry.playedAt || Date.now(),
      theme: entry.theme || 'linen'
    };
    list.unshift(record);
    if (list.length > 500) list.length = 500;
    safeWrite(KEYS.LEADERBOARD, list);
    return record;
  }

  function clearLeaderboard() {
    safeWrite(KEYS.LEADERBOARD, []);
    return [];
  }

  function getStats() {
    return { ...DEFAULT_STATS, ...(safeRead(KEYS.STATS, null) || {}) };
  }

  function recordGameStarted() {
    const stats = getStats();
    stats.gamesStarted += 1;
    safeWrite(KEYS.STATS, stats);
    return stats;
  }

  function recordGameLostOrAbandoned(hadMoves) {
    if (!hadMoves) return getStats();
    const stats = getStats();
    stats.currentStreak = 0;
    safeWrite(KEYS.STATS, stats);
    return stats;
  }

  function recordGameWon() {
    const stats = getStats();
    stats.gamesWon += 1;
    stats.currentStreak += 1;
    if (stats.currentStreak > stats.bestStreak) {
      stats.bestStreak = stats.currentStreak;
    }
    safeWrite(KEYS.STATS, stats);
    return stats;
  }

  function resetStats() {
    safeWrite(KEYS.STATS, { ...DEFAULT_STATS });
    return { ...DEFAULT_STATS };
  }

  function saveActiveGame(payload) {
    if (!payload) {
      try {
        global.localStorage.removeItem(KEYS.ACTIVE_GAME);
      } catch (e) {}
      return;
    }
    safeWrite(KEYS.ACTIVE_GAME, payload);
  }

  function loadActiveGame() {
    return safeRead(KEYS.ACTIVE_GAME, null);
  }

  global.FreeCellStorage = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    getSettings: getSettings,
    saveSettings: saveSettings,
    getSavedSeeds: getSavedSeeds,
    isSeedSaved: isSeedSaved,
    saveSeed: saveSeed,
    updateSavedSeedNote: updateSavedSeedNote,
    recordSeedPlay: recordSeedPlay,
    recordSeedWin: recordSeedWin,
    removeSavedSeed: removeSavedSeed,
    getLeaderboard: getLeaderboard,
    addLeaderboardEntry: addLeaderboardEntry,
    clearLeaderboard: clearLeaderboard,
    getStats: getStats,
    recordGameStarted: recordGameStarted,
    recordGameLostOrAbandoned: recordGameLostOrAbandoned,
    recordGameWon: recordGameWon,
    resetStats: resetStats,
    saveActiveGame: saveActiveGame,
    loadActiveGame: loadActiveGame
  };
})(window);
