/* app.js - Core Chess Engine, Stockfish 19 Lite UCI Bridge, Cburnett SVGs, & Opening Trainer */

const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
};

const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

const PST = {
  P: [
    [0,  0,  0,  0,  0,  0,  0,  0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5,  5, 10, 25, 25, 10,  5,  5],
    [0,  0,  0, 20, 20,  0,  0,  0],
    [5, -5,-10,  0,  0,-10, -5,  5],
    [5, 10, 10,-20,-20, 10, 10,  5],
    [0,  0,  0,  0,  0,  0,  0,  0]
  ],
  N: [
    [-50,-40,-30,-30,-30,-30,-40,-50],
    [-40,-20,  0,  0,  0,  0,-20,-40],
    [-30,  0, 10, 15, 15, 10,  0,-30],
    [-30,  5, 15, 20, 20, 15,  5,-30],
    [-30,  0, 15, 20, 20, 15,  0,-30],
    [-30,  5, 10, 15, 15, 10,  5,-30],
    [-40,-20,  0,  5,  5,  0,-20,-40],
    [-50,-40,-30,-30,-30,-30,-40,-50]
  ],
  B: [
    [-20,-10,-10,-10,-10,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5, 10, 10,  5,  0,-10],
    [-10,  5,  5, 10, 10,  5,  5,-10],
    [-10,  0, 10, 10, 10, 10,  0,-10],
    [-10, 10, 10, 10, 10, 10, 10,-10],
    [-10,  5,  0,  0,  0,  0,  5,-10],
    [-20,-10,-10,-10,-10,-10,-10,-20]
  ],
  R: [
    [0,  0,  0,  0,  0,  0,  0,  0],
    [5, 10, 10, 10, 10, 10, 10,  5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [-5,  0,  0,  0,  0,  0,  0, -5],
    [0,  0,  0,  5,  5,  0,  0,  0]
  ],
  Q: [
    [-20,-10,-10, -5, -5,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5,  5,  5,  5,  0,-10],
    [-5,  0,  5,  5,  5,  5,  0, -5],
    [0,  0,  5,  5,  5,  5,  0, -5],
    [-10,  5,  5,  5,  5,  5,  0,-10],
    [-10,  0,  5,  0,  0,  0,  0,-10],
    [-20,-10,-10, -5, -5,-10,-10,-20]
  ],
  K: [
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-20,-30,-30,-40,-40,-30,-30,-20],
    [-10,-20,-20,-20,-20,-20,-20,-10],
    [20, 20,  0,  0,  0,  0, 20, 20],
    [20, 30, 10,  0,  0, 10, 30, 20]
  ]
};

class ChessGame {
  constructor() {
    this.reset();
  }

  reset() {
    this.board = [
      ['bR','bN','bB','bQ','bK','bB','bN','bR'],
      ['bP','bP','bP','bP','bP','bP','bP','bP'],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      ['wP','wP','wP','wP','wP','wP','wP','wP'],
      ['wR','wN','wB','wQ','wK','wB','wN','wR']
    ];
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.ep = null;
    this.halfmove = 0;
    this.fullmove = 1;
    this.history = [];
  }

  cloneState() {
    return {
      board: this.board.map(r => [...r]),
      turn: this.turn,
      castling: { ...this.castling },
      ep: this.ep ? { ...this.ep } : null,
      halfmove: this.halfmove,
      fullmove: this.fullmove
    };
  }

  restoreState(s) {
    this.board = s.board.map(r => [...r]);
    this.turn = s.turn;
    this.castling = { ...s.castling };
    this.ep = s.ep ? { ...s.ep } : null;
    this.halfmove = s.halfmove;
    this.fullmove = s.fullmove;
  }

  sqToCoord(sq) {
    const file = sq.charCodeAt(0) - 97;
    const rank = 8 - parseInt(sq[1], 10);
    return { r: rank, c: file };
  }

  coordToSq(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  toFEN() {
    let rows = [];
    for (let r = 0; r < 8; r++) {
      let empty = 0, rowStr = '';
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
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
    let castleStr = '';
    if (this.castling.wK) castleStr += 'K';
    if (this.castling.wQ) castleStr += 'Q';
    if (this.castling.bK) castleStr += 'k';
    if (this.castling.bQ) castleStr += 'q';
    if (!castleStr) castleStr = '-';
    const epStr = this.ep ? this.coordToSq(this.ep.r, this.ep.c) : '-';
    return `${rows.join('/')} ${this.turn} ${castleStr} ${epStr} ${this.halfmove} ${this.fullmove}`;
  }

  inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  isSquareAttacked(r, c, byColor) {
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = r + pawnDir, pc = c + dc;
      if (this.inBounds(pr, pc) && this.board[pr][pc] === byColor + 'P') return true;
    }
    const knightOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of knightOffsets) {
      const nr = r + dr, nc = c + dc;
      if (this.inBounds(nr, nc) && this.board[nr][nc] === byColor + 'N') return true;
    }
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const kr = r + dr, kc = c + dc;
        if (this.inBounds(kr, kc) && this.board[kr][kc] === byColor + 'K') return true;
      }
    }
    const orth = [[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dr, dc] of orth) {
      let nr = r + dr, nc = c + dc;
      while (this.inBounds(nr, nc)) {
        const p = this.board[nr][nc];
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
      while (this.inBounds(nr, nc)) {
        const p = this.board[nr][nc];
        if (p) {
          if (p === byColor + 'B' || p === byColor + 'Q') return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }
    return false;
  }

  inCheck(color) {
    const opp = color === 'w' ? 'b' : 'w';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (this.board[r][c] === color + 'K') {
          return this.isSquareAttacked(r, c, opp);
        }
      }
    }
    return false;
  }

  generatePseudoMoves(color) {
    const moves = [];
    const opp = color === 'w' ? 'b' : 'w';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p || p[0] !== color) continue;
        const type = p[1];
        if (type === 'P') {
          const dir = color === 'w' ? -1 : 1;
          const startRank = color === 'w' ? 6 : 1;
          const promRank = color === 'w' ? 0 : 7;
          if (this.inBounds(r + dir, c) && !this.board[r + dir][c]) {
            if (r + dir === promRank) {
              for (const prom of ['Q','R','B','N']) moves.push({ from:{r,c}, to:{r:r+dir,c}, prom });
            } else {
              moves.push({ from:{r,c}, to:{r:r+dir,c} });
              if (r === startRank && !this.board[r + 2*dir][c]) {
                moves.push({ from:{r,c}, to:{r:r+2*dir,c}, doublePawn: true });
              }
            }
          }
          for (const dc of [-1, 1]) {
            const nr = r + dir, nc = c + dc;
            if (!this.inBounds(nr, nc)) continue;
            const target = this.board[nr][nc];
            if (target && target[0] === opp) {
              if (nr === promRank) {
                for (const prom of ['Q','R','B','N']) moves.push({ from:{r,c}, to:{r:nr,c:nc}, prom });
              } else {
                moves.push({ from:{r,c}, to:{r:nr,c:nc} });
              }
            } else if (this.ep && this.ep.r === nr && this.ep.c === nc) {
              moves.push({ from:{r,c}, to:{r:nr,c:nc}, isEp: true });
            }
          }
        } else if (type === 'N') {
          const offsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
          for (const [dr, dc] of offsets) {
            const nr = r + dr, nc = c + dc;
            if (this.inBounds(nr, nc) && (!this.board[nr][nc] || this.board[nr][nc][0] === opp)) {
              moves.push({ from:{r,c}, to:{r:nr,c:nc} });
            }
          }
        } else if (type === 'K') {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = r + dr, nc = c + dc;
              if (this.inBounds(nr, nc) && (!this.board[nr][nc] || this.board[nr][nc][0] === opp)) {
                moves.push({ from:{r,c}, to:{r:nr,c:nc} });
              }
            }
          }
          const homeRank = color === 'w' ? 7 : 0;
          if (r === homeRank && c === 4 && !this.inCheck(color)) {
            if (this.castling[color + 'K'] && !this.board[homeRank][5] && !this.board[homeRank][6] &&
                this.board[homeRank][7] === color + 'R' &&
                !this.isSquareAttacked(homeRank, 5, opp) && !this.isSquareAttacked(homeRank, 6, opp)) {
              moves.push({ from:{r,c}, to:{r:homeRank,c:6}, castle: 'K' });
            }
            if (this.castling[color + 'Q'] && !this.board[homeRank][3] && !this.board[homeRank][2] && !this.board[homeRank][1] &&
                this.board[homeRank][0] === color + 'R' &&
                !this.isSquareAttacked(homeRank, 3, opp) && !this.isSquareAttacked(homeRank, 2, opp)) {
              moves.push({ from:{r,c}, to:{r:homeRank,c:2}, castle: 'Q' });
            }
          }
        } else {
          const dirs = type === 'R' ? [[-1,0],[1,0],[0,-1],[0,1]]
                     : type === 'B' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
                     : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
          for (const [dr, dc] of dirs) {
            let nr = r + dr, nc = c + dc;
            while (this.inBounds(nr, nc)) {
              const target = this.board[nr][nc];
              if (!target) {
                moves.push({ from:{r,c}, to:{r:nr,c:nc} });
              } else {
                if (target[0] === opp) moves.push({ from:{r,c}, to:{r:nr,c:nc} });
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

  getLegalMoves(color = this.turn) {
    const pseudo = this.generatePseudoMoves(color);
    const legal = [];
    for (const m of pseudo) {
      const snap = this.cloneState();
      this.applyMoveRaw(m);
      if (!this.inCheck(color)) {
        legal.push(m);
      }
      this.restoreState(snap);
    }
    return legal;
  }

  applyMoveRaw(m) {
    const { from, to } = m;
    const piece = this.board[from.r][from.c];
    const color = piece[0];
    const type = piece[1];
    const captured = this.board[to.r][to.c];

    this.board[to.r][to.c] = m.prom ? color + m.prom : piece;
    this.board[from.r][from.c] = null;

    if (m.isEp) {
      const capRank = color === 'w' ? to.r + 1 : to.r - 1;
      this.board[capRank][to.c] = null;
    }
    if (m.castle === 'K') {
      this.board[from.r][5] = this.board[from.r][7];
      this.board[from.r][7] = null;
    } else if (m.castle === 'Q') {
      this.board[from.r][3] = this.board[from.r][0];
      this.board[from.r][0] = null;
    }

    if (type === 'K') {
      this.castling[color + 'K'] = false;
      this.castling[color + 'Q'] = false;
    }
    if (type === 'R') {
      if (from.r === 7 && from.c === 0) this.castling.wQ = false;
      if (from.r === 7 && from.c === 7) this.castling.wK = false;
      if (from.r === 0 && from.c === 0) this.castling.bQ = false;
      if (from.r === 0 && from.c === 7) this.castling.bK = false;
    }
    if (to.r === 7 && to.c === 0) this.castling.wQ = false;
    if (to.r === 7 && to.c === 7) this.castling.wK = false;
    if (to.r === 0 && to.c === 0) this.castling.bQ = false;
    if (to.r === 0 && to.c === 7) this.castling.bK = false;

    this.ep = m.doublePawn ? { r: (from.r + to.r) / 2, c: from.c } : null;
    this.halfmove = (type === 'P' || captured || m.isEp) ? 0 : this.halfmove + 1;
    if (color === 'b') this.fullmove++;
    this.turn = color === 'w' ? 'b' : 'w';
  }

  moveToSAN(m, legalMoves) {
    if (m.castle === 'K') return 'O-O';
    if (m.castle === 'Q') return 'O-O-O';
    const piece = this.board[m.from.r][m.from.c];
    const type = piece[1];
    const isCap = !!this.board[m.to.r][m.to.c] || m.isEp;
    const dest = this.coordToSq(m.to.r, m.to.c);
    let san = '';
    if (type === 'P') {
      if (isCap) san += String.fromCharCode(97 + m.from.c) + 'x';
      san += dest;
      if (m.prom) san += '=' + m.prom;
    } else {
      san += type;
      const ambig = legalMoves.filter(o =>
        o !== m &&
        this.board[o.from.r][o.from.c] === piece &&
        o.to.r === m.to.r && o.to.c === m.to.c
      );
      if (ambig.length > 0) {
        const sameFile = ambig.some(o => o.from.c === m.from.c);
        const sameRank = ambig.some(o => o.from.r === m.from.r);
        if (!sameFile) san += String.fromCharCode(97 + m.from.c);
        else if (!sameRank) san += (8 - m.from.r);
        else san += this.coordToSq(m.from.r, m.from.c);
      }
      if (isCap) san += 'x';
      san += dest;
    }
    const snap = this.cloneState();
    this.applyMoveRaw(m);
    const nextColor = this.turn;
    const inChk = this.inCheck(nextColor);
    const nextLegal = this.getLegalMoves(nextColor);
    this.restoreState(snap);
    if (inChk) san += nextLegal.length === 0 ? '#' : '+';
    return san;
  }

  makeMove(m) {
    const legal = this.getLegalMoves(this.turn);
    const san = this.moveToSAN(m, legal);
    const uci = this.coordToSq(m.from.r, m.from.c) + this.coordToSq(m.to.r, m.to.c) + (m.prom ? m.prom.toLowerCase() : '');
    this.history.push({ state: this.cloneState(), move: m, san, uci });
    this.applyMoveRaw(m);
    return { san, uci };
  }

  undo() {
    if (this.history.length === 0) return false;
    const last = this.history.pop();
    this.restoreState(last.state);
    return true;
  }

  evaluateStatic() {
    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p) continue;
        const color = p[0];
        const type = p[1];
        const pstRow = color === 'w' ? r : 7 - r;
        const val = PIECE_VALUES[type] + (PST[type][pstRow][c] || 0);
        score += color === 'w' ? val : -val;
      }
    }
    return score;
  }
}

/* Fallback Minimax Engine */
function minimax(game, depth, alpha, beta, maximizing) {
  const legal = game.getLegalMoves(game.turn);
  if (legal.length === 0) {
    if (game.inCheck(game.turn)) return maximizing ? -99999 - depth : 99999 + depth;
    return 0;
  }
  if (depth === 0) return game.evaluateStatic();

  legal.sort((a, b) => {
    const capA = game.board[a.to.r][a.to.c] ? 10 : 0;
    const capB = game.board[b.to.r][b.to.c] ? 10 : 0;
    return capB - capA;
  });

  if (maximizing) {
    let maxEval = -Infinity;
    for (const m of legal) {
      const snap = game.cloneState();
      game.applyMoveRaw(m);
      const ev = minimax(game, depth - 1, alpha, beta, false);
      game.restoreState(snap);
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const m of legal) {
      const snap = game.cloneState();
      game.applyMoveRaw(m);
      const ev = minimax(game, depth - 1, alpha, beta, true);
      game.restoreState(snap);
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

function getFallbackTopMoves(game, depth = 3) {
  const legal = game.getLegalMoves(game.turn);
  if (legal.length === 0) return [];
  const isWhite = game.turn === 'w';
  const scored = [];
  for (const m of legal) {
    const san = game.moveToSAN(m, legal);
    const uci = game.coordToSq(m.from.r, m.from.c) + game.coordToSq(m.to.r, m.to.c) + (m.prom ? m.prom.toLowerCase() : '');
    const snap = game.cloneState();
    game.applyMoveRaw(m);
    const rawScore = minimax(game, depth - 1, -Infinity, Infinity, !isWhite);
    game.restoreState(snap);
    const povScore = isWhite ? rawScore : -rawScore;
    scored.push({
      move: m,
      san,
      uci,
      scoreCp: povScore,
      displayScore: (rawScore >= 0 ? '+' : '') + (rawScore / 100).toFixed(2)
    });
  }
  scored.sort((a, b) => b.scoreCp - a.scoreCp);
  return scored.slice(0, 3);
}

/* Stockfish 19 Lite UCI Controller */
class EngineBridge {
  constructor(onStatusChange) {
    this.worker = null;
    this.ready = false;
    this.onStatusChange = onStatusChange;
    this.pendingResolve = null;
    this.currentMultiPV = {};
    this.searchId = 0;
    this.init();
  }

  init() {
    try {
      this.worker = new Worker('stockfish-19-lite-single.js');
      this.worker.onmessage = (e) => this.handleMessage(String(e.data || e));
      this.worker.onerror = () => {
        this.ready = false;
        if (this.onStatusChange) this.onStatusChange(false, 'Lite JS Fallback');
      };
      this.worker.postMessage('uci');
    } catch (err) {
      this.ready = false;
      if (this.onStatusChange) this.onStatusChange(false, 'Lite JS Fallback');
    }
  }

  handleMessage(line) {
    if (line === 'uciok') {
      this.worker.postMessage('isready');
    } else if (line === 'readyok') {
      this.ready = true;
      if (this.onStatusChange) this.onStatusChange(true, 'Stockfish 19 Lite');
    } else if (line.startsWith('info ') && line.includes(' pv ')) {
      const pvMatch = line.match(/ multipv (\d+)/);
      const pvIdx = pvMatch ? parseInt(pvMatch[1], 10) : 1;
      const depthMatch = line.match(/ depth (\d+)/);
      const depth = depthMatch ? parseInt(depthMatch[1], 10) : 0;
      const cpMatch = line.match(/ score cp (-?\d+)/);
      const mateMatch = line.match(/ score mate (-?\d+)/);
      const movesMatch = line.match(/ pv (.+)$/);
      if (movesMatch) {
        const uciMoves = movesMatch[1].trim().split(/\s+/);
        let scoreCp = 0;
        let displayScore = '0.00';
        if (mateMatch) {
          const m = parseInt(mateMatch[1], 10);
          scoreCp = m > 0 ? 10000 - m * 10 : -10000 - m * 10;
          displayScore = `M${Math.abs(m)}`;
        } else if (cpMatch) {
          scoreCp = parseInt(cpMatch[1], 10);
          displayScore = (scoreCp / 100).toFixed(2);
        }
        this.currentMultiPV[pvIdx] = {
          pvIdx,
          depth,
          uci: uciMoves[0],
          line: uciMoves.slice(0, 4).join(' '),
          scoreCp,
          displayScore
        };
      }
    } else if (line.startsWith('bestmove ')) {
      if (this.pendingResolve) {
        const resolve = this.pendingResolve;
        this.pendingResolve = null;
        const results = Object.values(this.currentMultiPV).sort((a, b) => a.pvIdx - b.pvIdx);
        resolve(results);
      }
    }
  }

  analyzePosition(game, options = {}) {
    const { isPlayerHint = true, elo = 1500 } = options;
    const reqId = ++this.searchId;

    if (!this.ready || !this.worker) {
      return new Promise((resolve) => {
        setTimeout(() => {
          if (reqId !== this.searchId) return resolve([]);
          const depth = isPlayerHint ? 3 : (elo <= 1000 ? 1 : elo <= 1500 ? 2 : 3);
          const top = getFallbackTopMoves(game, depth);
          if (!isPlayerHint && top.length > 1 && elo < 1400 && Math.random() < 0.35) {
            resolve([top[1], top[0], ...top.slice(2)]);
          } else {
            resolve(top);
          }
        }, 30);
      });
    }

    return new Promise((resolve) => {
      this.worker.postMessage('stop');
      this.currentMultiPV = {};
      this.pendingResolve = (rawResults) => {
        if (reqId !== this.searchId) return resolve([]);
        const legal = game.getLegalMoves(game.turn);
        const isWhite = game.turn === 'w';
        const formatted = [];
        for (const item of rawResults) {
          const from = game.sqToCoord(item.uci.slice(0, 2));
          const to = game.sqToCoord(item.uci.slice(2, 4));
          const prom = item.uci[4] ? item.uci[4].toUpperCase() : undefined;
          const matchedMove = legal.find(m =>
            m.from.r === from.r && m.from.c === from.c &&
            m.to.r === to.r && m.to.c === to.c &&
            (m.prom || undefined) === prom
          );
          if (matchedMove) {
            const san = game.moveToSAN(matchedMove, legal);
            const whiteRelCp = isWhite ? item.scoreCp : -item.scoreCp;
            const whiteRelDisplay = item.displayScore.startsWith('M')
              ? (item.scoreCp >= 0 ? (isWhite ? '+' : '-') : (isWhite ? '-' : '+')) + item.displayScore
              : ((whiteRelCp >= 0 ? '+' : '') + (whiteRelCp / 100).toFixed(2));
            formatted.push({
              move: matchedMove,
              san,
              uci: item.uci,
              scoreCp: item.scoreCp,
              displayScore: whiteRelDisplay,
              line: item.line
            });
          }
        }
        resolve(formatted.slice(0, 3));
      };

      const fen = game.toFEN();
      this.worker.postMessage('setoption name MultiPV value 3');

      if (isPlayerHint) {
        this.worker.postMessage('setoption name UCI_LimitStrength value false');
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage('go depth 14');
      } else {
        if (elo >= 2800) {
          this.worker.postMessage('setoption name UCI_LimitStrength value false');
          this.worker.postMessage(`position fen ${fen}`);
          this.worker.postMessage('go depth 14');
        } else {
          const clampedElo = Math.max(1320, Math.min(2800, elo));
          this.worker.postMessage('setoption name UCI_LimitStrength value true');
          this.worker.postMessage(`setoption name UCI_Elo value ${clampedElo}`);
          const aiDepth = elo <= 1000 ? 4 : elo <= 1400 ? 7 : elo <= 1800 ? 10 : 12;
          this.worker.postMessage(`position fen ${fen}`);
          this.worker.postMessage(`go depth ${aiDepth}`);
        }
      }
    });
  }
}

/* Application Controller */
document.addEventListener('DOMContentLoaded', () => {
  const game = new ChessGame();
  let playerColor = 'w';
  let flipped = false;
  let selectedSq = null;
  let legalTargets = [];
  let topSuggestions = [];
  let aiThinking = false;
  let pendingPromoMoves = null;

  // Trainer state
  let mode = 'play'; // 'play' | 'learn' | 'drill'
  let activeOpening = null;
  let activeVariation = null;
  let stepIndex = 0;

  const boardEl = document.getElementById('chessboard');
  const arrowSvg = document.getElementById('arrow-layer');
  const statusEl = document.getElementById('game-status');
  const engineBadgeEl = document.getElementById('engine-status');
  const topMovesEl = document.getElementById('top-moves-list');
  const eloSelect = document.getElementById('elo-select');
  const colorSelect = document.getElementById('player-color');
  const modeSelect = document.getElementById('app-mode');
  const trainerPanel = document.getElementById('trainer-panel');
  const openingSelect = document.getElementById('opening-select');
  const variationSelect = document.getElementById('variation-select');
  const coachNoteEl = document.getElementById('coach-note');
  const pgnModal = document.getElementById('pgn-modal');
  const promoModal = document.getElementById('promo-modal');
  const promoChoices = document.getElementById('promo-choices');

  const engine = new EngineBridge((isSf, label) => {
    if (engineBadgeEl) {
      engineBadgeEl.textContent = label;
      engineBadgeEl.className = isSf ? 'badge sf-active' : 'badge sf-fallback';
    }
    refreshAnalysis();
  });

  function normalizeOpening(op) {
    const rawLines = Array.isArray(op.lines) ? op.lines : (Array.isArray(op.variations) ? op.variations : []);
    return {
      id: op.id || op.name,
      name: op.name || 'Unnamed Opening',
      side: op.side === 'black' ? 'black' : 'white',
      eco: op.eco || '',
      summary: op.summary || '',
      lines: rawLines.map((ln, idx) => {
        const rawMoves = Array.isArray(ln.moves) ? ln.moves : (Array.isArray(ln.steps) ? ln.steps : []);
        return {
          name: ln.name || ln.title || `Line ${idx + 1}`,
          moves: rawMoves.map(mv => {
            const uci = mv.uci || ((mv.from && mv.to) ? `${mv.from}${mv.to}${mv.prom || ''}` : '');
            return {
              uci,
              san: mv.san || uci,
              from: mv.from || uci.slice(0, 2),
              to: mv.to || uci.slice(2, 4),
              note: mv.note || ''
            };
          })
        };
      })
    };
  }

  function getOpeningsLibrary() {
    const rawBase = Array.isArray(window.CHESS_OPENINGS)
      ? window.CHESS_OPENINGS
      : (Array.isArray(window.OPENING_LIBRARY) ? window.OPENING_LIBRARY : []);
    const base = rawBase.map(normalizeOpening);
    try {
      const custom = JSON.parse(localStorage.getItem('custom_chess_openings') || '[]');
      return [...base, ...(Array.isArray(custom) ? custom.map(normalizeOpening) : [])];
    } catch (e) {
      return base;
    }
  }

  function populateOpeningSelectors() {
    const lib = getOpeningsLibrary();
    openingSelect.innerHTML = '';
    if (lib.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No openings found (check openings.js)';
      openingSelect.appendChild(opt);
      variationSelect.innerHTML = '';
      return;
    }
    lib.forEach((op, idx) => {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = `${op.name} (${op.side === 'black' ? 'Black' : 'White'})`;
      openingSelect.appendChild(opt);
    });
    selectOpening(0, false);
  }

  function selectOpening(idx, autoStart = true) {
    const lib = getOpeningsLibrary();
    activeOpening = lib[idx] || null;
    variationSelect.innerHTML = '';
    if (!activeOpening || !activeOpening.lines.length) return;
    activeOpening.lines.forEach((ln, lIdx) => {
      const opt = document.createElement('option');
      opt.value = lIdx;
      opt.textContent = ln.name;
      variationSelect.appendChild(opt);
    });
    if (autoStart) {
      startVariation(0);
    } else {
      activeVariation = activeOpening.lines[0];
    }
  }

  function applyUciMove(uci) {
    if (!uci || uci.length < 4) return false;
    const from = game.sqToCoord(uci.slice(0, 2));
    const to = game.sqToCoord(uci.slice(2, 4));
    const prom = uci[4] ? uci[4].toUpperCase() : undefined;
    const legal = game.getLegalMoves(game.turn);
    const m = legal.find(x =>
      x.from.r === from.r && x.from.c === from.c &&
      x.to.r === to.r && x.to.c === to.c &&
      (x.prom || undefined) === prom
    );
    if (m) {
      game.makeMove(m);
      return true;
    }
    return false;
  }

  function startVariation(vIdx) {
    if (!activeOpening) {
      populateOpeningSelectors();
      if (!activeOpening) return;
    }
    activeVariation = activeOpening.lines[vIdx] || activeOpening.lines[0];
    if (!activeVariation) return;

    game.reset();
    selectedSq = null;
    legalTargets = [];
    topSuggestions = [];
    stepIndex = 0;

    const targetSide = activeOpening.side === 'black' ? 'b' : 'w';
    playerColor = targetSide;
    colorSelect.value = targetSide;
    flipped = (targetSide === 'b');

    if (targetSide === 'b' && activeVariation.moves.length > 0) {
      const firstMove = activeVariation.moves[0];
      if (applyUciMove(firstMove.uci)) {
        stepIndex = 1;
      }
    }

    renderBoard();
    updateTrainerGuidance();
  }

  function updateTrainerGuidance() {
    if (mode === 'play') return;
    if (!activeVariation) {
      coachNoteEl.innerHTML = 'Select an opening and variation above to begin.';
      drawArrows([]);
      return;
    }

    if (stepIndex >= activeVariation.moves.length) {
      coachNoteEl.innerHTML = `<strong>Line Complete!</strong> You finished <em>${activeVariation.name}</em>. Tap <strong>↻ Restart Line</strong> or pick another variation.`;
      drawArrows([]);
      topMovesEl.innerHTML = '<div class="hint-card">Opening line complete!</div>';
      return;
    }

    const expected = activeVariation.moves[stepIndex];
    const prevMove = stepIndex > 0 ? activeVariation.moves[stepIndex - 1] : null;
    const overview = stepIndex <= 1 && activeOpening.summary
      ? `<div class="prev-note">${activeOpening.summary}</div>`
      : '';

    if (mode === 'learn') {
      coachNoteEl.innerHTML = `${overview}${prevMove && prevMove.note ? `<div class="prev-note">Opponent played <strong>${prevMove.san}</strong>: ${prevMove.note}</div>` : ''}<strong>Your Next Move (${expected.san}):</strong> ${expected.note || 'Follow the green arrow on the board.'}`;
      drawArrows([{ uci: expected.uci, color: '#22c55e', rank: 1 }]);
      topMovesEl.innerHTML = `
        <div class="hint-card book-card" data-uci="${expected.uci}">
          <span class="rank-pill" style="background:#22c55e">Book</span>
          <strong>${expected.san}</strong>
          <span class="eval-tag">Tap or play green arrow</span>
        </div>`;
      const bookCard = topMovesEl.querySelector('.book-card');
      if (bookCard) {
        bookCard.addEventListener('click', () => {
          const from = game.sqToCoord(expected.uci.slice(0, 2));
          const to = game.sqToCoord(expected.uci.slice(2, 4));
          const prom = expected.uci[4] ? expected.uci[4].toUpperCase() : undefined;
          const legal = game.getLegalMoves(game.turn);
          const mv = legal.find(m =>
            m.from.r === from.r && m.from.c === from.c &&
            m.to.r === to.r && m.to.c === to.c &&
            (m.prom || undefined) === prom
          );
          if (mv) {
            selectedSq = null;
            legalTargets = [];
            handleTrainerMove(mv);
            renderBoard();
          }
        });
      }
    } else if (mode === 'drill') {
      coachNoteEl.innerHTML = `${overview}<strong>Memory Drill:</strong> Play the book move for <strong>${playerColor === 'w' ? 'White' : 'Black'}</strong> (Move ${Math.floor(stepIndex / 2) + 1}).`;
      drawArrows([]);
      topMovesEl.innerHTML = '<div class="hint-card">Arrows hidden in Memory Drill mode.</div>';
    }
  }

  function handleTrainerMove(moveObj) {
    if (!activeVariation || stepIndex >= activeVariation.moves.length) return;
    const expected = activeVariation.moves[stepIndex];
    const playedUci = game.coordToSq(moveObj.from.r, moveObj.from.c) +
                      game.coordToSq(moveObj.to.r, moveObj.to.c) +
                      (moveObj.prom ? moveObj.prom.toLowerCase() : '');

    const legal = game.getLegalMoves(game.turn);
    const playedSan = game.moveToSAN(moveObj, legal);

    if (playedUci !== expected.uci) {
      coachNoteEl.innerHTML = `<span class="error-text">Off-book move: you played <strong>${playedSan}</strong>, but the book move is <strong>${expected.san}</strong>.</span><br>${expected.note || ''}`;
      if (mode === 'drill') {
        drawArrows([{ uci: expected.uci, color: '#f59e0b', rank: 1 }]);
      }
      return;
    }

    game.makeMove(moveObj);
    stepIndex++;

    if (stepIndex < activeVariation.moves.length && game.turn !== playerColor) {
      const oppMove = activeVariation.moves[stepIndex];
      if (applyUciMove(oppMove.uci)) {
        stepIndex++;
      }
    }

    renderBoard();
    updateTrainerGuidance();
  }

  function renderPieceElement(pieceCode, extraClass = '') {
    const span = document.createElement('span');
    span.className = `piece ${pieceCode[0] === 'w' ? 'white-piece' : 'black-piece'} ${extraClass}`.trim();
    if (window.PIECE_SVGS && window.PIECE_SVGS[pieceCode]) {
      span.innerHTML = window.PIECE_SVGS[pieceCode];
    } else {
      span.textContent = PIECES[pieceCode] || '';
    }
    return span;
  }

  function renderBoard() {
    boardEl.innerHTML = '';
    for (let i = 0; i < 64; i++) {
      const displayR = Math.floor(i / 8);
      const displayC = i % 8;
      const r = flipped ? 7 - displayR : displayR;
      const c = flipped ? 7 - displayC : displayC;

      const sqDiv = document.createElement('div');
      const isLight = (r + c) % 2 === 0;
      sqDiv.className = `square ${isLight ? 'light' : 'dark'}`;
      sqDiv.dataset.r = r;
      sqDiv.dataset.c = c;

      if (selectedSq && selectedSq.r === r && selectedSq.c === c) {
        sqDiv.classList.add('selected');
      }
      if (legalTargets.some(m => m.to.r === r && m.to.c === c)) {
        sqDiv.classList.add('legal-target');
        if (game.board[r][c]) {
          sqDiv.classList.add('capture');
        }
      }

      if (game.history.length > 0) {
        const last = game.history[game.history.length - 1].move;
        if ((last.from.r === r && last.from.c === c) || (last.to.r === r && last.to.c === c)) {
          sqDiv.classList.add('last-move');
        }
      }

      if (displayC === 0) {
        const rankSpan = document.createElement('span');
        rankSpan.className = 'coord-rank';
        rankSpan.textContent = 8 - r;
        sqDiv.appendChild(rankSpan);
      }
      if (displayR === 7) {
        const fileSpan = document.createElement('span');
        fileSpan.className = 'coord-file';
        fileSpan.textContent = String.fromCharCode(97 + c);
        sqDiv.appendChild(fileSpan);
      }

      const piece = game.board[r][c];
      if (piece) {
        sqDiv.appendChild(renderPieceElement(piece));
      }

      sqDiv.addEventListener('click', () => onSquareClick(r, c));
      boardEl.appendChild(sqDiv);
    }

    updateGameStatus();
  }

  function updateGameStatus() {
    const legal = game.getLegalMoves(game.turn);
    const inChk = game.inCheck(game.turn);
    const turnName = game.turn === 'w' ? 'White' : 'Black';
    if (legal.length === 0) {
      if (inChk) {
        statusEl.textContent = `Checkmate! ${game.turn === 'w' ? 'Black' : 'White'} wins.`;
      } else {
        statusEl.textContent = 'Stalemate! Draw.';
      }
    } else if (aiThinking) {
      statusEl.textContent = `AI (${eloSelect.value} ELO) is thinking...`;
    } else {
      statusEl.textContent = `${turnName} to move${inChk ? ' (Check!)' : ''}`;
    }
  }

  function drawArrows(arrows) {
    arrowSvg.innerHTML = '';
    if (!arrows || arrows.length === 0) return;

    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    arrows.forEach((a, idx) => {
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
      marker.setAttribute('id', `arrowhead-${idx}`);
      marker.setAttribute('markerWidth', '3.6');
      marker.setAttribute('markerHeight', '3.6');
      marker.setAttribute('refX', '2.3');
      marker.setAttribute('refY', '1.8');
      marker.setAttribute('orient', 'auto');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M0,0 L3.6,1.8 L0,3.6 Z');
      path.setAttribute('fill', a.color);
      marker.appendChild(path);
      defs.appendChild(marker);
    });
    arrowSvg.appendChild(defs);

    arrows.forEach((a, idx) => {
      if (!a.uci || a.uci.length < 4) return;
      const from = game.sqToCoord(a.uci.slice(0, 2));
      const to = game.sqToCoord(a.uci.slice(2, 4));
      const fr = flipped ? 7 - from.r : from.r;
      const fc = flipped ? 7 - from.c : from.c;
      const tr = flipped ? 7 - to.r : to.r;
      const tc = flipped ? 7 - to.c : to.c;

      const x1 = fc * 12.5 + 6.25;
      const y1 = fr * 12.5 + 6.25;
      const x2 = tc * 12.5 + 6.25;
      const y2 = tr * 12.5 + 6.25;

      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len === 0) return;
      const shorten = 2.6;
      const ex = x2 - (dx / len) * shorten;
      const ey = y2 - (dy / len) * shorten;

      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('opacity', idx === 0 ? '0.68' : '0.52');

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', ex);
      line.setAttribute('y2', ey);
      line.setAttribute('stroke', a.color);
      line.setAttribute('stroke-width', idx === 0 ? '2.0' : '1.45');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('marker-end', `url(#arrowhead-${idx})`);

      group.appendChild(line);
      arrowSvg.appendChild(group);
    });
  }

  async function refreshAnalysis() {
    if (mode !== 'play') {
      updateTrainerGuidance();
      return;
    }

    const legal = game.getLegalMoves(game.turn);
    if (legal.length === 0) {
      drawArrows([]);
      topMovesEl.innerHTML = '<div class="hint-card">Game Over</div>';
      return;
    }

    if (game.turn === playerColor) {
      topMovesEl.innerHTML = '<div class="hint-card">Calculating Top 3 lines (3000+ ELO)...</div>';
      const suggestions = await engine.analyzePosition(game, {
        isPlayerHint: true,
        elo: parseInt(eloSelect.value, 10)
      });
      if (game.turn !== playerColor || mode !== 'play') return;
      topSuggestions = suggestions;
      const colors = ['#22c55e', '#3b82f6', '#f59e0b'];
      drawArrows(suggestions.map((s, i) => ({ uci: s.uci, color: colors[i] || '#3b82f6', rank: i + 1 })));
      renderTopMoveCards(suggestions, colors);
    } else {
      drawArrows([]);
      topMovesEl.innerHTML = '<div class="hint-card">Waiting for AI move...</div>';
      aiThinking = true;
      updateGameStatus();
      const aiChoices = await engine.analyzePosition(game, {
        isPlayerHint: false,
        elo: parseInt(eloSelect.value, 10)
      });
      aiThinking = false;
      if (game.turn === playerColor || mode !== 'play') return;
      if (aiChoices.length > 0) {
        game.makeMove(aiChoices[0].move);
        renderBoard();
        refreshAnalysis();
      } else {
        updateGameStatus();
      }
    }
  }

  function renderTopMoveCards(suggestions, colors) {
    topMovesEl.innerHTML = '';
    suggestions.forEach((s, idx) => {
      const card = document.createElement('div');
      card.className = 'hint-card';
      card.innerHTML = `
        <span class="rank-pill" style="background:${colors[idx]}">#${idx + 1}</span>
        <strong>${s.san}</strong>
        <span class="eval-tag">${s.displayScore}</span>
      `;
      card.addEventListener('click', () => {
        if (game.turn === playerColor && mode === 'play') {
          game.makeMove(s.move);
          selectedSq = null;
          legalTargets = [];
          renderBoard();
          refreshAnalysis();
        }
      });
      topMovesEl.appendChild(card);
    });
  }

  function executeMove(chosenMove) {
    selectedSq = null;
    legalTargets = [];
    if (mode === 'learn' || mode === 'drill') {
      handleTrainerMove(chosenMove);
      renderBoard();
    } else {
      game.makeMove(chosenMove);
      renderBoard();
      refreshAnalysis();
    }
  }

  function openPromotionModal(promMoves) {
    pendingPromoMoves = promMoves;
    promoChoices.innerHTML = '';
    ['Q', 'R', 'B', 'N'].forEach(pType => {
      const targetMove = promMoves.find(m => m.prom === pType);
      if (!targetMove) return;
      const btn = document.createElement('button');
      btn.className = 'promo-btn';
      btn.appendChild(renderPieceElement(playerColor + pType));
      btn.addEventListener('click', () => {
        promoModal.classList.add('hidden');
        pendingPromoMoves = null;
        executeMove(targetMove);
      });
      promoChoices.appendChild(btn);
    });
    promoModal.classList.remove('hidden');
  }

  function onSquareClick(r, c) {
    if (aiThinking) return;
    if (game.turn !== playerColor) return;

    const matchingMoves = legalTargets.filter(m => m.to.r === r && m.to.c === c);
    if (matchingMoves.length > 0) {
      if (matchingMoves.length > 1 && matchingMoves[0].prom && promoModal && promoChoices) {
        openPromotionModal(matchingMoves);
      } else {
        executeMove(matchingMoves[0]);
      }
      return;
    }

    const piece = game.board[r][c];
    if (piece && piece[0] === playerColor) {
      selectedSq = { r, c };
      legalTargets = game.getLegalMoves(playerColor).filter(m => m.from.r === r && m.from.c === c);
    } else {
      selectedSq = null;
      legalTargets = [];
    }
    renderBoard();
    if (mode === 'play') {
      const colors = ['#22c55e', '#3b82f6', '#f59e0b'];
      drawArrows(topSuggestions.map((s, i) => ({ uci: s.uci, color: colors[i] || '#3b82f6' })));
    } else {
      updateTrainerGuidance();
    }
  }

  /* UI Event Bindings */
  function syncModeFromUI() {
    mode = modeSelect.value;
    selectedSq = null;
    legalTargets = [];
    if (mode === 'play') {
      trainerPanel.classList.add('hidden');
      game.reset();
      flipped = (playerColor === 'b');
      renderBoard();
      refreshAnalysis();
    } else {
      trainerPanel.classList.remove('hidden');
      if (openingSelect.options.length === 0 || !activeOpening) {
        populateOpeningSelectors();
      }
      startVariation(parseInt(variationSelect.value, 10) || 0);
    }
  }

  colorSelect.addEventListener('change', () => {
    playerColor = colorSelect.value;
    flipped = (playerColor === 'b');
    selectedSq = null;
    legalTargets = [];
    if (mode === 'play') {
      game.reset();
      renderBoard();
      refreshAnalysis();
    } else {
      startVariation(parseInt(variationSelect.value, 10) || 0);
    }
  });

  eloSelect.addEventListener('change', () => {
    if (mode === 'play' && !aiThinking) {
      refreshAnalysis();
    }
  });

  modeSelect.addEventListener('change', syncModeFromUI);

  openingSelect.addEventListener('change', () => {
    selectOpening(parseInt(openingSelect.value, 10), true);
  });

  variationSelect.addEventListener('change', () => {
    startVariation(parseInt(variationSelect.value, 10));
  });

  document.getElementById('btn-restart-line').addEventListener('click', () => {
    startVariation(parseInt(variationSelect.value, 10) || 0);
  });

  document.getElementById('btn-flip').addEventListener('click', () => {
    flipped = !flipped;
    renderBoard();
    if (mode === 'play') {
      const colors = ['#22c55e', '#3b82f6', '#f59e0b'];
      drawArrows(topSuggestions.map((s, i) => ({ uci: s.uci, color: colors[i] || '#3b82f6' })));
    } else {
      updateTrainerGuidance();
    }
  });

  document.getElementById('btn-undo').addEventListener('click', () => {
    if (aiThinking) return;
    selectedSq = null;
    legalTargets = [];
    if (mode === 'play') {
      if (game.turn === playerColor && game.history.length >= 2) {
        game.undo();
        game.undo();
      } else if (game.history.length >= 1) {
        game.undo();
      }
      renderBoard();
      refreshAnalysis();
    } else {
      startVariation(parseInt(variationSelect.value, 10) || 0);
    }
  });

  document.getElementById('btn-new-game').addEventListener('click', () => {
    if (aiThinking) return;
    selectedSq = null;
    legalTargets = [];
    if (mode === 'play') {
      game.reset();
      renderBoard();
      refreshAnalysis();
    } else {
      startVariation(parseInt(variationSelect.value, 10) || 0);
    }
  });

  /* Custom PGN Importer */
  document.getElementById('btn-open-pgn').addEventListener('click', () => {
    pgnModal.classList.remove('hidden');
  });
  document.getElementById('btn-close-pgn').addEventListener('click', () => {
    pgnModal.classList.add('hidden');
  });
  document.getElementById('btn-save-pgn').addEventListener('click', () => {
    const title = document.getElementById('pgn-title').value.trim() || 'Custom Opening';
    const side = document.getElementById('pgn-side').value;
    const rawPgn = document.getElementById('pgn-text').value.trim();
    if (!rawPgn) return;

    const cleaned = rawPgn
      .replace(/\{[^}]*\}/g, '')
      .replace(/\d+\.(\.\.)?/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const tokens = cleaned.split(' ').filter(t => t && !['1-0','0-1','1/2-1/2','*'].includes(t));

    const tempGame = new ChessGame();
    const parsedMoves = [];
    for (const tok of tokens) {
      const legal = tempGame.getLegalMoves(tempGame.turn);
      const found = legal.find(m => tempGame.moveToSAN(m, legal).replace(/[+#]/g, '') === tok.replace(/[+#]/g, ''));
      if (!found) break;
      const res = tempGame.makeMove(found);
      parsedMoves.push({
        uci: res.uci,
        san: res.san,
        note: `Custom book move: ${res.san}`
      });
    }

    if (parsedMoves.length === 0) {
      alert('Could not parse valid moves from that PGN. Try standard SAN like: 1. e4 e5 2. Nf3 Nc6');
      return;
    }

    const customList = JSON.parse(localStorage.getItem('custom_chess_openings') || '[]');
    customList.push({
      name: title,
      side,
      lines: [{ name: 'Imported Line', moves: parsedMoves }]
    });
    localStorage.setItem('custom_chess_openings', JSON.stringify(customList));

    pgnModal.classList.add('hidden');
    document.getElementById('pgn-title').value = '';
    document.getElementById('pgn-text').value = '';
    populateOpeningSelectors();
    const newIdx = getOpeningsLibrary().length - 1;
    openingSelect.value = newIdx;
    selectOpening(newIdx, mode !== 'play');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  populateOpeningSelectors();
  syncModeFromUI();
});
