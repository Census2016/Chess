/* Chess PWA + Stockfish 19 Lite + Opening Trainer (app.js) */
(function () {
  'use strict';

  // --- Piece Rendering (Crisp Unicode) ---
  const UNICODE_PIECES = {
    wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
    bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
  };

  // --- Initial Board & Chess Rules Engine ---
  const INITIAL_BOARD = [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR']
  ];

  function cloneBoard(b) {
    return b.map(row => row.slice());
  }

  function sqToCoords(sq) {
    if (!sq || sq.length < 2) return null;
    const file = sq.charCodeAt(0) - 97;
    const rank = 8 - parseInt(sq[1], 10);
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
    return { r: rank, c: file };
  }

  function coordsToSq(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  // --- Game State ---
  let state = {
    board: cloneBoard(INITIAL_BOARD),
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    ep: null,
    halfmove: 0,
    fullmove: 1,
    history: []
  };

  let playerColor = 'w';
  let flipped = false;
  let selectedSq = null;
  let legalMovesCache = [];
  let top3Moves = [];
  let aiElo = 1500;
  let aiThinking = false;

  // --- Opening Trainer State ---
  let trainerActive = false;
  let trainerMode = 'learn'; // 'learn' | 'practice'
  let currentOpeningKey = '';
  let currentVarIndex = 0;
  let trainerStepIndex = 0;
  let customOpenings = {};

  try {
    const saved = localStorage.getItem('chess_custom_openings');
    if (saved) customOpenings = JSON.parse(saved);
  } catch (e) {}

  // --- Chess Rules Implementation ---
  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function pieceColor(p) {
    return p ? p[0] : null;
  }

  function pieceType(p) {
    return p ? p[1] : null;
  }

  function isSquareAttacked(board, r, c, byColor) {
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = r + pawnDir, pc = c + dc;
      if (inBounds(pr, pc) && board[pr][pc] === byColor + 'P') return true;
    }
    const knightDeltas = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of knightDeltas) {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc] === byColor + 'N') return true;
    }
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const kr = r + dr, kc = c + dc;
        if (inBounds(kr, kc) && board[kr][kc] === byColor + 'K') return true;
      }
    }
    const orth = [[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dr, dc] of orth) {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p === byColor + 'R' || p === byColor + 'Q') return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }
    const diag = [[-1,-1],[-1,1],[1,-1],[1,1]];
    for (const [dr, dc] of diag) {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p === byColor + 'B' || p === byColor + 'Q') return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }
    return false;
  }

  function findKing(board, color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c] === color + 'K') return { r, c };
      }
    }
    return null;
  }

  function inCheck(board, color) {
    const k = findKing(board, color);
    if (!k) return false;
    return isSquareAttacked(board, k.r, k.c, color === 'w' ? 'b' : 'w');
  }

  function generatePseudoMoves(st) {
    const moves = [];
    const { board, turn, castling, ep } = st;
    const enemy = turn === 'w' ? 'b' : 'w';

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || pieceColor(p) !== turn) continue;
        const type = pieceType(p);
        const from = coordsToSq(r, c);

        if (type === 'P') {
          const dir = turn === 'w' ? -1 : 1;
          const startRank = turn === 'w' ? 6 : 1;
          const promoRank = turn === 'w' ? 0 : 7;

          const r1 = r + dir;
          if (inBounds(r1, c) && !board[r1][c]) {
            if (r1 === promoRank) {
              ['Q', 'R', 'B', 'N'].forEach(pr => moves.push({ from, to: coordsToSq(r1, c), promo: pr }));
            } else {
              moves.push({ from, to: coordsToSq(r1, c) });
              const r2 = r + 2 * dir;
              if (r === startRank && !board[r2][c]) {
                moves.push({ from, to: coordsToSq(r2, c), doublePawn: true });
              }
            }
          }
          for (const dc of [-1, 1]) {
            const c1 = c + dc;
            if (!inBounds(r1, c1)) continue;
            const target = board[r1][c1];
            const toSq = coordsToSq(r1, c1);
            if (target && pieceColor(target) === enemy) {
              if (r1 === promoRank) {
                ['Q', 'R', 'B', 'N'].forEach(pr => moves.push({ from, to: toSq, promo: pr }));
              } else {
                moves.push({ from, to: toSq });
              }
            } else if (ep && toSq === ep) {
              moves.push({ from, to: toSq, isEp: true });
            }
          }
        } else if (type === 'N') {
          const deltas = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
          for (const [dr, dc] of deltas) {
            const nr = r + dr, nc = c + dc;
            if (inBounds(nr, nc) && pieceColor(board[nr][nc]) !== turn) {
              moves.push({ from, to: coordsToSq(nr, nc) });
            }
          }
        } else if (type === 'B' || type === 'R' || type === 'Q') {
          const dirs = [];
          if (type === 'R' || type === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
          if (type === 'B' || type === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
          for (const [dr, dc] of dirs) {
            let nr = r + dr, nc = c + dc;
            while (inBounds(nr, nc)) {
              const target = board[nr][nc];
              if (!target) {
                moves.push({ from, to: coordsToSq(nr, nc) });
              } else {
                if (pieceColor(target) === enemy) moves.push({ from, to: coordsToSq(nr, nc) });
                break;
              }
              nr += dr; nc += dc;
            }
          }
        } else if (type === 'K') {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = r + dr, nc = c + dc;
              if (inBounds(nr, nc) && pieceColor(board[nr][nc]) !== turn) {
                moves.push({ from, to: coordsToSq(nr, nc) });
              }
            }
          }
          // Castling
          const homeRank = turn === 'w' ? 7 : 0;
          if (r === homeRank && c === 4 && !inCheck(board, turn)) {
            if (castling[turn + 'K'] && !board[homeRank][5] && !board[homeRank][6] &&
                board[homeRank][7] === turn + 'R' &&
                !isSquareAttacked(board, homeRank, 5, enemy) &&
                !isSquareAttacked(board, homeRank, 6, enemy)) {
              moves.push({ from, to: coordsToSq(homeRank, 6), castle: 'K' });
            }
            if (castling[turn + 'Q'] && !board[homeRank][3] && !board[homeRank][2] && !board[homeRank][1] &&
                board[homeRank][0] === turn + 'R' &&
                !isSquareAttacked(board, homeRank, 3, enemy) &&
                !isSquareAttacked(board, homeRank, 2, enemy)) {
              moves.push({ from, to: coordsToSq(homeRank, 2), castle: 'Q' });
            }
          }
        }
      }
    }
    return moves;
  }

  function applyMoveToState(st, move) {
    const next = {
      board: cloneBoard(st.board),
      turn: st.turn === 'w' ? 'b' : 'w',
      castling: { ...st.castling },
      ep: null,
      halfmove: st.halfmove + 1,
      fullmove: st.turn === 'b' ? st.fullmove + 1 : st.fullmove,
      history: st.history.slice()
    };

    const f = sqToCoords(move.from);
    const t = sqToCoords(move.to);
    const piece = next.board[f.r][f.c];
    const captured = next.board[t.r][t.c];

    if (pieceType(piece) === 'P' || captured) next.halfmove = 0;

    next.board[t.r][t.c] = move.promo ? (st.turn + move.promo) : piece;
    next.board[f.r][f.c] = null;

    if (move.isEp) {
      const capR = st.turn === 'w' ? t.r + 1 : t.r - 1;
      next.board[capR][t.c] = null;
    }

    if (move.doublePawn) {
      const epR = (f.r + t.r) / 2;
      next.ep = coordsToSq(epR, f.c);
    }

    if (move.castle === 'K') {
      next.board[f.r][5] = st.turn + 'R';
      next.board[f.r][7] = null;
    } else if (move.castle === 'Q') {
      next.board[f.r][3] = st.turn + 'R';
      next.board[f.r][0] = null;
    }

    if (piece === 'wK') { next.castling.wK = false; next.castling.wQ = false; }
    if (piece === 'bK') { next.castling.bK = false; next.castling.bQ = false; }
    if (move.from === 'h1' || move.to === 'h1') next.castling.wK = false;
    if (move.from === 'a1' || move.to === 'a1') next.castling.wQ = false;
    if (move.from === 'h8' || move.to === 'h8') next.castling.bK = false;
    if (move.from === 'a8' || move.to === 'a8') next.castling.bQ = false;

    const san = moveToSan(st, move, next);
    next.history.push({ ...move, san, snapshot: st });
    return next;
  }

  function generateLegalMoves(st) {
    const pseudo = generatePseudoMoves(st);
    const legal = [];
    for (const m of pseudo) {
      const next = applyMoveToStateLite(st, m);
      if (!inCheck(next.board, st.turn)) {
        legal.push(m);
      }
    }
    return legal;
  }

  function applyMoveToStateLite(st, move) {
    const board = cloneBoard(st.board);
    const f = sqToCoords(move.from);
    const t = sqToCoords(move.to);
    const piece = board[f.r][f.c];
    board[t.r][t.c] = move.promo ? (st.turn + move.promo) : piece;
    board[f.r][f.c] = null;
    if (move.isEp) {
      const capR = st.turn === 'w' ? t.r + 1 : t.r - 1;
      board[capR][t.c] = null;
    }
    if (move.castle === 'K') {
      board[f.r][5] = st.turn + 'R';
      board[f.r][7] = null;
    } else if (move.castle === 'Q') {
      board[f.r][3] = st.turn + 'R';
      board[f.r][0] = null;
    }
    return {
      board,
      turn: st.turn === 'w' ? 'b' : 'w',
      castling: { ...st.castling },
      ep: move.doublePawn ? coordsToSq((f.r + t.r) / 2, f.c) : null
    };
  }

  function moveToSan(st, move, nextSt) {
    if (move.castle === 'K') return 'O-O';
    if (move.castle === 'Q') return 'O-O-O';
    const f = sqToCoords(move.from);
    const t = sqToCoords(move.to);
    const p = st.board[f.r][f.c];
    const type = pieceType(p);
    const isCapture = !!st.board[t.r][t.c] || move.isEp;
    let san = '';

    if (type === 'P') {
      if (isCapture) san += move.from[0] + 'x';
      san += move.to;
      if (move.promo) san += '=' + move.promo;
    } else {
      san += type;
      const peers = generatePseudoMoves(st).filter(m =>
        m.to === move.to &&
        m.from !== move.from &&
        st.board[sqToCoords(m.from).r][sqToCoords(m.from).c] === p
      );
      if (peers.length > 0) {
        const sameFile = peers.some(m => m.from[0] === move.from[0]);
        const sameRank = peers.some(m => m.from[1] === move.from[1]);
        if (!sameFile) san += move.from[0];
        else if (!sameRank) san += move.from[1];
        else san += move.from;
      }
      if (isCapture) san += 'x';
      san += move.to;
    }

    if (nextSt && inCheck(nextSt.board, nextSt.turn)) {
      const oppLegal = generateLegalMoves(nextSt);
      san += oppLegal.length === 0 ? '#' : '+';
    }
    return san;
  }

  function stateToFen(st) {
    let rows = [];
    for (let r = 0; r < 8; r++) {
      let empty = 0, rowStr = '';
      for (let c = 0; c < 8; c++) {
        const p = st.board[r][c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) { rowStr += empty; empty = 0; }
          const ch = p[1];
          rowStr += p[0] === 'w' ? ch.toUpperCase() : ch.toLowerCase();
        }
      }
      if (empty > 0) rowStr += empty;
      rows.push(rowStr);
    }
    let cStr = '';
    if (st.castling.wK) cStr += 'K';
    if (st.castling.wQ) cStr += 'Q';
    if (st.castling.bK) cStr += 'k';
    if (st.castling.bQ) cStr += 'q';
    if (!cStr) cStr = '-';
    return `${rows.join('/')} ${st.turn} ${cStr} ${st.ep || '-'} ${st.halfmove} ${st.fullmove}`;
  }

  // --- Stockfish 19 Lite + Fallback Engine ---
  let sfWorker = null;
  let sfReady = false;
  let sfMode = 'idle'; // 'hints' | 'ai'
  let sfHintResults = {};
  let sfResolveAi = null;

  function updateEngineBadge(text, isStockfish) {
    const badge = document.getElementById('engineStatus');
    if (!badge) return;
    badge.textContent = text;
    badge.className = isStockfish ? 'engine-badge sf-active' : 'engine-badge fallback';
  }

  function initStockfish() {
    try {
      sfWorker = new Worker('stockfish-19-lite-single.js');
      sfWorker.onmessage = function (e) {
        const line = typeof e.data === 'string' ? e.data : '';
        if (line === 'uciok') {
          sfWorker.postMessage('isready');
        } else if (line === 'readyok') {
          sfReady = true;
          updateEngineBadge('Engine: Stockfish 19 Lite (Full Strength Hints)', true);
          if (!trainerActive) requestTop3Analysis();
        } else if (line.startsWith('info ') && line.includes(' multipv ') && line.includes(' pv ')) {
          if (sfMode !== 'hints') return;
          const mpvMatch = line.match(/multipv (\d+)/);
          const cpMatch = line.match(/score cp (-?\d+)/);
          const mateMatch = line.match(/score mate (-?\d+)/);
          const pvMatch = line.match(/ pv ([a-h][1-8][a-h][1-8][qrbn]?)/);
          if (mpvMatch && pvMatch) {
            const idx = parseInt(mpvMatch[1], 10);
            const uci = pvMatch[1];
            let scoreText = '';
            let rawScore = 0;
            if (mateMatch) {
              const mVal = parseInt(mateMatch[1], 10);
              const adj = state.turn === 'w' ? mVal : -mVal;
              scoreText = (adj > 0 ? '+M' : '-M') + Math.abs(mVal);
              rawScore = adj > 0 ? 9999 : -9999;
            } else if (cpMatch) {
              const cp = parseInt(cpMatch[1], 10);
              const adj = state.turn === 'w' ? cp : -cp;
              scoreText = (adj >= 0 ? '+' : '') + (adj / 100).toFixed(2);
              rawScore = adj;
            }
            sfHintResults[idx] = { uci, scoreText, rawScore };
          }
        } else if (line.startsWith('bestmove ')) {
          const parts = line.split(' ');
          const bestUci = parts[1];
          if (sfMode === 'hints') {
            sfMode = 'idle';
            finalizeStockfishHints();
          } else if (sfMode === 'ai') {
            sfMode = 'idle';
            if (sfResolveAi) {
              const cb = sfResolveAi;
              sfResolveAi = null;
              cb(bestUci);
            }
          }
        }
      };
      sfWorker.onerror = function () {
        sfReady = false;
        updateEngineBadge('Engine: Built-in JS Fallback', false);
      };
      sfWorker.postMessage('uci');
    } catch (err) {
      sfReady = false;
      updateEngineBadge('Engine: Built-in JS Fallback', false);
    }
  }

  function uciToMoveObj(uci) {
    if (!uci || uci.length < 4) return null;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promo = uci[4] ? uci[4].toUpperCase() : undefined;
    const legal = generateLegalMoves(state);
    return legal.find(m => m.from === from && m.to === to && (m.promo || '') === (promo || '')) || null;
  }

  function finalizeStockfishHints() {
    if (trainerActive) return;
    const ranked = [1, 2, 3]
      .map(i => sfHintResults[i])
      .filter(Boolean)
      .map(item => {
        const moveObj = uciToMoveObj(item.uci);
        if (!moveObj) return null;
        const nextSt = applyMoveToState(state, moveObj);
        const san = nextSt.history[nextSt.history.length - 1].san;
        return { move: moveObj, san, scoreText: item.scoreText };
      })
      .filter(Boolean);

    if (ranked.length > 0) {
      top3Moves = ranked;
      renderTop3Panel();
      drawBoardArrows();
    }
  }

  function requestTop3Analysis() {
    // Never overwrite Opening Trainer guide arrows with Stockfish hints
    if (trainerActive) return;

    const legal = generateLegalMoves(state);
    if (legal.length === 0) {
      top3Moves = [];
      renderTop3Panel();
      drawBoardArrows();
      return;
    }

    if (sfReady && sfWorker) {
      sfMode = 'hints';
      sfHintResults = {};
      sfWorker.postMessage('stop');
      // Always unlock 100% full strength for player hints
      sfWorker.postMessage('setoption name UCI_LimitStrength value false');
      sfWorker.postMessage('setoption name MultiPV value 3');
      sfWorker.postMessage('position fen ' + stateToFen(state));
      sfWorker.postMessage('go depth 14');
    } else {
      top3Moves = computeFallbackTop3(state, 3);
      renderTop3Panel();
      drawBoardArrows();
    }
  }

  function requestAiMove() {
    if (trainerActive || aiThinking) return;
    const legal = generateLegalMoves(state);
    if (legal.length === 0) return;

    aiThinking = true;
    const statusEl = document.getElementById('gameStatus');
    if (statusEl) statusEl.textContent = `AI (${aiElo} ELO) thinking...`;

    if (sfReady && sfWorker) {
      sfMode = 'ai';
      sfWorker.postMessage('stop');
      sfWorker.postMessage('setoption name MultiPV value 1');
      if (aiElo >= 2800) {
        sfWorker.postMessage('setoption name UCI_LimitStrength value false');
      } else {
        const clampedElo = Math.max(1320, Math.min(2850, aiElo));
        sfWorker.postMessage('setoption name UCI_LimitStrength value true');
        sfWorker.postMessage('setoption name UCI_Elo value ' + clampedElo);
      }
      sfWorker.postMessage('position fen ' + stateToFen(state));
      const depth = aiElo <= 1000 ? 3 : aiElo <= 1400 ? 6 : aiElo <= 1800 ? 10 : 14;
      sfResolveAi = function (bestUci) {
        aiThinking = false;
        let moveObj = uciToMoveObj(bestUci);
        // Add slight human inaccuracy for sub-1320 settings
        if (aiElo < 1320 && Math.random() < 0.35) {
          const all = generateLegalMoves(state);
          moveObj = all[Math.floor(Math.random() * all.length)];
        }
        if (moveObj) executeMove(moveObj, false);
      };
      sfWorker.postMessage('go depth ' + depth);
    } else {
      setTimeout(() => {
        aiThinking = false;
        const depth = aiElo <= 1100 ? 2 : 3;
        const cands = computeFallbackTop3(state, depth);
        if (cands.length > 0) {
          let pick = cands[0].move;
          if (aiElo <= 1000 && cands.length > 1 && Math.random() < 0.45) {
            pick = cands[Math.min(cands.length - 1, Math.floor(Math.random() * 3))].move;
          }
          executeMove(pick, false);
        }
      }, 220);
    }
  }

  // --- Lightweight Minimax Fallback ---
  const PIECE_VALS = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };
  const PST_CENTER = [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 5, 5, 5, 5, 5, 5, 0],
    [0, 5, 15, 20, 20, 15, 5, 0],
    [0, 5, 20, 30, 30, 20, 5, 0],
    [0, 5, 20, 30, 30, 20, 5, 0],
    [0, 5, 15, 20, 20, 15, 5, 0],
    [0, 5, 5, 5, 5, 5, 5, 0],
    [0, 0, 0, 0, 0, 0, 0, 0]
  ];

  function evalBoard(board) {
    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) continue;
        const val = PIECE_VALS[p[1]] + (p[1] !== 'K' ? PST_CENTER[r][c] : 0);
        score += p[0] === 'w' ? val : -val;
      }
    }
    return score;
  }

  function minimax(st, depth, alpha, beta, maximizing) {
    const legal = generateLegalMoves(st);
    if (depth === 0 || legal.length === 0) {
      if (legal.length === 0) {
        if (inCheck(st.board, st.turn)) return maximizing ? -99999 : 99999;
        return 0;
      }
      return evalBoard(st.board);
    }
    if (maximizing) {
      let maxEval = -Infinity;
      for (const m of legal) {
        const ev = minimax(applyMoveToStateLite(st, m), depth - 1, alpha, beta, false);
        if (ev > maxEval) maxEval = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const m of legal) {
        const ev = minimax(applyMoveToStateLite(st, m), depth - 1, alpha, beta, true);
        if (ev < minEval) minEval = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  function computeFallbackTop3(st, depth) {
    const legal = generateLegalMoves(st);
    const isMax = st.turn === 'w';
    const scored = legal.map(m => {
      const nextLite = applyMoveToStateLite(st, m);
      const val = minimax(nextLite, depth - 1, -Infinity, Infinity, !isMax);
      const nextFull = applyMoveToState(st, m);
      const san = nextFull.history[nextFull.history.length - 1].san;
      return {
        move: m,
        san,
        raw: val,
        scoreText: (val >= 0 ? '+' : '') + (val / 100).toFixed(2)
      };
    });
    scored.sort((a, b) => isMax ? b.raw - a.raw : a.raw - b.raw);
    return scored.slice(0, 3);
  }

  // --- Opening Trainer Logic ---
  function getAllOpenings() {
    const base = (typeof CHESS_OPENINGS !== 'undefined') ? CHESS_OPENINGS : {};
    return { ...base, ...customOpenings };
  }

  function populateOpeningSelect() {
    const sel = document.getElementById('openingSelect');
    if (!sel) return;
    const all = getAllOpenings();
    const prev = sel.value;
    sel.innerHTML = '<option value="">-- Choose an Opening --</option>';
    Object.keys(all).forEach(key => {
      const opt = document.createElement('option');
      opt.value = key;
      const sideLabel = all[key].side === 'black' ? ' (Black)' : ' (White)';
      opt.textContent = all[key].name + sideLabel;
      sel.appendChild(opt);
    });
    if (prev && all[prev]) sel.value = prev;
  }

  function populateVariationSelect(openingKey) {
    const varSel = document.getElementById('variationSelect');
    if (!varSel) return;
    const all = getAllOpenings();
    varSel.innerHTML = '';
    if (!openingKey || !all[openingKey]) {
      varSel.innerHTML = '<option value="0">Main Line</option>';
      return;
    }
    all[openingKey].variations.forEach((v, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = v.name;
      varSel.appendChild(opt);
    });
  }

  function getActiveTrainerVariation() {
    const all = getAllOpenings();
    if (!currentOpeningKey || !all[currentOpeningKey]) return null;
    return all[currentOpeningKey].variations[currentVarIndex] || null;
  }

  function startTrainerLine(openingKey, varIdx) {
    const all = getAllOpenings();
    if (!openingKey || !all[openingKey]) {
      trainerActive = false;
      updateTrainerUI('Select an opening above to begin step-by-step training.');
      renderBoard();
      requestTop3Analysis();
      return;
    }

    currentOpeningKey = openingKey;
    currentVarIndex = parseInt(varIdx || 0, 10);
    trainerActive = true;
    trainerStepIndex = 0;

    // Reset board to fresh starting position
    state = {
      board: cloneBoard(INITIAL_BOARD),
      turn: 'w',
      castling: { wK: true, wQ: true, bK: true, bQ: true },
      ep: null,
      halfmove: 0,
      fullmove: 1,
      history: []
    };
    selectedSq = null;
    legalMovesCache = [];
    top3Moves = [];

    const openingObj = all[openingKey];
    const desiredSide = openingObj.side === 'black' ? 'b' : 'w';
    playerColor = desiredSide;
    flipped = (desiredSide === 'b');

    const sideSel = document.getElementById('sideSelect');
    if (sideSel) sideSel.value = desiredSide;

    const variation = getActiveTrainerVariation();
    if (!variation || !variation.moves || variation.moves.length === 0) return;

    // If playing as Black, auto-play White's first move (index 0) and advance trainerStepIndex to 1
    if (playerColor === 'b') {
      const firstBookMove = variation.moves[0];
      const matched = findMoveFromBookStep(state, firstBookMove);
      if (matched) {
        state = applyMoveToState(state, matched);
        trainerStepIndex = 1;
      }
    }

    renderBoard();
    renderTop3Panel();
    updateTrainerStepDisplay();
    // Explicitly draw the trainer arrow after board and flip state are settled
    drawBoardArrows();
  }

  function findMoveFromBookStep(st, stepObj) {
    const legal = generateLegalMoves(st);
    if (stepObj.from && stepObj.to) {
      const exact = legal.find(m => m.from === stepObj.from && m.to === stepObj.to);
      if (exact) return exact;
    }
    if (stepObj.san) {
      const cleanTarget = stepObj.san.replace(/[+#?!]/g, '');
      for (const m of legal) {
        const testNext = applyMoveToState(st, m);
        const testSan = testNext.history[testNext.history.length - 1].san.replace(/[+#?!]/g, '');
        if (testSan === cleanTarget) return m;
      }
    }
    return null;
  }

  function updateTrainerStepDisplay(customFeedback) {
    const variation = getActiveTrainerVariation();
    if (!variation) return;

    if (trainerStepIndex >= variation.moves.length) {
      updateTrainerUI(
        `<strong>Line Complete!</strong> You finished <em>${variation.name}</em>. Tap "Reset Line" to drill again or pick another variation.`
      );
      drawBoardArrows();
      return;
    }

    const currentStep = variation.moves[trainerStepIndex];
    const prevNote = trainerStepIndex > 0 ? variation.moves[trainerStepIndex - 1].note : '';
    const moveNum = Math.floor(trainerStepIndex / 2) + 1;
    const turnLabel = state.turn === 'w' ? `${moveNum}.` : `${moveNum}...`;

    let msg = '';
    if (customFeedback) {
      msg += `<div class="trainer-feedback">${customFeedback}</div>`;
    }
    if (prevNote && trainerStepIndex > 0) {
      msg += `<div class="trainer-prev-note"><strong>Opponent played:</strong> ${prevNote}</div>`;
    }
    if (trainerMode === 'learn') {
      msg += `<div><strong>Your turn (${turnLabel} ${currentStep.san}):</strong> ${currentStep.note || 'Follow the green arrow.'}</div>`;
    } else {
      msg += `<div><strong>Memory Drill (${turnLabel} ?):</strong> Play your next book move from memory!</div>`;
    }
    updateTrainerUI(msg);
  }

  function updateTrainerUI(html) {
    const box = document.getElementById('trainerNote');
    if (box) box.innerHTML = html;
  }

  function handleTrainerUserMove(moveObj) {
    const variation = getActiveTrainerVariation();
    if (!variation || trainerStepIndex >= variation.moves.length) {
      executeMove(moveObj, false);
      return;
    }

    const expected = variation.moves[trainerStepIndex];
    const expectedMove = findMoveFromBookStep(state, expected);

    const isMatch = expectedMove &&
      moveObj.from === expectedMove.from &&
      moveObj.to === expectedMove.to &&
      (moveObj.promo || '') === (expectedMove.promo || '');

    if (!isMatch) {
      const playedNext = applyMoveToState(state, moveObj);
      const playedSan = playedNext.history[playedNext.history.length - 1].san;
      selectedSq = null;
      legalMovesCache = [];
      renderBoard();
      drawBoardArrows();
      updateTrainerStepDisplay(
        `Not quite! You played <strong>${playedSan}</strong>, but the book move is <strong>${expected.san}</strong>.`
      );
      return;
    }

    // Valid book move played by user!
    state = applyMoveToState(state, moveObj);
    trainerStepIndex++;
    selectedSq = null;
    legalMovesCache = [];
    renderBoard();
    drawBoardArrows();

    // Check if opponent has a book reply next
    if (trainerStepIndex < variation.moves.length && state.turn !== playerColor) {
      const oppStep = variation.moves[trainerStepIndex];
      updateTrainerUI(`<strong>Good move (${expected.san})!</strong> ${expected.note || ''}<br><em>Opponent replying...</em>`);
      setTimeout(() => {
        if (!trainerActive) return;
        const oppMove = findMoveFromBookStep(state, oppStep);
        if (oppMove) {
          state = applyMoveToState(state, oppMove);
          trainerStepIndex++;
          renderBoard();
          updateTrainerStepDisplay();
          // Redraw green guide arrow for the user's NEXT move
          drawBoardArrows();
        }
      }, 380);
    } else {
      updateTrainerStepDisplay();
      drawBoardArrows();
    }
  }

  // --- Core Move Execution & Board Rendering ---
  function executeMove(moveObj, triggerAi) {
    state = applyMoveToState(state, moveObj);
    selectedSq = null;
    legalMovesCache = [];
    renderBoard();

    const legal = generateLegalMoves(state);
    const statusEl = document.getElementById('gameStatus');
    if (legal.length === 0) {
      top3Moves = [];
      renderTop3Panel();
      drawBoardArrows();
      if (inCheck(state.board, state.turn)) {
        const winner = state.turn === 'w' ? 'Black' : 'White';
        if (statusEl) statusEl.textContent = `Checkmate! ${winner} wins.`;
      } else {
        if (statusEl) statusEl.textContent = 'Draw by stalemate.';
      }
      return;
    }

    if (statusEl) {
      statusEl.textContent = (state.turn === 'w' ? 'White' : 'Black') + ' to move' +
        (inCheck(state.board, state.turn) ? ' (Check!)' : '');
    }

    if (triggerAi && state.turn !== playerColor) {
      top3Moves = [];
      renderTop3Panel();
      drawBoardArrows();
      requestAiMove();
    } else {
      requestTop3Analysis();
    }
  }

  function onSquareClick(sq) {
    if (aiThinking) return;
    if (!trainerActive && state.turn !== playerColor) return;
    if (trainerActive && state.turn !== playerColor) return;

    if (selectedSq) {
      const chosen = legalMovesCache.find(m => m.to === sq);
      if (chosen) {
        if (trainerActive) {
          handleTrainerUserMove(chosen);
        } else {
          executeMove(chosen, true);
        }
        return;
      }
    }

    const coords = sqToCoords(sq);
    const p = coords ? state.board[coords.r][coords.c] : null;
    if (p && pieceColor(p) === state.turn) {
      selectedSq = sq;
      legalMovesCache = generateLegalMoves(state).filter(m => m.from === sq);
    } else {
      selectedSq = null;
      legalMovesCache = [];
    }
    renderBoard();
    drawBoardArrows();
  }

  function renderBoard() {
    const boardEl = document.getElementById('chessBoard');
    if (!boardEl) return;
    boardEl.innerHTML = '';

    const lastMove = state.history.length > 0 ? state.history[state.history.length - 1] : null;
    const legalTargets = new Set(legalMovesCache.map(m => m.to));

    for (let visualR = 0; visualR < 8; visualR++) {
      for (let visualC = 0; visualC < 8; visualC++) {
        const r = flipped ? 7 - visualR : visualR;
        const c = flipped ? 7 - visualC : visualC;
        const sq = coordsToSq(r, c);
        const isLight = (r + c) % 2 === 0;

        const cell = document.createElement('div');
        cell.className = 'sq ' + (isLight ? 'light' : 'dark');
        cell.dataset.sq = sq;

        if (selectedSq === sq) cell.classList.add('selected');
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) cell.classList.add('last-move');
        if (legalTargets.has(sq)) cell.classList.add('legal-target');

        const p = state.board[r][c];
        if (p) {
          const span = document.createElement('span');
          span.className = 'piece ' + (p[0] === 'w' ? 'white-piece' : 'black-piece');
          span.textContent = UNICODE_PIECES[p];
          cell.appendChild(span);
        }

        if (visualC === 0) {
          const rankLbl = document.createElement('span');
          rankLbl.className = 'coord-rank';
          rankLbl.textContent = 8 - r;
          cell.appendChild(rankLbl);
        }
        if (visualR === 7) {
          const fileLbl = document.createElement('span');
          fileLbl.className = 'coord-file';
          fileLbl.textContent = String.fromCharCode(97 + c);
          cell.appendChild(fileLbl);
        }

        cell.addEventListener('click', () => onSquareClick(sq));
        boardEl.appendChild(cell);
      }
    }
  }

  function sqCenterPercent(sq) {
    const cObj = sqToCoords(sq);
    if (!cObj) return null;
    const visualR = flipped ? 7 - cObj.r : cObj.r;
    const visualC = flipped ? 7 - cObj.c : cObj.c;
    return {
      x: (visualC + 0.5) * 12.5,
      y: (visualR + 0.5) * 12.5
    };
  }

  function drawBoardArrows() {
    const svg = document.getElementById('arrowOverlay');
    if (!svg) return;
    svg.innerHTML = '';

    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const colors = [
      { id: 'arrow-green', fill: '#16a34a' },
      { id: 'arrow-blue', fill: '#2563eb' },
      { id: 'arrow-purple', fill: '#9333ea' }
    ];
    colors.forEach(col => {
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
      marker.setAttribute('id', col.id);
      marker.setAttribute('markerWidth', '4');
      marker.setAttribute('markerHeight', '4');
      marker.setAttribute('refX', '2.5');
      marker.setAttribute('refY', '2');
      marker.setAttribute('orient', 'auto');
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      poly.setAttribute('points', '0 0, 4 2, 0 4');
      poly.setAttribute('fill', col.fill);
      marker.appendChild(poly);
      defs.appendChild(marker);
    });
    svg.appendChild(defs);

    // If Opening Trainer is active, ONLY draw the green guide arrow for the current book step
    if (trainerActive) {
      if (trainerMode !== 'learn') return;
      const variation = getActiveTrainerVariation();
      if (!variation || trainerStepIndex >= variation.moves.length) return;
      if (state.turn !== playerColor) return;

      const step = variation.moves[trainerStepIndex];
      let fromSq = step.from;
      let toSq = step.to;
      if (!fromSq || !toSq) {
        const resolved = findMoveFromBookStep(state, step);
        if (resolved) {
          fromSq = resolved.from;
          toSq = resolved.to;
        }
      }
      if (fromSq && toSq) {
        appendArrowLine(svg, fromSq, toSq, '#16a34a', 'url(#arrow-green)', 0.92, 2.2);
      }
      return;
    }

    // Standard Game Mode: Draw Top 3 Stockfish Arrows
    const styles = [
      { color: '#16a34a', marker: 'url(#arrow-green)', opacity: 0.9, width: 2.1 },
      { color: '#2563eb', marker: 'url(#arrow-blue)', opacity: 0.72, width: 1.6 },
      { color: '#9333ea', marker: 'url(#arrow-purple)', opacity: 0.62, width: 1.3 }
    ];

    for (let i = top3Moves.length - 1; i >= 0; i--) {
      const item = top3Moves[i];
      const st = styles[i] || styles[2];
      appendArrowLine(svg, item.move.from, item.move.to, st.color, st.marker, st.opacity, st.width);
    }
  }

  function appendArrowLine(svg, fromSq, toSq, color, markerUrl, opacity, strokeWidth) {
    const p1 = sqCenterPercent(fromSq);
    const p2 = sqCenterPercent(toSq);
    if (!p1 || !p2) return;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.1) return;

    const shorten = 3.2;
    const endX = p2.x - (dx / len) * shorten;
    const endY = p2.y - (dy / len) * shorten;

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', p1.x);
    line.setAttribute('y1', p1.y);
    line.setAttribute('x2', endX);
    line.setAttribute('y2', endY);
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', strokeWidth);
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('opacity', opacity);
    line.setAttribute('marker-end', markerUrl);
    svg.appendChild(line);
  }

  function renderTop3Panel() {
    const container = document.getElementById('topMovesList');
    if (!container) return;
    if (trainerActive) {
      container.innerHTML = '<div class="muted-msg">Opening Trainer active — follow the guide notes below.</div>';
      return;
    }
    if (!top3Moves || top3Moves.length === 0) {
      container.innerHTML = '<div class="muted-msg">Calculating top lines...</div>';
      return;
    }
    const badges = ['Best', '2nd', '3rd'];
    const classes = ['move-card best', 'move-card second', 'move-card third'];
    container.innerHTML = '';
    top3Moves.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.className = classes[idx] || 'move-card';
      btn.innerHTML = `<span class="rank-tag">${badges[idx]}</span> <strong>${item.san}</strong> <span class="eval-tag">${item.scoreText}</span>`;
      btn.addEventListener('click', () => {
        if (state.turn === playerColor && !aiThinking) {
          executeMove(item.move, true);
        }
      });
      container.appendChild(btn);
    });
  }

  // --- Controls & Event Wiring ---
  function resetGame() {
    trainerActive = false;
    const openingSel = document.getElementById('openingSelect');
    if (openingSel) openingSel.value = '';
    state = {
      board: cloneBoard(INITIAL_BOARD),
      turn: 'w',
      castling: { wK: true, wQ: true, bK: true, bQ: true },
      ep: null,
      halfmove: 0,
      fullmove: 1,
      history: []
    };
    selectedSq = null;
    legalMovesCache = [];
    top3Moves = [];
    flipped = (playerColor === 'b');
    renderBoard();
    drawBoardArrows();
    updateTrainerUI('Select an opening above to practice step-by-step lines.');

    if (playerColor === 'b') {
      requestAiMove();
    } else {
      requestTop3Analysis();
    }
  }

  function undoMove() {
    if (aiThinking || state.history.length === 0) return;

    if (trainerActive) {
      // Step back in trainer
      if (state.history.length >= 2 && trainerStepIndex >= 2) {
        const prev = state.history[state.history.length - 2].snapshot;
        state = prev;
        trainerStepIndex -= 2;
      } else {
        startTrainerLine(currentOpeningKey, currentVarIndex);
        return;
      }
      selectedSq = null;
      legalMovesCache = [];
      renderBoard();
      updateTrainerStepDisplay();
      drawBoardArrows();
      return;
    }

    // Undo full round (player + AI) if possible
    if (state.history.length >= 2 && state.turn === playerColor) {
      state = state.history[state.history.length - 2].snapshot;
    } else {
      state = state.history[state.history.length - 1].snapshot;
    }
    selectedSq = null;
    legalMovesCache = [];
    renderBoard();
    requestTop3Analysis();
  }

  function importCustomPgn() {
    const nameInput = document.getElementById('customOpeningName');
    const sideInput = document.getElementById('customOpeningSide');
    const pgnInput = document.getElementById('customPgnInput');
    if (!pgnInput) return;

    const raw = pgnInput.value.trim();
    if (!raw) return;

    const name = (nameInput && nameInput.value.trim()) || 'Custom Opening';
    const side = (sideInput && sideInput.value) || 'white';

    // Strip move numbers & comments, parse SAN tokens
    const cleaned = raw
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\d+\.(\.\.)?/g, ' ')
      .trim();
    const tokens = cleaned.split(/\s+/).filter(t => t && !['1-0', '0-1', '1/2-1/2', '*'].includes(t));

    let tempSt = {
      board: cloneBoard(INITIAL_BOARD),
      turn: 'w',
      castling: { wK: true, wQ: true, bK: true, bQ: true },
      ep: null,
      halfmove: 0,
      fullmove: 1,
      history: []
    };

    const parsedMoves = [];
    for (const sanTok of tokens) {
      const m = findMoveFromBookStep(tempSt, { san: sanTok });
      if (!m) break;
      parsedMoves.push({
        from: m.from,
        to: m.to,
        san: sanTok,
        note: 'Custom imported book move.'
      });
      tempSt = applyMoveToState(tempSt, m);
    }

    if (parsedMoves.length === 0) {
      alert('Could not parse moves. Enter standard SAN moves like: 1. e4 e5 2. Nf3 Nc6');
      return;
    }

    const key = 'custom_' + Date.now();
    customOpenings[key] = {
      name,
      side,
      variations: [{ name: 'Imported Line', moves: parsedMoves }]
    };

    try {
      localStorage.setItem('chess_custom_openings', JSON.stringify(customOpenings));
    } catch (e) {}

    populateOpeningSelect();
    const openingSel = document.getElementById('openingSelect');
    if (openingSel) {
      openingSel.value = key;
      populateVariationSelect(key);
      startTrainerLine(key, 0);
    }
    pgnInput.value = '';
  }

  document.addEventListener('DOMContentLoaded', () => {
    populateOpeningSelect();

    const eloSel = document.getElementById('eloSelect');
    if (eloSel) {
      aiElo = parseInt(eloSel.value, 10) || 1500;
      eloSel.addEventListener('change', () => {
        aiElo = parseInt(eloSel.value, 10) || 1500;
      });
    }

    const sideSel = document.getElementById('sideSelect');
    if (sideSel) {
      sideSel.addEventListener('change', () => {
        playerColor = sideSel.value;
        flipped = (playerColor === 'b');
        if (!trainerActive) resetGame();
      });
    }

    const flipBtn = document.getElementById('flipBtn');
    if (flipBtn) {
      flipBtn.addEventListener('click', () => {
        flipped = !flipped;
        renderBoard();
        drawBoardArrows();
      });
    }

    const undoBtn = document.getElementById('undoBtn');
    if (undoBtn) undoBtn.addEventListener('click', undoMove);

    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', resetGame);

    const openingSel = document.getElementById('openingSelect');
    const varSel = document.getElementById('variationSelect');
    if (openingSel) {
      openingSel.addEventListener('change', () => {
        const key = openingSel.value;
        populateVariationSelect(key);
        startTrainerLine(key, 0);
      });
    }
    if (varSel) {
      varSel.addEventListener('change', () => {
        if (openingSel && openingSel.value) {
          startTrainerLine(openingSel.value, varSel.value);
        }
      });
    }

    const modeLearnBtn = document.getElementById('modeLearnBtn');
    const modePracticeBtn = document.getElementById('modePracticeBtn');
    if (modeLearnBtn && modePracticeBtn) {
      modeLearnBtn.addEventListener('click', () => {
        trainerMode = 'learn';
        modeLearnBtn.classList.add('active');
        modePracticeBtn.classList.remove('active');
        if (trainerActive) {
          updateTrainerStepDisplay();
          drawBoardArrows();
        }
      });
      modePracticeBtn.addEventListener('click', () => {
        trainerMode = 'practice';
        modePracticeBtn.classList.add('active');
        modeLearnBtn.classList.remove('active');
        if (trainerActive) {
          updateTrainerStepDisplay();
          drawBoardArrows();
        }
      });
    }

    const resetLineBtn = document.getElementById('resetLineBtn');
    if (resetLineBtn) {
      resetLineBtn.addEventListener('click', () => {
        if (currentOpeningKey) startTrainerLine(currentOpeningKey, currentVarIndex);
      });
    }

    const exitTrainerBtn = document.getElementById('exitTrainerBtn');
    if (exitTrainerBtn) {
      exitTrainerBtn.addEventListener('click', resetGame);
    }

    const importBtn = document.getElementById('importPgnBtn');
    if (importBtn) importBtn.addEventListener('click', importCustomPgn);

    renderBoard();
    initStockfish();
    requestTop3Analysis();
  });
})();
