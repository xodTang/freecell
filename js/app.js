(function (global) {
  'use strict';

  const Engine = global.FreeCellEngine;
  const RNG = global.FreeCellRNG;
  const Storage = global.FreeCellStorage;
  const Feedback = global.FreeCellFeedback;

  const SUIT_SVG_PATHS = {
    S: '<path fill="currentColor" d="M12 2C9.2 6.2 4 9.5 4 14a4.5 4.5 0 0 0 7.1 3.6c-.2 1.5-.9 3-2.1 4.4h6c-1.2-1.4-1.9-2.9-2.1-4.4A4.5 4.5 0 0 0 20 14c0-4.5-5.2-7.8-8-12z"/>',
    H: '<path fill="currentColor" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
    C: '<path fill="currentColor" d="M12 2.5a4.2 4.2 0 0 0-3.4 6.7A4.2 4.2 0 0 0 3.5 13a4.2 4.2 0 0 0 4.2 4.2c1.2 0 2.3-.5 3.1-1.3-.3 1.7-1 3.4-2.3 5.1h7c-1.3-1.7-2-3.4-2.3-5.1.8.8 1.9 1.3 3.1 1.3a4.2 4.2 0 0 0 4.2-4.2 4.2 4.2 0 0 0-5.1-3.8A4.2 4.2 0 0 0 12 2.5z"/>',
    D: '<path fill="currentColor" d="M12 2L20 12L12 22L4 12Z"/>'
  };

  const THEME_META_COLORS = {
    linen: '#f4f1ea',
    sage: '#e6ece7',
    emerald: '#1b4335',
    slate: '#0e1014',
    navy: '#162033'
  };

  let settings = Storage.getSettings();
  let state = null;
  let undoStack = [];
  let selectedSource = null;
  let activeHint = null;
  let isAnimatingCascade = false;
  let hasRecordedWin = false;
  let hasRecordedStart = false;
  let leaderboardSort = 'recent';

  // Timer state
  let timerStarted = false;
  let elapsedMs = 0;
  let lastTickTs = null;
  let timerIntervalId = null;
  let pausedByVisibilityOrModal = false;

  // Drag state
  let dragCtx = null;
  let toastTimeout = null;
  let victoryAnimFrame = null;

  // DOM Elements
  const dom = {
    hudSeedValue: document.getElementById('hudSeedValue'),
    btnSeedModal: document.getElementById('btnSeedModal'),
    btnBookmarkSeed: document.getElementById('btnBookmarkSeed'),
    hudMoves: document.getElementById('hudMoves'),
    hudTime: document.getElementById('hudTime'),
    board: document.getElementById('board'),
    tableau: document.getElementById('tableau'),
    dragLayer: document.getElementById('dragLayer'),
    autocompleteBar: document.getElementById('autocompleteBar'),
    btnAutoComplete: document.getElementById('btnAutoComplete'),
    btnUndo: document.getElementById('btnUndo'),
    btnHint: document.getElementById('btnHint'),
    btnNewMenu: document.getElementById('btnNewMenu'),
    btnLeaderboard: document.getElementById('btnLeaderboard'),
    btnSettings: document.getElementById('btnSettings'),
    toast: document.getElementById('toast'),
    victoryCanvas: document.getElementById('victoryCanvas'),
    metaThemeColor: document.getElementById('metaThemeColor'),

    // Modals
    modalGame: document.getElementById('modalGame'),
    modalLeaderboard: document.getElementById('modalLeaderboard'),
    modalSettings: document.getElementById('modalSettings'),
    modalVictory: document.getElementById('modalVictory'),
    modalDeadlock: document.getElementById('modalDeadlock'),

    // Game & Seeds Modal
    btnRandomDeal: document.getElementById('btnRandomDeal'),
    btnRestartSeed: document.getElementById('btnRestartSeed'),
    inputSeedNote: document.getElementById('inputSeedNote'),
    btnSaveSeedWithNote: document.getElementById('btnSaveSeedWithNote'),
    btnCopySeed: document.getElementById('btnCopySeed'),
    inputCustomSeed: document.getElementById('inputCustomSeed'),
    btnPlayCustomSeed: document.getElementById('btnPlayCustomSeed'),
    savedSeedsCount: document.getElementById('savedSeedsCount'),
    savedSeedsList: document.getElementById('savedSeedsList'),

    // Leaderboard Modal
    statsSummary: document.getElementById('statsSummary'),
    leaderboardSortTabs: document.getElementById('leaderboardSortTabs'),
    leaderboardList: document.getElementById('leaderboardList'),
    btnClearLeaderboard: document.getElementById('btnClearLeaderboard'),

    // Settings Modal
    themeGrid: document.getElementById('themeGrid'),
    cardFaceGroup: document.getElementById('cardFaceGroup'),
    cardRadiusGroup: document.getElementById('cardRadiusGroup'),
    cardBackGroup: document.getElementById('cardBackGroup'),
    optFourColor: document.getElementById('optFourColor'),
    optTapAutoMove: document.getElementById('optTapAutoMove'),
    optSafeAutoMove: document.getElementById('optSafeAutoMove'),
    optSound: document.getElementById('optSound'),
    optHaptics: document.getElementById('optHaptics'),

    // Victory Modal
    winSeedText: document.getElementById('winSeedText'),
    winTimeText: document.getElementById('winTimeText'),
    winMovesText: document.getElementById('winMovesText'),
    winStreakText: document.getElementById('winStreakText'),
    btnWinNewGame: document.getElementById('btnWinNewGame'),
    btnWinLeaderboard: document.getElementById('btnWinLeaderboard'),

    // Deadlock Modal
    btnDeadlockUndo: document.getElementById('btnDeadlockUndo'),
    btnDeadlockSave: document.getElementById('btnDeadlockSave'),
    btnDeadlockRestart: document.getElementById('btnDeadlockRestart'),
    btnDeadlockNew: document.getElementById('btnDeadlockNew')
  };

  /* ============================================================
     Utilities & Formatting
     ============================================================ */
  function formatDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function formatDateTime(ts) {
    const d = new Date(ts);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
  }

  function formatSeedDisplay(seed) {
    return /^\d+$/.test(String(seed)) ? `#${seed}` : String(seed);
  }

  function showToast(msg) {
    if (!msg) return;
    dom.toast.textContent = msg;
    dom.toast.classList.add('is-visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      dom.toast.classList.remove('is-visible');
    }, 2000);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ============================================================
     Theme & Settings Application
     ============================================================ */
  function applySettingsToDOM() {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    root.setAttribute('data-card-face', settings.cardFace);
    root.setAttribute('data-card-radius', settings.cardRadius);
    root.setAttribute('data-four-color', String(Boolean(settings.fourColor)));
    if (dom.metaThemeColor) {
      dom.metaThemeColor.setAttribute('content', THEME_META_COLORS[settings.theme] || '#f4f1ea');
    }

    // Sync controls inside Settings modal
    dom.themeGrid.querySelectorAll('[data-theme-val]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.themeVal === settings.theme);
    });
    dom.cardFaceGroup.querySelectorAll('[data-face-val]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.faceVal === settings.cardFace);
    });
    dom.cardRadiusGroup.querySelectorAll('[data-radius-val]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.radiusVal === settings.cardRadius);
    });
    dom.cardBackGroup.querySelectorAll('[data-back-val]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.backVal === settings.cardBack);
    });

    dom.optFourColor.checked = Boolean(settings.fourColor);
    dom.optTapAutoMove.checked = Boolean(settings.tapAutoMove);
    dom.optSafeAutoMove.checked = Boolean(settings.safeAutoMove);
    dom.optSound.checked = Boolean(settings.sound);
    dom.optHaptics.checked = Boolean(settings.haptics);
  }

  function updateSettings(partial) {
    settings = Storage.saveSettings(partial);
    applySettingsToDOM();
  }

  /* ============================================================
     Timer & Autosave
     ============================================================ */
  function syncTimerDisplay() {
    dom.hudTime.textContent = formatDuration(elapsedMs);
  }

  function startTimerIfNeeded() {
    if (hasRecordedWin) return;
    if (!timerStarted) {
      timerStarted = true;
      lastTickTs = performance.now();
    }
    if (!hasRecordedStart) {
      hasRecordedStart = true;
      Storage.recordGameStarted();
      Storage.recordSeedPlay(state.seed);
    }
    ensureTimerLoop();
  }

  function ensureTimerLoop() {
    if (timerIntervalId !== null) return;
    if (!timerStarted || hasRecordedWin) return;
    lastTickTs = performance.now();
    timerIntervalId = setInterval(() => {
      if (!timerStarted || hasRecordedWin || pausedByVisibilityOrModal) {
        lastTickTs = performance.now();
        return;
      }
      const now = performance.now();
      elapsedMs += Math.max(0, now - lastTickTs);
      lastTickTs = now;
      syncTimerDisplay();
    }, 250);
  }

  function pauseTimer() {
    if (timerStarted && lastTickTs !== null && !pausedByVisibilityOrModal && !hasRecordedWin) {
      const now = performance.now();
      elapsedMs += Math.max(0, now - lastTickTs);
    }
    lastTickTs = performance.now();
    pausedByVisibilityOrModal = true;
  }

  function resumeTimer() {
    pausedByVisibilityOrModal = false;
    lastTickTs = performance.now();
    if (timerStarted && !hasRecordedWin) {
      ensureTimerLoop();
    }
  }

  function stopTimer() {
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
    if (timerStarted && lastTickTs !== null && !pausedByVisibilityOrModal) {
      elapsedMs += Math.max(0, performance.now() - lastTickTs);
    }
    lastTickTs = null;
    syncTimerDisplay();
  }

  function persistActiveGame() {
    if (!state) return;
    if (hasRecordedWin) {
      Storage.saveActiveGame(null);
      return;
    }
    Storage.saveActiveGame({
      state: state,
      undoStack: undoStack.slice(-150),
      elapsedMs: elapsedMs,
      timerStarted: timerStarted,
      hasRecordedStart: hasRecordedStart
    });
  }

  /* ============================================================
     Game Lifecycle
     ============================================================ */
  function startNewGame(rawSeed, options) {
    const opts = options || {};
    stopVictoryCelebration();
    closeAllModals();

    if (state && !hasRecordedWin && state.moves > 0 && !opts.skipAbandonRecord) {
      Storage.recordGameLostOrAbandoned(true);
    }

    state = Engine.createGame(rawSeed);
    undoStack = [];
    selectedSource = null;
    activeHint = null;
    isAnimatingCascade = false;
    hasRecordedWin = false;
    hasRecordedStart = false;
    timerStarted = false;
    elapsedMs = 0;
    lastTickTs = null;
    pausedByVisibilityOrModal = false;
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }

    syncTimerDisplay();
    renderBoard(false);
    persistActiveGame();
  }

  function restoreOrStartGame() {
    const saved = Storage.loadActiveGame();
    if (saved && saved.state && saved.state.tableau && saved.state.foundations) {
      state = saved.state;
      undoStack = Array.isArray(saved.undoStack) ? saved.undoStack : [];
      elapsedMs = Number(saved.elapsedMs) || 0;
      timerStarted = Boolean(saved.timerStarted);
      hasRecordedStart = Boolean(saved.hasRecordedStart);
      hasRecordedWin = Engine.isWon(state);
      syncTimerDisplay();
      renderBoard(false);
      if (timerStarted && !hasRecordedWin) {
        ensureTimerLoop();
      }
      return;
    }
    startNewGame(null, { skipAbandonRecord: true });
  }

  /* ============================================================
     Card Rendering & FLIP Animation
     ============================================================ */
  function createCardElement(card, sourceMeta) {
    const el = document.createElement('div');
    el.className = 'card';
    el.dataset.cardId = card.id;
    el.dataset.suit = card.suit;
    el.dataset.rank = String(card.rank);
    el.dataset.zone = sourceMeta.zone;
    if (sourceMeta.index !== undefined) el.dataset.index = String(sourceMeta.index);
    if (sourceMeta.cardIndex !== undefined) el.dataset.cardIndex = String(sourceMeta.cardIndex);
    if (sourceMeta.suit !== undefined) el.dataset.slotSuit = sourceMeta.suit;

    const rankLabel = Engine.RANK_LABELS[card.rank];
    const courtLabel = card.rank >= 11 ? rankLabel : '';
    const suitSvg = SUIT_SVG_PATHS[card.suit];

    el.innerHTML =
      `<div class="card__header">` +
      `<span class="card__rank">${rankLabel}</span>` +
      `<svg class="card__suit-mini" viewBox="0 0 24 24" aria-hidden="true">${suitSvg}</svg>` +
      `</div>` +
      `<div class="card__center" data-court="${courtLabel}">` +
      `<svg class="card__suit-main" viewBox="0 0 24 24" aria-hidden="true">${suitSvg}</svg>` +
      `</div>`;

    return el;
  }

  function captureCardPositions() {
    const rects = new Map();
    dom.board.querySelectorAll('.card[data-card-id]').forEach((el) => {
      rects.set(el.dataset.cardId, el.getBoundingClientRect());
    });
    return rects;
  }

  function playFlipAnimations(prevRects) {
    if (!prevRects || prevRects.size === 0) return;
    const elements = dom.board.querySelectorAll('.card[data-card-id]');
    const animated = [];

    elements.forEach((el) => {
      const prev = prevRects.get(el.dataset.cardId);
      if (!prev) return;
      const next = el.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

      const baseZ = Number(el.dataset.baseZ || 1);
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      el.style.zIndex = String(120 + baseZ);
      animated.push(el);
    });

    if (animated.length === 0) return;

    // Force style flush before animating to destination
    dom.board.getBoundingClientRect();

    requestAnimationFrame(() => {
      animated.forEach((el) => {
        const restoreZ = () => {
          el.style.transition = '';
          el.style.zIndex = el.dataset.baseZ || '';
        };
        el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = '';
        el.addEventListener('transitionend', restoreZ, { once: true });
        el.addEventListener('transitioncancel', restoreZ, { once: true });
      });
    });
  }

  function layoutColumnOffsets() {
    const columns = dom.tableau.querySelectorAll('.column');
    const colSample = columns[0];
    if (!colSample) return;
    const colWidth = colSample.clientWidth;
    const cardHeight = colWidth * 1.4;
    const availableHeight = dom.tableau.clientHeight - 4;
    const idealOffset = Math.max(18, Math.min(30, Math.round(cardHeight * 0.31)));

    columns.forEach((colEl, colIdx) => {
      const colData = state.tableau[colIdx];
      const count = colData.length;
      const cards = colEl.querySelectorAll('.card');
      if (count <= 1) {
        colEl.dataset.cardOffset = String(idealOffset);
        cards.forEach((cardEl) => {
          cardEl.style.top = '0px';
          cardEl.dataset.baseZ = '1';
          cardEl.style.zIndex = '1';
        });
        return;
      }
      const maxSpace = Math.max(12, availableHeight - cardHeight);
      const step = Math.min(idealOffset, maxSpace / (count - 1));
      colEl.dataset.cardOffset = String(step);

      cards.forEach((cardEl, idx) => {
        const z = String(idx + 1);
        cardEl.style.top = `${Math.round(idx * step)}px`;
        cardEl.dataset.baseZ = z;
        cardEl.style.zIndex = z;
      });
    });
  }

  function renderBoard(animate) {
    const prevRects = animate ? captureCardPositions() : null;

    // HUD updates
    dom.hudSeedValue.textContent = formatSeedDisplay(state.seed);
    dom.hudMoves.textContent = String(state.moves);
    dom.btnUndo.disabled = undoStack.length === 0 || isAnimatingCascade;
    dom.btnHint.disabled = isAnimatingCascade || hasRecordedWin;

    const saved = Storage.isSeedSaved(state.seed);
    dom.btnBookmarkSeed.classList.toggle('is-saved', saved);
    const svg = dom.btnBookmarkSeed.querySelector('svg');
    if (svg) {
      svg.setAttribute('fill', saved ? 'currentColor' : 'none');
    }

    // FreeCells
    const freecellSlots = dom.board.querySelectorAll('.slot--freecell');
    freecellSlots.forEach((slotEl, idx) => {
      slotEl.innerHTML = '';
      slotEl.classList.remove('is-hint-target', 'is-drop-target');
      const card = state.freecells[idx];
      if (card) {
        const cardEl = createCardElement(card, { zone: 'freecell', index: idx });
        if (selectedSource && selectedSource.zone === 'freecell' && selectedSource.index === idx) {
          cardEl.classList.add('card--selected');
        }
        if (activeHint && activeHint.source.zone === 'freecell' && activeHint.source.index === idx) {
          cardEl.classList.add('card--hint');
        }
        slotEl.appendChild(cardEl);
      }
      if (activeHint && activeHint.dest.zone === 'freecell' && activeHint.dest.index === idx) {
        slotEl.classList.add('is-hint-target');
      }
    });

    // Foundations
    const foundationSlots = dom.board.querySelectorAll('.slot--foundation');
    foundationSlots.forEach((slotEl) => {
      const suit = slotEl.dataset.suit;
      slotEl.innerHTML = '';
      slotEl.classList.remove('is-hint-target', 'is-drop-target');
      const pile = state.foundations[suit];
      if (pile.length > 0) {
        const topCard = pile[pile.length - 1];
        const cardEl = createCardElement(topCard, { zone: 'foundation', suit: suit });
        if (selectedSource && selectedSource.zone === 'foundation' && selectedSource.suit === suit) {
          cardEl.classList.add('card--selected');
        }
        slotEl.appendChild(cardEl);
      }
      if (activeHint && activeHint.dest.zone === 'foundation' && activeHint.dest.suit === suit) {
        slotEl.classList.add('is-hint-target');
      }
    });

    // Tableau
    const colEls = dom.tableau.querySelectorAll('.column');
    colEls.forEach((colEl, colIdx) => {
      colEl.classList.remove('is-hint-target', 'is-drop-target');
      colEl.querySelectorAll('.card').forEach((n) => n.remove());

      const colCards = state.tableau[colIdx];
      colCards.forEach((card, cardIdx) => {
        const cardEl = createCardElement(card, {
          zone: 'tableau',
          index: colIdx,
          cardIndex: cardIdx
        });

        if (
          selectedSource &&
          selectedSource.zone === 'tableau' &&
          selectedSource.index === colIdx &&
          cardIdx >= selectedSource.cardIndex
        ) {
          cardEl.classList.add('card--selected');
        }

        if (
          activeHint &&
          activeHint.source.zone === 'tableau' &&
          activeHint.source.index === colIdx &&
          cardIdx >= activeHint.source.cardIndex
        ) {
          cardEl.classList.add('card--hint');
        }

        colEl.appendChild(cardEl);
      });

      if (activeHint && activeHint.dest.zone === 'tableau' && activeHint.dest.index === colIdx) {
        colEl.classList.add('is-hint-target');
      }
    });

    layoutColumnOffsets();

    if (animate) {
      playFlipAnimations(prevRects);
    }

    // Auto-complete pill visibility
    const showAuto = !isAnimatingCascade && !hasRecordedWin && Engine.canAutoComplete(state);
    dom.autocompleteBar.classList.toggle('is-visible', showAuto);
  }

  /* ============================================================
     Move Execution, Auto-Move, Undo & Win Handling
     ============================================================ */
  function commitMove(source, dest, options) {
    const opts = options || {};
    const result = Engine.applyMove(state, source, dest);
    if (!result.ok) {
      return result;
    }

    if (!opts.isCascade) {
      undoStack.push(Engine.cloneState(state));
      if (undoStack.length > 200) undoStack.shift();
    }

    startTimerIfNeeded();
    state = result.state;
    selectedSource = null;
    activeHint = null;

    if (dest.zone === 'foundation') {
      Feedback.foundation(settings, result.movedCards[0].rank);
    } else {
      Feedback.place(settings);
    }

    renderBoard(true);
    persistActiveGame();

    if (Engine.isWon(state)) {
      handleWin();
      return result;
    }

    if (settings.safeAutoMove && !opts.skipSafeAuto) {
      scheduleSafeAutoMove();
    } else if (!isAnimatingCascade && !Engine.hasAnyLegalMove(state)) {
      setTimeout(() => {
        if (!Engine.hasAnyLegalMove(state) && !Engine.isWon(state)) {
          openModal('modalDeadlock');
        }
      }, 280);
    }

    return result;
  }

  function scheduleSafeAutoMove() {
    if (isAnimatingCascade || hasRecordedWin) return;
    const nextAuto = Engine.findNextSafeAutoMove(state);
    if (!nextAuto) {
      if (!Engine.hasAnyLegalMove(state)) {
        setTimeout(() => {
          if (!Engine.hasAnyLegalMove(state) && !Engine.isWon(state)) {
            openModal('modalDeadlock');
          }
        }, 280);
      }
      return;
    }
    isAnimatingCascade = true;
    dom.btnUndo.disabled = true;
    setTimeout(() => {
      if (hasRecordedWin) {
        isAnimatingCascade = false;
        return;
      }
      const res = Engine.applyMove(state, nextAuto.source, nextAuto.dest);
      if (res.ok) {
        state = res.state;
        Feedback.foundation(settings, nextAuto.card.rank);
        renderBoard(true);
        persistActiveGame();
        if (Engine.isWon(state)) {
          isAnimatingCascade = false;
          handleWin();
          return;
        }
      }
      isAnimatingCascade = false;
      scheduleSafeAutoMove();
    }, 105);
  }

  function runAutoComplete() {
    if (isAnimatingCascade || hasRecordedWin) return;
    if (!Engine.canAutoComplete(state)) return;

    undoStack.push(Engine.cloneState(state));
    startTimerIfNeeded();
    isAnimatingCascade = true;
    selectedSource = null;
    activeHint = null;
    dom.autocompleteBar.classList.remove('is-visible');

    function step() {
      const next = Engine.findNextFoundationMove(state);
      if (!next) {
        isAnimatingCascade = false;
        renderBoard(false);
        if (Engine.isWon(state)) handleWin();
        return;
      }
      const res = Engine.applyMove(state, next.source, next.dest);
      if (res.ok) {
        state = res.state;
        Feedback.foundation(settings, next.card.rank);
        renderBoard(true);
      }
      if (Engine.isWon(state)) {
        isAnimatingCascade = false;
        persistActiveGame();
        handleWin();
        return;
      }
      setTimeout(step, 70);
    }

    step();
  }

  function performUndo() {
    if (undoStack.length === 0 || isAnimatingCascade) return;
    const prev = undoStack.pop();
    const nextUndoCount = (state.undoCount || 0) + 1;
    state = prev;
    state.undoCount = nextUndoCount;
    selectedSource = null;
    activeHint = null;
    Feedback.undo(settings);
    renderBoard(true);
    persistActiveGame();
  }

  function handleWin() {
    if (hasRecordedWin) return;
    hasRecordedWin = true;
    stopTimer();
    Storage.saveActiveGame(null);

    const stats = Storage.recordGameWon();
    Storage.recordSeedWin(state.seed, elapsedMs, state.moves);
    Storage.addLeaderboardEntry({
      seed: state.seed,
      durationMs: elapsedMs,
      moves: state.moves,
      undoCount: state.undoCount || 0,
      playedAt: Date.now(),
      theme: settings.theme
    });

    Feedback.win(settings);
    startVictoryCelebration();

    dom.winSeedText.textContent = formatSeedDisplay(state.seed);
    dom.winTimeText.textContent = formatDuration(elapsedMs);
    dom.winMovesText.textContent = String(state.moves);
    dom.winStreakText.textContent = String(stats.currentStreak);

    setTimeout(() => {
      openModal('modalVictory');
    }, 350);
  }

  /* ============================================================
     Touch / Pointer Drag & Tap Interaction
     ============================================================ */
  function getSourceFromCardElement(cardEl) {
    const zone = cardEl.dataset.zone;
    if (zone === 'freecell') {
      return { zone: 'freecell', index: Number(cardEl.dataset.index) };
    }
    if (zone === 'foundation') {
      return { zone: 'foundation', suit: cardEl.dataset.slotSuit };
    }
    if (zone === 'tableau') {
      return {
        zone: 'tableau',
        index: Number(cardEl.dataset.index),
        cardIndex: Number(cardEl.dataset.cardIndex)
      };
    }
    return null;
  }

  function findDropDestinationAtPoint(clientX, clientY, source) {
    // Gather all potential drop containers and pick the closest overlapping valid one
    const candidates = [];

    dom.board.querySelectorAll('.slot--freecell').forEach((el) => {
      const idx = Number(el.dataset.index);
      candidates.push({ el: el, dest: { zone: 'freecell', index: idx } });
    });

    dom.board.querySelectorAll('.slot--foundation').forEach((el) => {
      const suit = el.dataset.suit;
      candidates.push({ el: el, dest: { zone: 'foundation', suit: suit } });
    });

    dom.tableau.querySelectorAll('.column').forEach((el) => {
      const idx = Number(el.dataset.index);
      candidates.push({ el: el, dest: { zone: 'tableau', index: idx } });
    });

    let bestDest = null;
    let bestEl = null;
    let bestDist = Infinity;

    candidates.forEach((cand) => {
      const rect = cand.el.getBoundingClientRect();
      const pad = 12;
      if (
        clientX >= rect.left - pad &&
        clientX <= rect.right + pad &&
        clientY >= rect.top - pad &&
        clientY <= rect.bottom + pad
      ) {
        if (!Engine.validateMove(state, source, cand.dest).ok) return;
        const cx = rect.left + rect.width / 2;
        const cy =
          cand.dest.zone === 'tableau'
            ? rect.top + Math.min(rect.height / 2, 120)
            : rect.top + rect.height / 2;
        const dist = Math.hypot(clientX - cx, clientY - cy);
        if (dist < bestDist) {
          bestDist = dist;
          bestDest = cand.dest;
          bestEl = cand.el;
        }
      }
    });

    return { dest: bestDest, el: bestEl };
  }

  function clearDropHighlights() {
    dom.board.querySelectorAll('.is-drop-target').forEach((el) => {
      el.classList.remove('is-drop-target');
    });
  }

  function triggerInvalidFeedback(cardEl, reason, extra) {
    Feedback.invalid(settings);
    if (cardEl) {
      cardEl.classList.remove('card--invalid-shake');
      void cardEl.offsetWidth;
      cardEl.classList.add('card--invalid-shake');
    }
    if (reason === 'capacity' && extra) {
      showToast(`빈 칸 부족: 최대 ${extra.maxMovable}장까지 이동 가능`);
    }
  }

  function handleCardTap(cardEl, source) {
    if (isAnimatingCascade || hasRecordedWin) return;
    activeHint = null;

    // 1. If user already has a selected card/stack, try moving it onto tapped target
    if (selectedSource) {
      const isSameSource =
        selectedSource.zone === source.zone &&
        selectedSource.index === source.index &&
        selectedSource.cardIndex === source.cardIndex &&
        selectedSource.suit === source.suit;

      if (isSameSource) {
        selectedSource = null;
        renderBoard(false);
        return;
      }

      let dest = null;
      if (source.zone === 'tableau') dest = { zone: 'tableau', index: source.index };
      else if (source.zone === 'freecell') dest = { zone: 'freecell', index: source.index };
      else if (source.zone === 'foundation') dest = { zone: 'foundation', suit: source.suit };

      if (dest) {
        const check = Engine.validateMove(state, selectedSource, dest);
        if (check.ok) {
          commitMove(selectedSource, dest);
          return;
        }
      }
    }

    // 2. Check if tapped card/sub-stack is itself movable
    const moving = Engine.getMovingCards(state, source);
    if (moving.length === 0) {
      selectedSource = null;
      renderBoard(false);
      triggerInvalidFeedback(cardEl);
      return;
    }

    if (settings.tapAutoMove) {
      const bestDest = Engine.findBestTapMove(state, source);
      if (bestDest) {
        commitMove(source, bestDest);
        return;
      }
      // Check if blocked by capacity
      for (let colIdx = 0; colIdx < 8; colIdx++) {
        if (source.zone === 'tableau' && source.index === colIdx) continue;
        const chk = Engine.validateMove(state, source, { zone: 'tableau', index: colIdx });
        if (!chk.ok && chk.reason === 'capacity') {
          triggerInvalidFeedback(cardEl, 'capacity', chk);
          return;
        }
      }
      triggerInvalidFeedback(cardEl);
      return;
    }

    // Two-tap selection mode
    selectedSource = source;
    Feedback.pick(settings);
    renderBoard(false);
  }

  function onBoardPointerDown(e) {
    if (isAnimatingCascade || hasRecordedWin) return;
    if (e.button !== undefined && e.button !== 0) return;

    const cardEl = e.target.closest('.card');
    if (!cardEl) {
      // Tapped an empty slot or empty column while a card is selected
      if (selectedSource) {
        const slotEl = e.target.closest('.slot, .column');
        if (slotEl) {
          let dest = null;
          if (slotEl.dataset.zone === 'freecell') {
            dest = { zone: 'freecell', index: Number(slotEl.dataset.index) };
          } else if (slotEl.dataset.zone === 'foundation') {
            dest = { zone: 'foundation', suit: slotEl.dataset.suit };
          } else if (slotEl.dataset.zone === 'tableau') {
            dest = { zone: 'tableau', index: Number(slotEl.dataset.index) };
          }
          if (dest) {
            const res = commitMove(selectedSource, dest);
            if (!res.ok) {
              if (res.check && res.check.reason === 'capacity') {
                triggerInvalidFeedback(null, 'capacity', res.check);
              } else {
                selectedSource = null;
                renderBoard(false);
              }
            }
            return;
          }
        }
        selectedSource = null;
        renderBoard(false);
      }
      return;
    }

    const source = getSourceFromCardElement(cardEl);
    if (!source) return;

    const movingCards = Engine.getMovingCards(state, source);
    const rect = cardEl.getBoundingClientRect();

    dragCtx = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      cardEl: cardEl,
      source: source,
      movingCards: movingCards,
      isDragging: false,
      dragStackEl: null,
      originalEls: [],
      lastDropEl: null
    };

    try {
      cardEl.setPointerCapture(e.pointerId);
    } catch (err) {}
  }

  function startDragVisual() {
    if (!dragCtx || dragCtx.movingCards.length === 0) return;
    dragCtx.isDragging = true;
    selectedSource = null;
    activeHint = null;
    Feedback.pick(settings);

    const baseRect = dragCtx.cardEl.getBoundingClientRect();
    const stackEl = document.createElement('div');
    stackEl.className = 'drag-stack';
    stackEl.style.width = `${baseRect.width}px`;

    let step = 24;
    if (dragCtx.source.zone === 'tableau') {
      const colEl = dom.tableau.querySelector(`.column[data-index="${dragCtx.source.index}"]`);
      if (colEl) {
        step = Number(colEl.dataset.cardOffset) || 24;
        const allCards = colEl.querySelectorAll('.card');
        for (let i = dragCtx.source.cardIndex; i < allCards.length; i++) {
          dragCtx.originalEls.push(allCards[i]);
          allCards[i].classList.add('card--dragging-ghost');
        }
      }
    } else {
      dragCtx.originalEls.push(dragCtx.cardEl);
      dragCtx.cardEl.classList.add('card--dragging-ghost');
    }

    dragCtx.movingCards.forEach((card, idx) => {
      const clone = createCardElement(card, dragCtx.source);
      clone.style.top = `${Math.round(idx * step)}px`;
      clone.style.zIndex = String(idx + 1);
      stackEl.appendChild(clone);
    });

    dom.dragLayer.appendChild(stackEl);
    dragCtx.dragStackEl = stackEl;
  }

  function onBoardPointerMove(e) {
    if (!dragCtx || e.pointerId !== dragCtx.pointerId) return;

    const dx = e.clientX - dragCtx.startX;
    const dy = e.clientY - dragCtx.startY;

    if (!dragCtx.isDragging) {
      if (Math.hypot(dx, dy) < 8) return;
      if (dragCtx.movingCards.length === 0) {
        // Not a valid movable card/stack: cancel drag cleanly
        return;
      }
      startDragVisual();
    }

    if (dragCtx.dragStackEl) {
      const x = e.clientX - dragCtx.offsetX;
      const y = e.clientY - dragCtx.offsetY;
      dragCtx.dragStackEl.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.04)`;
    }

    const hit = findDropDestinationAtPoint(e.clientX, e.clientY, dragCtx.source);
    if (dragCtx.lastDropEl !== hit.el) {
      clearDropHighlights();
      if (hit.el) hit.el.classList.add('is-drop-target');
      dragCtx.lastDropEl = hit.el;
    }
  }

  function onBoardPointerUp(e) {
    if (!dragCtx || e.pointerId !== dragCtx.pointerId) return;
    const ctx = dragCtx;
    dragCtx = null;

    clearDropHighlights();

    if (!ctx.isDragging) {
      handleCardTap(ctx.cardEl, ctx.source);
      return;
    }

    const hit = findDropDestinationAtPoint(e.clientX, e.clientY, ctx.source);
    if (ctx.dragStackEl) {
      ctx.dragStackEl.remove();
    }
    ctx.originalEls.forEach((el) => el.classList.remove('card--dragging-ghost'));

    if (hit.dest) {
      commitMove(ctx.source, hit.dest);
    } else {
      Feedback.invalid(settings);
      renderBoard(false);
    }
  }

  function onBoardPointerCancel() {
    if (!dragCtx) return;
    clearDropHighlights();
    if (dragCtx.dragStackEl) dragCtx.dragStackEl.remove();
    dragCtx.originalEls.forEach((el) => el.classList.remove('card--dragging-ghost'));
    dragCtx = null;
  }

  /* ============================================================
     Modals: Seeds, Leaderboard, Settings, Victory
     ============================================================ */
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    pauseTimer();
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');

    if (id === 'modalGame') renderSavedSeeds();
    if (id === 'modalLeaderboard') renderLeaderboard();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');

    const anyOpen = document.querySelector('.modal-backdrop.is-open');
    if (!anyOpen && !document.hidden) {
      resumeTimer();
    }
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop.is-open').forEach((el) => {
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
    });
  }

  function renderSavedSeeds() {
    const list = Storage.getSavedSeeds();
    dom.savedSeedsCount.textContent = String(list.length);

    const existingCurrent = list.find((item) => String(item.seed) === String(state.seed));
    dom.inputSeedNote.value = existingCurrent ? existingCurrent.note || '' : '';

    if (list.length === 0) {
      dom.savedSeedsList.innerHTML =
        '<div class="empty-state">저장된 시드가 없습니다.<br/>어려운 판이나 다시 도전하고 싶은 시드를 저장해 보세요.</div>';
      return;
    }

    dom.savedSeedsList.innerHTML = list
      .map((item) => {
        const isCurrent = String(item.seed) === String(state.seed);
        const statusBadge =
          item.winCount > 0
            ? `<span class="badge">클리어 ${item.winCount}회</span>`
            : `<span class="badge badge--neutral">도전중</span>`;
        const bestInfo =
          item.bestTimeMs !== null
            ? `최고 ${formatDuration(item.bestTimeMs)} · ${item.bestMoves}수`
            : `저장일 ${formatDateTime(item.savedAt)}`;
        const noteText = item.note ? `${escapeHtml(item.note)} · ${bestInfo}` : bestInfo;

        return `
          <div class="list-item">
            <div class="list-item__main">
              <div class="list-item__title">
                <span class="list-item__seed">${escapeHtml(formatSeedDisplay(item.seed))}</span>
                ${statusBadge}
                ${isCurrent ? '<span class="badge">현재</span>' : ''}
              </div>
              <div class="list-item__sub">${noteText}</div>
            </div>
            <div class="list-item__actions">
              <button class="mini-btn mini-btn--accent" data-play-seed="${escapeHtml(item.seed)}" type="button">플레이</button>
              <button class="mini-btn" data-delete-seed="${escapeHtml(item.seed)}" type="button">삭제</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderLeaderboard() {
    const stats = Storage.getStats();
    const winRate =
      stats.gamesStarted > 0 ? Math.round((stats.gamesWon / stats.gamesStarted) * 100) : 0;

    dom.statsSummary.innerHTML = `
      <div class="stat-box">
        <div class="stat-box__val">${stats.gamesStarted}</div>
        <div class="stat-box__lbl">플레이</div>
      </div>
      <div class="stat-box">
        <div class="stat-box__val">${stats.gamesWon}</div>
        <div class="stat-box__lbl">클리어</div>
      </div>
      <div class="stat-box">
        <div class="stat-box__val">${winRate}%</div>
        <div class="stat-box__lbl">승률</div>
      </div>
      <div class="stat-box">
        <div class="stat-box__val">${stats.bestStreak}</div>
        <div class="stat-box__lbl">최고 연승</div>
      </div>
    `;

    const records = Storage.getLeaderboard().slice();
    if (leaderboardSort === 'time') {
      records.sort((a, b) => a.durationMs - b.durationMs || a.moves - b.moves);
    } else if (leaderboardSort === 'moves') {
      records.sort((a, b) => a.moves - b.moves || a.durationMs - b.durationMs);
    } else {
      records.sort((a, b) => b.playedAt - a.playedAt);
    }

    if (records.length === 0) {
      dom.leaderboardList.innerHTML =
        '<div class="empty-state">아직 클리어한 기록이 없습니다.<br/>첫 게임을 완료하면 이곳에 기록됩니다.</div>';
      return;
    }

    dom.leaderboardList.innerHTML = records
      .slice(0, 80)
      .map((rec, idx) => {
        const rankNum = idx + 1;
        return `
          <div class="list-item">
            <div class="list-item__main">
              <div class="list-item__title">
                <span class="badge ${rankNum <= 3 ? '' : 'badge--neutral'}">#${rankNum}</span>
                <span class="list-item__seed">${escapeHtml(formatSeedDisplay(rec.seed))}</span>
                <span style="font-family:var(--font-mono);font-size:13px;">${formatDuration(rec.durationMs)}</span>
                <span style="font-size:12px;opacity:0.75;">${rec.moves}수</span>
              </div>
              <div class="list-item__sub">${formatDateTime(rec.playedAt)}${rec.undoCount ? ` · 되돌리기 ${rec.undoCount}회` : ''}</div>
            </div>
            <div class="list-item__actions">
              <button class="mini-btn" data-replay-seed="${escapeHtml(rec.seed)}" type="button">플레이</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* ============================================================
     Victory Celebration Canvas
     ============================================================ */
  function startVictoryCelebration() {
    const canvas = dom.victoryCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = global.innerWidth * dpr;
    canvas.height = global.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#2d5a4c', '#d63a41', '#2563eb', '#eab308', '#15803d', '#ffffff'];
    const particles = Array.from({ length: 48 }, () => ({
      x: global.innerWidth * (0.2 + Math.random() * 0.6),
      y: global.innerHeight * 0.32,
      vx: (Math.random() - 0.5) * 9,
      vy: -4 - Math.random() * 8,
      w: 7 + Math.random() * 6,
      h: 10 + Math.random() * 7,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1
    }));

    function frame() {
      ctx.clearRect(0, 0, global.innerWidth, global.innerHeight);
      let alive = 0;
      particles.forEach((p) => {
        p.vy += 0.28;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (p.y > global.innerHeight * 0.8) p.alpha -= 0.03;
        if (p.alpha <= 0 || p.y > global.innerHeight + 30) return;
        alive++;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (alive > 0) {
        victoryAnimFrame = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, global.innerWidth, global.innerHeight);
        victoryAnimFrame = null;
      }
    }

    victoryAnimFrame = requestAnimationFrame(frame);
  }

  function stopVictoryCelebration() {
    if (victoryAnimFrame !== null) {
      cancelAnimationFrame(victoryAnimFrame);
      victoryAnimFrame = null;
    }
    const ctx = dom.victoryCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dom.victoryCanvas.width, dom.victoryCanvas.height);
    }
  }

  /* ============================================================
     Event Wiring
     ============================================================ */
  function wireEvents() {
    // Board pointer events
    dom.board.addEventListener('pointerdown', onBoardPointerDown);
    dom.board.addEventListener('pointermove', onBoardPointerMove);
    dom.board.addEventListener('pointerup', onBoardPointerUp);
    dom.board.addEventListener('pointercancel', onBoardPointerCancel);

    // Top HUD
    dom.btnSeedModal.addEventListener('click', () => openModal('modalGame'));
    dom.btnBookmarkSeed.addEventListener('click', () => {
      if (Storage.isSeedSaved(state.seed)) {
        Storage.removeSavedSeed(state.seed);
        showToast(`시드 ${formatSeedDisplay(state.seed)} 저장 해제`);
      } else {
        Storage.saveSeed(state.seed, '');
        showToast(`시드 ${formatSeedDisplay(state.seed)} 저장됨`);
      }
      Feedback.pick(settings);
      renderBoard(false);
    });

    // Bottom Dock
    dom.btnUndo.addEventListener('click', performUndo);
    dom.btnHint.addEventListener('click', () => {
      if (isAnimatingCascade || hasRecordedWin) return;
      const hint = Engine.findBestHint(state);
      if (!hint) {
        showToast('이동 가능한 수가 없습니다');
        Feedback.invalid(settings);
        return;
      }
      activeHint = hint;
      selectedSource = null;
      Feedback.pick(settings);
      renderBoard(false);
    });
    dom.btnNewMenu.addEventListener('click', () => openModal('modalGame'));
    dom.btnLeaderboard.addEventListener('click', () => openModal('modalLeaderboard'));
    dom.btnSettings.addEventListener('click', () => openModal('modalSettings'));
    dom.btnAutoComplete.addEventListener('click', runAutoComplete);

    // Modal Backdrop & Close buttons
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    // Game & Seeds Modal Actions
    dom.btnRandomDeal.addEventListener('click', () => {
      startNewGame(null);
      showToast(`새 게임 ${formatSeedDisplay(state.seed)}`);
    });
    dom.btnRestartSeed.addEventListener('click', () => {
      startNewGame(state.seed);
      showToast(`시드 ${formatSeedDisplay(state.seed)} 재시작`);
    });
    dom.btnSaveSeedWithNote.addEventListener('click', () => {
      Storage.saveSeed(state.seed, dom.inputSeedNote.value);
      renderSavedSeeds();
      renderBoard(false);
      showToast(`시드 ${formatSeedDisplay(state.seed)} 저장됨`);
    });
    dom.btnCopySeed.addEventListener('click', () => {
      const val = String(state.seed);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(
          () => showToast(`시드 ${formatSeedDisplay(val)} 복사됨`),
          () => showToast(`현재 시드: ${formatSeedDisplay(val)}`)
        );
      } else {
        showToast(`현재 시드: ${formatSeedDisplay(val)}`);
      }
    });
    dom.btnPlayCustomSeed.addEventListener('click', () => {
      const raw = dom.inputCustomSeed.value.trim();
      if (!raw) {
        showToast('시드 번호 또는 문자를 입력하세요');
        return;
      }
      const normalized = RNG.normalizeSeed(raw);
      dom.inputCustomSeed.value = '';
      startNewGame(normalized);
      showToast(`시드 ${formatSeedDisplay(state.seed)} 시작`);
    });
    dom.savedSeedsList.addEventListener('click', (e) => {
      const playBtn = e.target.closest('[data-play-seed]');
      if (playBtn) {
        const s = playBtn.dataset.playSeed;
        startNewGame(s);
        showToast(`시드 ${formatSeedDisplay(s)} 시작`);
        return;
      }
      const delBtn = e.target.closest('[data-delete-seed]');
      if (delBtn) {
        const s = delBtn.dataset.deleteSeed;
        Storage.removeSavedSeed(s);
        renderSavedSeeds();
        renderBoard(false);
      }
    });

    // Leaderboard Modal Actions
    dom.leaderboardSortTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sort]');
      if (!btn) return;
      leaderboardSort = btn.dataset.sort;
      dom.leaderboardSortTabs.querySelectorAll('[data-sort]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      renderLeaderboard();
    });
    dom.leaderboardList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-replay-seed]');
      if (!btn) return;
      const s = btn.dataset.replaySeed;
      startNewGame(s);
      showToast(`시드 ${formatSeedDisplay(s)} 시작`);
    });
    let clearConfirmTimer = null;
    dom.btnClearLeaderboard.addEventListener('click', () => {
      if (Storage.getLeaderboard().length === 0 && Storage.getStats().gamesStarted === 0) return;
      if (dom.btnClearLeaderboard.dataset.confirming !== 'true') {
        dom.btnClearLeaderboard.dataset.confirming = 'true';
        dom.btnClearLeaderboard.textContent = '한 번 더 누르면 초기화됩니다';
        clearTimeout(clearConfirmTimer);
        clearConfirmTimer = setTimeout(() => {
          dom.btnClearLeaderboard.dataset.confirming = 'false';
          dom.btnClearLeaderboard.textContent = '기록 전체 초기화';
        }, 3000);
        return;
      }
      clearTimeout(clearConfirmTimer);
      dom.btnClearLeaderboard.dataset.confirming = 'false';
      dom.btnClearLeaderboard.textContent = '기록 전체 초기화';
      Storage.clearLeaderboard();
      Storage.resetStats();
      renderLeaderboard();
      showToast('리더보드 기록이 초기화되었습니다');
    });

    // Settings Controls
    dom.themeGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme-val]');
      if (btn) updateSettings({ theme: btn.dataset.themeVal });
    });
    dom.cardFaceGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-face-val]');
      if (btn) updateSettings({ cardFace: btn.dataset.faceVal });
    });
    dom.cardRadiusGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-radius-val]');
      if (btn) updateSettings({ cardRadius: btn.dataset.radiusVal });
    });
    dom.cardBackGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-back-val]');
      if (btn) updateSettings({ cardBack: btn.dataset.backVal });
    });
    dom.optFourColor.addEventListener('change', (e) => updateSettings({ fourColor: e.target.checked }));
    dom.optTapAutoMove.addEventListener('change', (e) => updateSettings({ tapAutoMove: e.target.checked }));
    dom.optSafeAutoMove.addEventListener('change', (e) => updateSettings({ safeAutoMove: e.target.checked }));
    dom.optSound.addEventListener('change', (e) => updateSettings({ sound: e.target.checked }));
    dom.optHaptics.addEventListener('change', (e) => updateSettings({ haptics: e.target.checked }));

    // Victory Modal
    dom.btnWinNewGame.addEventListener('click', () => startNewGame(null, { skipAbandonRecord: true }));
    dom.btnWinLeaderboard.addEventListener('click', () => {
      closeModal('modalVictory');
      openModal('modalLeaderboard');
    });

    // Deadlock Modal
    dom.btnDeadlockUndo.addEventListener('click', () => {
      closeModal('modalDeadlock');
      performUndo();
    });
    dom.btnDeadlockSave.addEventListener('click', () => {
      Storage.saveSeed(state.seed, '어려운 시드');
      renderBoard(false);
      showToast(`시드 ${formatSeedDisplay(state.seed)} 저장됨`);
    });
    dom.btnDeadlockRestart.addEventListener('click', () => startNewGame(state.seed));
    dom.btnDeadlockNew.addEventListener('click', () => startNewGame(null));

    // Visibility / Resize / Keyboard shortcuts
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        pauseTimer();
        persistActiveGame();
      } else if (!document.querySelector('.modal-backdrop.is-open')) {
        resumeTimer();
      }
    });

    global.addEventListener('beforeunload', () => {
      persistActiveGame();
    });

    global.addEventListener('resize', () => {
      layoutColumnOffsets();
    });

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        performUndo();
      } else if (e.key === 'Escape') {
        closeAllModals();
        selectedSource = null;
        renderBoard(false);
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
  }

  /* ============================================================
     Bootstrap
     ============================================================ */
  function init() {
    applySettingsToDOM();
    wireEvents();
    restoreOrStartGame();
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
