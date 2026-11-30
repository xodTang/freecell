(function (global) {
  'use strict';

  const SUITS = ['S', 'H', 'C', 'D'];
  const RANK_LABELS = {
    1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7',
    8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K'
  };

  function cloneState(state) {
    return {
      seed: state.seed,
      freecells: state.freecells.map((c) => (c ? { ...c } : null)),
      foundations: {
        S: state.foundations.S.map((c) => ({ ...c })),
        H: state.foundations.H.map((c) => ({ ...c })),
        C: state.foundations.C.map((c) => ({ ...c })),
        D: state.foundations.D.map((c) => ({ ...c }))
      },
      tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
      moves: state.moves,
      undoCount: state.undoCount || 0
    };
  }

  function createGame(rawSeed) {
    const deal = global.FreeCellRNG.dealCardsForSeed(rawSeed);
    return {
      seed: deal.seed,
      freecells: [null, null, null, null],
      foundations: { S: [], H: [], C: [], D: [] },
      tableau: deal.tableau,
      moves: 0,
      undoCount: 0
    };
  }

  function canStackOnTableau(movingCard, targetCard) {
    if (!targetCard) return true;
    return movingCard.color !== targetCard.color && movingCard.rank === targetCard.rank - 1;
  }

  function canMoveToFoundation(card, foundationPile) {
    if (!card) return false;
    const topRank = foundationPile.length > 0 ? foundationPile[foundationPile.length - 1].rank : 0;
    return card.rank === topRank + 1;
  }

  function getFoundationRank(state, suit) {
    const pile = state.foundations[suit];
    return pile.length > 0 ? pile[pile.length - 1].rank : 0;
  }

  /**
   * Checks whether a column slice [startIndex .. col.length - 1] forms
   * a valid descending alternating-color sequence.
   */
  function isValidSequence(col, startIndex) {
    if (startIndex < 0 || startIndex >= col.length) return false;
    for (let i = startIndex; i < col.length - 1; i++) {
      if (!canStackOnTableau(col[i + 1], col[i])) {
        return false;
      }
    }
    return true;
  }

  /**
   * Maximum movable cards in FreeCell supermove formula.
   * When moving to an empty tableau column, that destination column does not count
   * as an auxiliary empty tableau column.
   */
  function getMaxMovable(state, destIsEmptyTableau) {
    let emptyFree = 0;
    for (let i = 0; i < 4; i++) {
      if (!state.freecells[i]) emptyFree++;
    }
    let emptyTab = 0;
    for (let i = 0; i < 8; i++) {
      if (state.tableau[i].length === 0) emptyTab++;
    }
    const usableEmptyTab = destIsEmptyTableau ? Math.max(0, emptyTab - 1) : emptyTab;
    return (1 + emptyFree) * Math.pow(2, usableEmptyTab);
  }

  function getMovingCards(state, source) {
    if (source.zone === 'freecell') {
      const card = state.freecells[source.index];
      return card ? [card] : [];
    }
    if (source.zone === 'tableau') {
      const col = state.tableau[source.index];
      if (!col || source.cardIndex < 0 || source.cardIndex >= col.length) return [];
      if (!isValidSequence(col, source.cardIndex)) return [];
      return col.slice(source.cardIndex);
    }
    if (source.zone === 'foundation') {
      const pile = state.foundations[source.suit];
      return pile && pile.length > 0 ? [pile[pile.length - 1]] : [];
    }
    return [];
  }

  function validateMove(state, source, dest) {
    if (!source || !dest) return { ok: false, reason: 'invalid' };
    if (
      source.zone === dest.zone &&
      ((source.zone === 'foundation' && source.suit === dest.suit) ||
        (source.zone !== 'foundation' && source.index === dest.index))
    ) {
      return { ok: false, reason: 'same' };
    }

    const cards = getMovingCards(state, source);
    if (cards.length === 0) return { ok: false, reason: 'not_sequence' };

    const lead = cards[0];

    if (dest.zone === 'freecell') {
      if (cards.length !== 1) return { ok: false, reason: 'single_only' };
      if (state.freecells[dest.index] !== null) return { ok: false, reason: 'occupied' };
      return { ok: true, count: 1 };
    }

    if (dest.zone === 'foundation') {
      if (cards.length !== 1) return { ok: false, reason: 'single_only' };
      if (dest.suit && dest.suit !== lead.suit) return { ok: false, reason: 'wrong_suit' };
      const suit = dest.suit || lead.suit;
      if (!canMoveToFoundation(lead, state.foundations[suit])) {
        return { ok: false, reason: 'wrong_rank' };
      }
      return { ok: true, count: 1, suit: suit };
    }

    if (dest.zone === 'tableau') {
      const targetCol = state.tableau[dest.index];
      const isDestEmpty = targetCol.length === 0;
      if (!isDestEmpty) {
        const targetTop = targetCol[targetCol.length - 1];
        if (!canStackOnTableau(lead, targetTop)) {
          return { ok: false, reason: 'mismatch' };
        }
      }
      const maxMovable = getMaxMovable(state, isDestEmpty);
      if (cards.length > maxMovable) {
        return { ok: false, reason: 'capacity', maxMovable: maxMovable, needed: cards.length };
      }
      return { ok: true, count: cards.length };
    }

    return { ok: false, reason: 'unknown' };
  }

  function applyMove(state, source, dest) {
    const check = validateMove(state, source, dest);
    if (!check.ok) return { ok: false, check: check };

    const next = cloneState(state);
    let movedCards = [];

    if (source.zone === 'freecell') {
      movedCards = [next.freecells[source.index]];
      next.freecells[source.index] = null;
    } else if (source.zone === 'tableau') {
      movedCards = next.tableau[source.index].splice(source.cardIndex);
    } else if (source.zone === 'foundation') {
      movedCards = [next.foundations[source.suit].pop()];
    }

    if (dest.zone === 'freecell') {
      next.freecells[dest.index] = movedCards[0];
    } else if (dest.zone === 'foundation') {
      const suit = dest.suit || movedCards[0].suit;
      next.foundations[suit].push(movedCards[0]);
    } else if (dest.zone === 'tableau') {
      next.tableau[dest.index].push.apply(next.tableau[dest.index], movedCards);
    }

    next.moves += 1;
    return { ok: true, state: next, movedCards: movedCards };
  }

  /**
   * Standard FreeCell safe auto-move rule:
   * A card of rank r is safe to send to foundation if r <= 2,
   * OR both opposite-color foundations already contain rank >= r - 1.
   */
  function isSafeAutoMove(state, card) {
    if (!card) return false;
    if (!canMoveToFoundation(card, state.foundations[card.suit])) return false;
    if (card.rank <= 2) return true;

    const oppSuits = card.color === 'red' ? ['S', 'C'] : ['H', 'D'];
    const oppMin = Math.min(
      getFoundationRank(state, oppSuits[0]),
      getFoundationRank(state, oppSuits[1])
    );
    return oppMin >= card.rank - 1;
  }

  function findNextSafeAutoMove(state) {
    for (let i = 0; i < 4; i++) {
      const c = state.freecells[i];
      if (c && isSafeAutoMove(state, c)) {
        return {
          source: { zone: 'freecell', index: i },
          dest: { zone: 'foundation', suit: c.suit },
          card: c
        };
      }
    }
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const col = state.tableau[colIdx];
      if (col.length === 0) continue;
      const c = col[col.length - 1];
      if (isSafeAutoMove(state, c)) {
        return {
          source: { zone: 'tableau', index: colIdx, cardIndex: col.length - 1 },
          dest: { zone: 'foundation', suit: c.suit },
          card: c
        };
      }
    }
    return null;
  }

  function isWon(state) {
    return (
      state.foundations.S.length === 13 &&
      state.foundations.H.length === 13 &&
      state.foundations.C.length === 13 &&
      state.foundations.D.length === 13
    );
  }

  /**
   * Board is trivially auto-completable when every non-empty tableau column
   * is sorted strictly descending by rank (so no lower-rank card is trapped
   * under a higher-rank card).
   */
  function canAutoComplete(state) {
    if (isWon(state)) return false;
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const col = state.tableau[colIdx];
      for (let i = 0; i < col.length - 1; i++) {
        if (col[i].rank <= col[i + 1].rank) {
          return false;
        }
      }
    }
    return true;
  }

  function findNextFoundationMove(state) {
    let best = null;
    for (let i = 0; i < 4; i++) {
      const c = state.freecells[i];
      if (c && canMoveToFoundation(c, state.foundations[c.suit])) {
        if (!best || c.rank < best.card.rank) {
          best = {
            source: { zone: 'freecell', index: i },
            dest: { zone: 'foundation', suit: c.suit },
            card: c
          };
        }
      }
    }
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const col = state.tableau[colIdx];
      if (col.length === 0) continue;
      const c = col[col.length - 1];
      if (canMoveToFoundation(c, state.foundations[c.suit])) {
        if (!best || c.rank < best.card.rank) {
          best = {
            source: { zone: 'tableau', index: colIdx, cardIndex: col.length - 1 },
            dest: { zone: 'foundation', suit: c.suit },
            card: c
          };
        }
      }
    }
    return best;
  }

  /**
   * Finds best destination for single-tap / double-tap quick move.
   */
  function findBestTapMove(state, source) {
    const cards = getMovingCards(state, source);
    if (cards.length === 0) return null;
    const lead = cards[0];

    // 1. Foundation (only for single top card)
    if (cards.length === 1) {
      const fDest = { zone: 'foundation', suit: lead.suit };
      if (validateMove(state, source, fDest).ok) {
        return fDest;
      }
    }

    // 2. Non-empty tableau column (build onto existing card)
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      if (source.zone === 'tableau' && source.index === colIdx) continue;
      if (state.tableau[colIdx].length === 0) continue;
      const tDest = { zone: 'tableau', index: colIdx };
      if (validateMove(state, source, tDest).ok) {
        return tDest;
      }
    }

    // 3. Empty tableau column (don't waste moving an already bottom-of-column stack to empty col)
    const isAlreadyBaseOfCol = source.zone === 'tableau' && source.cardIndex === 0;
    if (!isAlreadyBaseOfCol) {
      for (let colIdx = 0; colIdx < 8; colIdx++) {
        if (state.tableau[colIdx].length === 0) {
          const eDest = { zone: 'tableau', index: colIdx };
          if (validateMove(state, source, eDest).ok) {
            return eDest;
          }
        }
      }
    }

    // 4. Empty freecell (single card not already in freecell)
    if (cards.length === 1 && source.zone !== 'freecell') {
      for (let i = 0; i < 4; i++) {
        if (state.freecells[i] === null) {
          return { zone: 'freecell', index: i };
        }
      }
    }

    return null;
  }

  /**
   * Enumerates useful legal moves and picks the highest-scoring hint.
   */
  function findBestHint(state) {
    const candidates = [];

    // From freecells
    for (let i = 0; i < 4; i++) {
      const c = state.freecells[i];
      if (!c) continue;
      const source = { zone: 'freecell', index: i };
      if (canMoveToFoundation(c, state.foundations[c.suit])) {
        candidates.push({
          source,
          dest: { zone: 'foundation', suit: c.suit },
          score: 100 + (14 - c.rank)
        });
      }
      for (let colIdx = 0; colIdx < 8; colIdx++) {
        const dest = { zone: 'tableau', index: colIdx };
        if (validateMove(state, source, dest).ok) {
          const isEmpty = state.tableau[colIdx].length === 0;
          candidates.push({
            source,
            dest,
            score: isEmpty ? 35 : 70
          });
        }
      }
    }

    // From tableau
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const col = state.tableau[colIdx];
      if (col.length === 0) continue;
      const topCard = col[col.length - 1];
      const topSource = { zone: 'tableau', index: colIdx, cardIndex: col.length - 1 };

      if (canMoveToFoundation(topCard, state.foundations[topCard.suit])) {
        candidates.push({
          source: topSource,
          dest: { zone: 'foundation', suit: topCard.suit },
          score: 110 + (14 - topCard.rank)
        });
      }

      // Sequences inside column
      for (let start = 0; start < col.length; start++) {
        if (!isValidSequence(col, start)) continue;
        const source = { zone: 'tableau', index: colIdx, cardIndex: start };
        const count = col.length - start;

        for (let targetCol = 0; targetCol < 8; targetCol++) {
          if (targetCol === colIdx) continue;
          const dest = { zone: 'tableau', index: targetCol };
          if (!validateMove(state, source, dest).ok) continue;

          const targetEmpty = state.tableau[targetCol].length === 0;
          if (start === 0 && targetEmpty) continue; // pointless shuffle between empty bases

          let score = targetEmpty ? 45 : 75;
          if (start > 0) score += 15; // uncovers hidden card
          if (start === 0 && !targetEmpty) score += 20; // frees up an empty column!
          if (start > 0 && isValidSequence(col, start - 1)) {
            // Breaking an already ordered sequence onto an empty column is rarely useful
            if (targetEmpty) score -= 35;
            else score -= 10;
          }
          score += count * 2;
          candidates.push({ source, dest, score });
        }
      }

      // Move single top card to freecell as fallback
      for (let f = 0; f < 4; f++) {
        if (state.freecells[f] === null) {
          let bonus = 0;
          if (col.length > 1) {
            const beneath = col[col.length - 2];
            if (canMoveToFoundation(beneath, state.foundations[beneath.suit])) bonus += 25;
            if (beneath.rank <= 3) bonus += 10;
          }
          candidates.push({
            source: topSource,
            dest: { zone: 'freecell', index: f },
            score: 20 + bonus
          });
          break;
        }
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0];
  }

  function hasAnyLegalMove(state) {
    if (isWon(state)) return true;
    for (let i = 0; i < 4; i++) {
      if (state.freecells[i] === null) {
        for (let c = 0; c < 8; c++) {
          if (state.tableau[c].length > 0) return true;
        }
      } else {
        const card = state.freecells[i];
        if (canMoveToFoundation(card, state.foundations[card.suit])) return true;
        for (let c = 0; c < 8; c++) {
          if (validateMove(state, { zone: 'freecell', index: i }, { zone: 'tableau', index: c }).ok) {
            return true;
          }
        }
      }
    }
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const col = state.tableau[colIdx];
      if (col.length === 0) continue;
      const top = col[col.length - 1];
      if (canMoveToFoundation(top, state.foundations[top.suit])) return true;
      for (let targetCol = 0; targetCol < 8; targetCol++) {
        if (targetCol === colIdx) continue;
        if (
          validateMove(
            state,
            { zone: 'tableau', index: colIdx, cardIndex: col.length - 1 },
            { zone: 'tableau', index: targetCol }
          ).ok
        ) {
          return true;
        }
      }
    }
    return false;
  }

  global.FreeCellEngine = {
    SUITS: SUITS,
    RANK_LABELS: RANK_LABELS,
    cloneState: cloneState,
    createGame: createGame,
    canStackOnTableau: canStackOnTableau,
    canMoveToFoundation: canMoveToFoundation,
    isValidSequence: isValidSequence,
    getMaxMovable: getMaxMovable,
    getMovingCards: getMovingCards,
    validateMove: validateMove,
    applyMove: applyMove,
    findNextSafeAutoMove: findNextSafeAutoMove,
    findNextFoundationMove: findNextFoundationMove,
    findBestTapMove: findBestTapMove,
    findBestHint: findBestHint,
    canAutoComplete: canAutoComplete,
    hasAnyLegalMove: hasAnyLegalMove,
    isWon: isWon
  };
})(window);
