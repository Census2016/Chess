// Chess Assistant & Opening Trainer - Crash-Proof Core Logic

const UNICODE_PIECES = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
};

const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// State
let board = [];
let turn = 'w';
let playerColor = 'w';
let flipped = false;
let selectedSquare = null;
let legalMoves = [];
let moveHistory = [];
let castling = { wK: true, wQ: true, bK: true, bQ: true };
let enPassantTarget = null;
let currentTab = 'play';
let currentArrows = [];

// Trainer State
let trainerActive = false;
let trainerMode = 'learn'; // 'learn' or 'practice'
let currentOpeningKey = null;
let currentLineIndex = 0;
let trainerStepIndex = 0;

// Stockfish State
let sfWorker = null;
let sfReady = false;
let sfMode = 'hint'; // 'hint' or 'ai'
let sfCandidates = {};
let sfTimeout = null;

function initBoardState() {
  board = [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR']
  ];
  turn = 'w';
  selectedSquare = null;
  legalMoves = [];
  moveHistory = [];
  castling = { wK: true, wQ: true, bK: true, bQ: true };
  enPassantTarget = null;
  currentArrows = [];
}

function sqToCoords(sq) {
  const file = sq.charCodeAt(0) - 97;
  const rank = 8 - parseInt(sq[1], 10);
  return { r: rank, c: file };
}

function coordsToSq(r, c) {
  return String.fromCharCode(97 + c) + (8 - r);
}

function cloneState() {
  return {
    board: board.map(row => [...row]),
    turn,
    castling: { ...castling },
    enPassantTarget: enPassantTarget ? { ...enPassantTarget } : null
  };
}

function restoreState(st) {
  board = st.board.map(row => [...row]);
  turn = st.turn;
  castling = { ...st.castling };
  enPassantTarget = st.enPassantTarget ? { ...st.enPassantTarget } : null;
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function getPseudoMoves(b, side, cast, ep) {
  const moves = [];
  const opp = side === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || p[0] !== side) continue;
      const type = p[1];
      if (type === 'P') {
        const dir = side === 'w' ? -1 : 1;
        const startRank = side === 'w' ? 6 : 1;
        const promoRank = side === 'w' ? 0 : 7;
        if (inBounds(r + dir, c) && !b[r + dir][c]) {
          moves.push({ from: { r, c }, to: { r: r + dir, c }, promo: (r + dir === promoRank) ? 'Q' : null });
          if (r === startRank && !b[r + 2 * dir][c]) {
            moves.push({ from: { r, c }, to: { r: r + 2 * dir, c }, doublePawn: true });
          }
        }
        for (const dc of [-1, 1]) {
          const nr = r + dir, nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          if (b[nr][nc] && b[nr][nc][0] === opp) {
            moves.push({ from: { r, c }, to: { r: nr, c: nc }, promo: (nr === promoRank) ? 'Q' : null });
          } else if (ep && ep.r === nr && ep.c === nc) {
            moves.push({ from: { r, c }, to: { r: nr, c: nc }, enPassant: true });
          }
        }
      } else if (type === 'N') {
        for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
          const nr = r + dr, nc = c + dc;
          if (inBounds(nr, nc) && (!b[nr][nc] || b[nr][nc][0] === opp)) {
            moves.push({ from: { r, c }, to: { r: nr, c: nc } });
          }
        }
      } else if (type === 'K') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const nr = r + dr, nc = c + dc;
            if (inBounds(nr, nc) && (!b[nr][nc] || b[nr][nc][0] === opp)) {
              moves.push({ from: { r, c }, to: { r: nr, c: nc } });
            }
          }
        }
        if (side === 'w' && r === 7 && c === 4) {
          if (cast.wK && !b[7][5] && !b[7][6] && b[7][7] === 'wR') {
            moves.push({ from: { r: 7, c: 4 }, to: { r: 7, c: 6 }, castle: 'K' });
          }
          if (cast.wQ && !b[7][3] && !b[7][2] && !b[7][1] && b[7][0] === 'wR') {
            moves.push({ from: { r: 7, c: 4 }, to: { r: 7, c: 2 }, castle: 'Q' });
          }
        } else if (side === 'b' && r === 0 && c === 4) {
          if (cast.bK && !b[0][5] && !b[0][6] && b[0][7] === 'bR') {
            moves.push({ from: { r: 0, c: 4 }, to: { r: 0, c: 6 }, castle: 'K' });
          }
          if (cast.bQ && !b[0][3] && !b[0][2] && !b[0][1] && b[0][0] === 'bR') {
            moves.push({ from: { r: 0, c: 4 }, to: { r: 0, c: 2 }, castle: 'Q' });
          }
        }
      } else {
        const dirs = [];
        if (type === 'R' || type === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
        if (type === 'B' || type === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr, nc = c + dc;
          while (inBounds(nr, nc)) {
            if (!b[nr][nc]) {
              moves.push({ from: { r, c }, to: { r: nr, c: nc } });
            } else {
              if (b[nr][nc][0] === opp) moves.push({ from: { r, c }, to: { r: nr, c: nc } });
              break;
            }
            nr += dr; nc += dc;
          }
        }
      }
    }
  }
  return moves;
}

function isKingInCheck(b, side) {
  let kr = -1, kc = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c] === side + 'K') { kr = r; kc = c; break; }
    }
  }
  if (kr === -1) return true;
  const opp = side === 'w' ? 'b' : 'w';
  const oppMoves = getPseudoMoves(b, opp, { wK: false, wQ: false, bK: false, bQ: false }, null);
  return oppMoves.some(m => m.to.r === kr && m.to.c === kc);
}

function applyMoveToState(st, move) {
  const nb = st.board.map(row => [...row]);
  const ncast = { ...st.castling };
  let nep = null;
  const piece = nb[move.from.r][move.from.c];
  const side = piece[0];

  nb[move.to.r][move.to.c] = move.promo ? side + move.promo : piece;
  nb[move.from.r][move.from.c] = null;

  if (move.enPassant) {
    nb[move.from.r][move.to.c] = null;
  }
  if (move.doublePawn) {
    nep = { r: (move.from.r + move.to.r) / 2, c: move.from.c };
  }
  if (move.castle === 'K') {
    const row = side === 'w' ? 7 : 0;
    nb[row][5] = side + 'R';
    nb[row][7] = null;
  } else if (move.castle === 'Q') {
    const row = side === 'w' ? 7 : 0;
    nb[row][3] = side + 'R';
    nb[row][0] = null;
  }

  if (piece === 'wK') { ncast.wK = false; ncast.wQ = false; }
  if (piece === 'bK') { ncast.bK = false; ncast.bQ = false; }
  if (move.from.r === 7 && move.from.c === 0) ncast.wQ = false;
  if (move.from.r === 7 && move.from.c === 7) ncast.wK = false;
  if (move.from.r === 0 && move.from.c === 0) ncast.bQ = false;
  if (move.from.r === 0 && move.from.c === 7) ncast.bK = false;

  return {
    board: nb,
    turn: side === 'w' ? 'b' : 'w',
    castling: ncast,
    enPassantTarget: nep
  };
}

function generateLegalMoves(st = null) {
  const state = st || cloneState();
  const pseudo = getPseudoMoves(state.board, state.turn, state.castling, state.enPassantTarget);
  const legal = [];
  for (const m of pseudo) {
    if (m.castle) {
      if (isKingInCheck(state.board, state.turn)) continue;
      const midC = m.castle === 'K' ? 5 : 3;
      const midBoard = state.board.map(r => [...r]);
      midBoard[m.from.r][midC] = state.turn + 'K';
      midBoard[m.from.r][4] = null;
      if (isKingInCheck(midBoard, state.turn)) continue;
    }
    const next = applyMoveToState(state, m);
    if (!isKingInCheck(next.board, state.turn)) {
      legal.push(m);
    }
  }
  return legal;
}

function evaluateBoard(b) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      const val = PIECE_VALUES[p[1].toLowerCase()] || 0;
      const centerBonus = (3.5 - Math.abs(3.5 - r)) + (3.5 - Math.abs(3.5 - c));
      const total = val + centerBonus * 4;
      score += p[0] === 'w' ? total : -total;
    }
  }
  return score;
}

function minimax(st, depth, alpha, beta, maximizing) {
  if (depth === 0) return evaluateBoard(st.board);
  const moves = generateLegalMoves(st);
  if (moves.length === 0) {
    if (isKingInCheck(st.board, st.turn)) return maximizing ? -99999 : 99999;
    return 0;
  }
  if (maximizing) {
    let maxEval = -Infinity;
    for (const m of moves) {
      const ev = minimax(applyMoveToState(st, m), depth - 1, alpha, beta, false);
      maxEval = Math.max(maxEval, ev);
      alpha = Math.max(alpha, ev);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const m of moves) {
      const ev = minimax(applyMoveToState(st, m), depth - 1, alpha, beta, true);
      minEval = Math.min(minEval, ev);
      beta = Math.min(beta, ev);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

function getFallbackTopMoves(count = 3) {
  const st = cloneState();
  const moves = generateLegalMoves(st);
  if (!moves.length) return [];
  const isWhite = st.turn === 'w';
  const scored = moves.map(m => {
    const next = applyMoveToState(st, m);
    const score = minimax(next, 2, -Infinity, Infinity, !isWhite);
    return {
      from: coordsToSq(m.from.r, m.from.c),
      to: coordsToSq(m.to.r, m.to.c),
      uci: coordsToSq(m.from.r, m.from.c) + coordsToSq(m.to.r, m.to.c) + (m.promo ? m.promo.toLowerCase() : ''),
      score: isWhite ? score : -score,
      moveObj: m
    };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, count);
}

// Rendering
function renderBoard() {
  const boardEl = document.getElementById('chessboard') || document.getElementById('board');
  if (!boardEl) return;

  boardEl.innerHTML = '';
  boardEl.style.display = 'grid';
  boardEl.style.gridTemplateColumns = 'repeat(8, 1fr)';
  boardEl.style.gridTemplateRows = 'repeat(8, 1fr)';

  const lastMove = moveHistory.length ? moveHistory[moveHistory.length - 1].move : null;

  for (let rowIdx = 0; rowIdx < 8; rowIdx++) {
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const r = flipped ? 7 - rowIdx : rowIdx;
      const c = flipped ? 7 - colIdx : colIdx;
      const sqName = coordsToSq(r, c);
      const isLight = (r + c) % 2 === 0;

      const sqDiv = document.createElement('div');
      sqDiv.className = 'square ' + (isLight ? 'light' : 'dark');
      sqDiv.dataset.sq = sqName;
      sqDiv.style.position = 'relative';
      sqDiv.style.display = 'flex';
      sqDiv.style.alignItems = 'center';
      sqDiv.style.justifyContent = 'center';
      sqDiv.style.backgroundColor = isLight ? '#ebd8b7' : '#a87c51';
      sqDiv.style.userSelect = 'none';
      sqDiv.style.cursor = 'pointer';

      if (selectedSquare && selectedSquare.r === r && selectedSquare.c === c) {
        sqDiv.style.backgroundColor = '#f6f669';
      } else if (lastMove && ((lastMove.from.r === r && lastMove.from.c === c) || (lastMove.to.r === r && lastMove.to.c === c))) {
        sqDiv.style.backgroundColor = isLight ? '#cdd26a' : '#aaa23a';
      }

      const piece = board[r][c];
      if (piece) {
        const span = document.createElement('span');
        const side = piece[0];
        const type = piece[1].toLowerCase();
        span.textContent = UNICODE_PIECES[side][type];
        span.style.fontSize = 'clamp(28px, 8.5vw, 46px)';
        span.style.lineHeight = '1';
        span.style.pointerEvents = 'none';
        if (side === 'w') {
          span.style.color = '#ffffff';
          span.style.textShadow = '-1px -1px 0 #111, 1px -1px 0 #111, -1px 1px 0 #111, 1px 1px 0 #111, 0 2px 3px rgba(0,0,0,0.45)';
        } else {
          span.style.color = '#141414';
          span.style.textShadow = '0 1px 1px rgba(255,255,255,0.35)';
        }
        sqDiv.appendChild(span);
      }

      if (legalMoves.some(m => m.to.r === r && m.to.c === c)) {
        const dot = document.createElement('div');
        dot.style.position = 'absolute';
        dot.style.width = piece ? '82%' : '28%';
        dot.style.height = piece ? '82%' : '28%';
        dot.style.borderRadius = '50%';
        dot.style.border = piece ? '3px solid rgba(20, 85, 30, 0.55)' : 'none';
        dot.style.backgroundColor = piece ? 'transparent' : 'rgba(20, 85, 30, 0.45)';
        dot.style.pointerEvents = 'none';
        sqDiv.appendChild(dot);
      }

      sqDiv.addEventListener('click', () => handleSquareClick(r, c));
      boardEl.appendChild(sqDiv);
    }
  }

  drawArrows(currentArrows);
  updateStatusText();
}

function drawArrows(arrows) {
  currentArrows = arrows || [];
  let svg = document.getElementById('arrow-overlay') || document.getElementById('arrow-layer');
  const container = document.getElementById('board-container') || (document.getElementById('chessboard') && document.getElementById('chessboard').parentElement);

  if (!svg && container) {
    container.style.position = 'relative';
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'arrow-overlay';
    svg.setAttribute('viewBox', '0 0 800 800');
    svg.style.position = 'absolute';
    svg.style.top = '0';
    svg.style.left = '0';
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.pointerEvents = 'none';
    svg.style.zIndex = '10';
    container.appendChild(svg);
  }
  if (!svg) return;

  svg.setAttribute('viewBox', '0 0 800 800');
  svg.innerHTML = '';

  const colors = ['#22c55e', '#3b82f6', '#a855f7'];
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');

  colors.forEach((col, idx) => {
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'arrowhead-' + idx);
    marker.setAttribute('markerWidth', '4');
    marker.setAttribute('markerHeight', '4');
    marker.setAttribute('refX', '2.5');
    marker.setAttribute('refY', '2');
    marker.setAttribute('orient', 'auto');
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    poly.setAttribute('points', '0 0, 4 2, 0 4');
    poly.setAttribute('fill', col);
    marker.appendChild(poly);
    defs.appendChild(marker);
  });
  svg.appendChild(defs);

  currentArrows.forEach((arr, idx) => {
    if (!arr || !arr.from || !arr.to) return;
    const f = sqToCoords(arr.from);
    const t = sqToCoords(arr.to);
    const fc = flipped ? 7 - f.c : f.c;
    const fr = flipped ? 7 - f.r : f.r;
    const tc = flipped ? 7 - t.c : t.c;
    const tr = flipped ? 7 - t.r : t.r;

    const x1 = fc * 100 + 50;
    const y1 = fr * 100 + 50;
    const x2 = tc * 100 + 50;
    const y2 = tr * 100 + 50;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;

    const sx = x1 + ux * 18;
    const sy = y1 + uy * 18;
    const ex = x2 - ux * 28;
    const ey = y2 - uy * 28;

    const colorIdx = arr.colorIdx !== undefined ? arr.colorIdx : Math.min(idx, 2);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', sx);
    line.setAttribute('y1', sy);
    line.setAttribute('x2', ex);
    line.setAttribute('y2', ey);
    line.setAttribute('stroke', colors[colorIdx]);
    line.setAttribute('stroke-width', idx === 0 ? '16' : '12');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('opacity', idx === 0 ? '0.88' : '0.68');
    line.setAttribute('marker-end', 'url(#arrowhead-' + colorIdx + ')');
    svg.appendChild(line);
  });
}

function updateStatusText() {
  const statusEl = document.getElementById('status-text') || document.getElementById('turn-indicator');
  if (!statusEl) return;
  const moves = generateLegalMoves();
  if (moves.length === 0) {
    if (isKingInCheck(board, turn)) {
      statusEl.textContent = (turn === 'w' ? 'Black' : 'White') + ' wins by Checkmate!';
    } else {
      statusEl.textContent = 'Game Drawn by Stalemate';
    }
    return;
  }
  statusEl.textContent = (turn === 'w' ? 'White' : 'Black') + ' to move';
}

function executeMove(move) {
  const prevState = cloneState();
  const next = applyMoveToState(prevState, move);
  restoreState(next);
  moveHistory.push({ state: prevState, move });
  selectedSquare = null;
  legalMoves = [];
}

function handleSquareClick(r, c) {
  if (trainerActive) {
    handleTrainerClick(r, c);
    return;
  }
  if (turn !== playerColor) return;

  const chosen = legalMoves.find(m => m.to.r === r && m.to.c === c);
  if (chosen) {
    executeMove(chosen);
    currentArrows = [];
    renderBoard();
    setTimeout(() => triggerAIMove(), 120);
    return;
  }

  const p = board[r][c];
  if (p && p[0] === playerColor) {
    selectedSquare = { r, c };
    legalMoves = generateLegalMoves().filter(m => m.from.r === r && m.from.c === c);
  } else {
    selectedSquare = null;
    legalMoves = [];
  }
  renderBoard();
}

// Stockfish & Analysis
function initStockfish() {
  const badge = document.getElementById('engine-badge') || document.getElementById('engine-status');
  try {
    if (typeof Worker === 'undefined') throw new Error('No WebWorker');
    sfWorker = new Worker('stockfish-19-lite-single.js');
    sfWorker.onmessage = handleStockfishMessage;
    sfWorker.onerror = () => {
      sfReady = false;
      if (badge) badge.textContent = 'Lite JS Engine (Active)';
      requestTopMoves();
    };
    sfWorker.postMessage('uci');
    setTimeout(() => {
      if (!sfReady && badge) {
        badge.textContent = 'Lite JS Engine (Active)';
        requestTopMoves();
      }
    }, 2500);
  } catch (e) {
    sfReady = false;
    if (badge) badge.textContent = 'Lite JS Engine (Active)';
    requestTopMoves();
  }
}

function boardToFEN() {
  let fen = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) { fen += empty; empty = 0; }
        const ch = p[1];
        fen += p[0] === 'w' ? ch.toUpperCase() : ch.toLowerCase();
      }
    }
    if (empty > 0) fen += empty;
    if (r < 7) fen += '/';
  }
  fen += ' ' + turn + ' ';
  let cStr = '';
  if (castling.wK) cStr += 'K';
  if (castling.wQ) cStr += 'Q';
  if (castling.bK) cStr += 'k';
  if (castling.bQ) cStr += 'q';
  fen += (cStr || '-') + ' ';
  fen += (enPassantTarget ? coordsToSq(enPassantTarget.r, enPassantTarget.c) : '-') + ' 0 1';
  return fen;
}

function handleStockfishMessage(e) {
  const line = String(e.data || '');
  const badge = document.getElementById('engine-badge') || document.getElementById('engine-status');

  if (line === 'uciok') {
    sfReady = true;
    if (badge) badge.textContent = 'Stockfish 19 Lite (Active)';
    sfWorker.postMessage('isready');
    requestTopMoves();
    return;
  }

  if (line.startsWith('info ') && line.includes(' pv ') && sfMode === 'hint') {
    const pvMatch = line.match(/multipv (\d+)/);
    const scoreMatch = line.match(/score (cp|mate) (-?\d+)/);
    const moveMatch = line.match(/ pv ([a-h][1-8][a-h][1-8][qrbn]?)/);
    if (moveMatch) {
      const idx = pvMatch ? parseInt(pvMatch[1], 10) : 1;
      const uci = moveMatch[1];
      let scoreText = '';
      if (scoreMatch) {
        const val = parseInt(scoreMatch[2], 10);
        scoreText = scoreMatch[1] === 'mate' ? ('M' + val) : ((val >= 0 ? '+' : '') + (val / 100).toFixed(1));
      }
      sfCandidates[idx] = {
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        uci,
        scoreText
      };
    }
  }

  if (line.startsWith('bestmove ')) {
    clearTimeout(sfTimeout);
    if (trainerActive) return;

    if (sfMode === 'hint') {
      const list = [sfCandidates[1], sfCandidates[2], sfCandidates[3]].filter(Boolean);
      if (list.length) {
        drawArrows(list.map((m, i) => ({ from: m.from, to: m.to, colorIdx: i })));
        renderCandidateCards(list);
      }
    } else if (sfMode === 'ai') {
      const uci = line.split(' ')[1];
      applyUCIMove(uci);
    }
  }
}

function applyUCIMove(uci) {
  if (!uci || uci === '(none)') return;
  const f = sqToCoords(uci.slice(0, 2));
  const t = sqToCoords(uci.slice(2, 4));
  const promo = uci[4] ? uci[4].toUpperCase() : null;
  const moves = generateLegalMoves();
  const match = moves.find(m => m.from.r === f.r && m.from.c === f.c && m.to.r === t.r && m.to.c === t.c && (!promo || m.promo === promo));
  if (match) {
    executeMove(match);
    renderBoard();
    if (!trainerActive && turn === playerColor) {
      requestTopMoves();
    }
  }
}

function requestTopMoves() {
  if (trainerActive) return;
  const moves = generateLegalMoves();
  if (!moves.length) return;

  if (sfReady && sfWorker) {
    sfMode = 'hint';
    sfCandidates = {};
    sfWorker.postMessage('stop');
    sfWorker.postMessage('setoption name UCI_LimitStrength value false');
    sfWorker.postMessage('setoption name MultiPV value 3');
    sfWorker.postMessage('position fen ' + boardToFEN());
    sfWorker.postMessage('go depth 12');
    clearTimeout(sfTimeout);
    sfTimeout = setTimeout(() => {
      const list = [sfCandidates[1], sfCandidates[2], sfCandidates[3]].filter(Boolean);
      if (list.length) {
        drawArrows(list.map((m, i) => ({ from: m.from, to: m.to, colorIdx: i })));
        renderCandidateCards(list);
      }
    }, 1500);
  } else {
    const top = getFallbackTopMoves(3);
    drawArrows(top.map((m, i) => ({ from: m.from, to: m.to, colorIdx: i })));
    renderCandidateCards(top.map(m => ({
      from: m.from,
      to: m.to,
      uci: m.uci,
      scoreText: ((m.score >= 0 ? '+' : '') + (m.score / 100).toFixed(1))
    })));
  }
}

function triggerAIMove() {
  if (trainerActive || turn === playerColor) return;
  const moves = generateLegalMoves();
  if (!moves.length) return;

  const eloSelect = document.getElementById('ai-elo') || document.getElementById('elo-select');
  const elo = eloSelect ? parseInt(eloSelect.value, 10) : 1200;

  if (sfReady && sfWorker && elo >= 1320) {
    sfMode = 'ai';
    sfWorker.postMessage('stop');
    sfWorker.postMessage('setoption name MultiPV value 1');
    sfWorker.postMessage('setoption name UCI_LimitStrength value true');
    sfWorker.postMessage('setoption name UCI_Elo value ' + Math.min(elo, 2850));
    sfWorker.postMessage('position fen ' + boardToFEN());
    sfWorker.postMessage('go movetime 450');
  } else {
    const top = getFallbackTopMoves(Math.min(moves.length, 4));
    let pick = top[0];
    if (elo <= 900 && top.length > 1) {
      pick = top[Math.floor(Math.random() * Math.min(top.length, 3))];
    } else if (elo <= 1200 && top.length > 1 && Math.random() < 0.35) {
      pick = top[1];
    }
    if (pick && pick.moveObj) {
      executeMove(pick.moveObj);
      renderBoard();
      requestTopMoves();
    }
  }
}

function renderCandidateCards(list) {
  const container = document.getElementById('top-moves-list') || document.getElementById('suggestions');
  if (!container) return;
  const badgeColors = ['#22c55e', '#3b82f6', '#a855f7'];
  container.innerHTML = '';
  list.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.style.display = 'flex';
    btn.style.justifyContent = 'space-between';
    btn.style.alignItems = 'center';
    btn.style.width = '100%';
    btn.style.padding = '10px 12px';
    btn.style.marginTop = '6px';
    btn.style.borderRadius = '8px';
    btn.style.border = '1px solid #334155';
    btn.style.backgroundColor = '#1e293b';
    btn.style.color = '#f8fafc';
    btn.style.cursor = 'pointer';
    btn.innerHTML = '<span><strong style="color:' + badgeColors[idx] + '">#' + (idx + 1) + '</strong> &nbsp;' + item.from + ' → ' + item.to + '</span><span style="color:#94a3b8;font-size:0.9em;">' + (item.scoreText || '') + '</span>';
    btn.onclick = () => {
      if (turn === playerColor && !trainerActive) {
        applyUCIMove(item.uci);
        setTimeout(() => triggerAIMove(), 120);
      }
    };
    container.appendChild(btn);
  });
}

// Opening Trainer Logic
function getOpeningsData() {
  return (typeof CHESS_OPENINGS !== 'undefined') ? CHESS_OPENINGS : {};
}

function populateTrainerSelects() {
  const openings = getOpeningsData();
  const opSelect = document.getElementById('opening-select');
  if (!opSelect) return;
  opSelect.innerHTML = '';
  Object.keys(openings).forEach(key => {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = openings[key].name + ' (' + (openings[key].side === 'black' ? 'Black' : 'White') + ')';
    opSelect.appendChild(opt);
  });
  currentOpeningKey = opSelect.value;
  populateLineSelect();
}

function populateLineSelect() {
  const openings = getOpeningsData();
  const lineSelect = document.getElementById('line-select');
  if (!lineSelect || !currentOpeningKey || !openings[currentOpeningKey]) return;
  lineSelect.innerHTML = '';
  openings[currentOpeningKey].lines.forEach((line, idx) => {
    const opt = document.createElement('option');
    opt.value = idx;
    opt.textContent = line.name;
    lineSelect.appendChild(opt);
  });
  currentLineIndex = 0;
}

function startTrainerLine() {
  const openings = getOpeningsData();
  if (!currentOpeningKey || !openings[currentOpeningKey]) return;
  const op = openings[currentOpeningKey];
  const line = op.lines[currentLineIndex] || op.lines[0];
  if (!line) return;

  initBoardState();
  trainerActive = true;
  trainerStepIndex = 0;
  playerColor = op.side === 'black' ? 'b' : 'w';
  flipped = playerColor === 'b';

  const sideSelect = document.getElementById('player-side') || document.getElementById('side-select');
  if (sideSelect) sideSelect.value = playerColor;

  // If playing as Black, auto-play White's first move immediately
  if (playerColor === 'b' && line.moves.length > 0) {
    const first = line.moves[0];
    const f = sqToCoords(first.from);
    const t = sqToCoords(first.to);
    const legal = generateLegalMoves();
    const m = legal.find(mv => mv.from.r === f.r && mv.from.c === f.c && mv.to.r === t.r && mv.to.c === t.c);
    if (m) {
      executeMove(m);
      trainerStepIndex = 1;
    }
  }

  renderBoard();
  updateTrainerUI();
}

function updateTrainerUI() {
  const openings = getOpeningsData();
  const noteEl = document.getElementById('trainer-note') || document.getElementById('coach-note');
  if (!currentOpeningKey || !openings[currentOpeningKey]) return;
  const line = openings[currentOpeningKey].lines[currentLineIndex];
  if (!line) return;

  if (trainerStepIndex >= line.moves.length) {
    drawArrows([]);
    if (noteEl) noteEl.textContent = 'Line complete! Great job mastering ' + line.name + '.';
    return;
  }

  const step = line.moves[trainerStepIndex];
  if (trainerMode === 'learn') {
    drawArrows([{ from: step.from, to: step.to, colorIdx: 0 }]);
  } else {
    drawArrows([]);
  }

  if (noteEl) {
    const prefix = trainerMode === 'learn' ? ('Play ' + step.san + ': ') : 'Your turn — find the book move: ';
    noteEl.textContent = prefix + (step.note || '');
  }
}

function handleTrainerClick(r, c) {
  const openings = getOpeningsData();
  if (!currentOpeningKey || !openings[currentOpeningKey]) return;
  const line = openings[currentOpeningKey].lines[currentLineIndex];
  if (!line || trainerStepIndex >= line.moves.length) return;

  const expected = line.moves[trainerStepIndex];
  const chosen = legalMoves.find(m => m.to.r === r && m.to.c === c);

  if (chosen) {
    const fromSq = coordsToSq(chosen.from.r, chosen.from.c);
    const toSq = coordsToSq(chosen.to.r, chosen.to.c);
    if (fromSq === expected.from && toSq === expected.to) {
      executeMove(chosen);
      trainerStepIndex++;
      selectedSquare = null;
      legalMoves = [];

      // Auto-play opponent's next book reply if available
      if (trainerStepIndex < line.moves.length) {
        const reply = line.moves[trainerStepIndex];
        const rf = sqToCoords(reply.from);
        const rt = sqToCoords(reply.to);
        const oppLegal = generateLegalMoves();
        const oppMove = oppLegal.find(mv => mv.from.r === rf.r && mv.from.c === rf.c && mv.to.r === rt.r && mv.to.c === rt.c);
        if (oppMove) {
          executeMove(oppMove);
          trainerStepIndex++;
        }
      }

      renderBoard();
      updateTrainerUI();
    } else {
      const noteEl = document.getElementById('trainer-note') || document.getElementById('coach-note');
      if (noteEl) {
        noteEl.textContent = 'Not quite! You tried ' + fromSq + '→' + toSq + ', but the book move is ' + expected.san + '.';
      }
      drawArrows([{ from: expected.from, to: expected.to, colorIdx: 0 }]);
      selectedSquare = null;
      legalMoves = [];
      renderBoard();
      drawArrows([{ from: expected.from, to: expected.to, colorIdx: 0 }]);
    }
    return;
  }

  const p = board[r][c];
  if (p && p[0] === playerColor) {
    selectedSquare = { r, c };
    legalMoves = generateLegalMoves().filter(m => m.from.r === r && m.from.c === c);
  } else {
    selectedSquare = null;
    legalMoves = [];
  }
  renderBoard();
  if (trainerMode === 'learn' && trainerStepIndex < line.moves.length) {
    const step = line.moves[trainerStepIndex];
    drawArrows([{ from: step.from, to: step.to, colorIdx: 0 }]);
  }
}

function bindUIEvents() {
  const sideSelect = document.getElementById('player-side') || document.getElementById('side-select');
  if (sideSelect) {
    sideSelect.addEventListener('change', (e) => {
      playerColor = e.target.value === 'b' || e.target.value === 'black' ? 'b' : 'w';
      flipped = playerColor === 'b';
      initBoardState();
      renderBoard();
      if (playerColor === 'b') {
        setTimeout(() => triggerAIMove(), 150);
      } else {
        requestTopMoves();
      }
    });
  }

  const flipBtn = document.getElementById('flip-btn');
  if (flipBtn) {
    flipBtn.addEventListener('click', () => {
      flipped = !flipped;
      renderBoard();
    });
  }

  const undoBtn = document.getElementById('undo-btn');
  if (undoBtn) {
    undoBtn.addEventListener('click', () => {
      if (moveHistory.length >= 2) {
        moveHistory.pop();
        const prev = moveHistory.pop();
        restoreState(prev.state);
      } else if (moveHistory.length === 1) {
        const prev = moveHistory.pop();
        restoreState(prev.state);
      }
      selectedSquare = null;
      legalMoves = [];
      renderBoard();
      if (!trainerActive) requestTopMoves();
    });
  }

  const resetBtn = document.getElementById('reset-btn') || document.getElementById('new-game-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (trainerActive) {
        startTrainerLine();
      } else {
        initBoardState();
        renderBoard();
        if (playerColor === 'b') setTimeout(() => triggerAIMove(), 150);
        else requestTopMoves();
      }
    });
  }

  const tabPlay = document.getElementById('tab-play');
  const tabTrainer = document.getElementById('tab-trainer');
  const playPanel = document.getElementById('play-panel');
  const trainerPanel = document.getElementById('trainer-panel');

  if (tabPlay && tabTrainer) {
    tabPlay.addEventListener('click', () => {
      currentTab = 'play';
      trainerActive = false;
      tabPlay.classList.add('active');
      tabTrainer.classList.remove('active');
      if (playPanel) playPanel.style.display = 'block';
      if (trainerPanel) trainerPanel.style.display = 'none';
      initBoardState();
      flipped = playerColor === 'b';
      renderBoard();
      if (playerColor === 'b') setTimeout(() => triggerAIMove(), 150);
      else requestTopMoves();
    });

    tabTrainer.addEventListener('click', () => {
      currentTab = 'trainer';
      tabTrainer.classList.add('active');
      tabPlay.classList.remove('active');
      if (playPanel) playPanel.style.display = 'none';
      if (trainerPanel) trainerPanel.style.display = 'block';
      populateTrainerSelects();
      startTrainerLine();
    });
  }

  const opSelect = document.getElementById('opening-select');
  if (opSelect) {
    opSelect.addEventListener('change', (e) => {
      currentOpeningKey = e.target.value;
      populateLineSelect();
      startTrainerLine();
    });
  }

  const lineSelect = document.getElementById('line-select');
  if (lineSelect) {
    lineSelect.addEventListener('change', (e) => {
      currentLineIndex = parseInt(e.target.value, 10) || 0;
      startTrainerLine();
    });
  }

  const modeSelect = document.getElementById('trainer-mode');
  if (modeSelect) {
    modeSelect.addEventListener('change', (e) => {
      trainerMode = e.target.value;
      updateTrainerUI();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initBoardState();
  renderBoard();
  bindUIEvents();
  initStockfish();
});
