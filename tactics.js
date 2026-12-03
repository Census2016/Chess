/* tactics.js - Live Tactical Radar Overlay & Multi-Line Banner (No Outpost Highlights) */
(function () {
  const PIECE_NAMES = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };
  const PIECE_VALS = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  const UNICODE_MAP = {
    '♔': 'wK', '♕': 'wQ', '♖': 'wR', '♗': 'wB', '♘': 'wN', '♙': 'wP',
    '♚': 'bK', '♛': 'bQ', '♜': 'bR', '♝': 'bB', '♞': 'bN', '♟': 'bP'
  };

  // Exact unique path signatures from pieces.js so all 12 Cburnett SVGs resolve reliably
  const SVG_SIGNATURES = [
    { code: 'wK', sig: 'M22.5 11.63V6M20 8h5' },
    { code: 'bK', sig: 'M32 29.5s8.5-4 6.03-9.65' },
    { code: 'wQ', sig: 'M8 12a2 2 0 1 1-4 0' },
    { code: 'bQ', sig: 'circle cx="6" cy="12" r="2.75"' },
    { code: 'wR', sig: 'M9 39h27v-3H9v3zm3-3v-4h21v4H12zm-1-22V9' },
    { code: 'bR', sig: 'M14 29.5v-13h17v13H14z' },
    { code: 'wB', sig: 'M25 8a2.5 2.5 0 1 1-5 0' },
    { code: 'bB', sig: 'stroke="#fff" stroke-linejoin="miter"' },
    { code: 'wN', sig: 'M9.5 25.5a.5.5 0 1 1-1 0' },
    { code: 'bN', sig: 'M24.55 10.4l-.45 1.45' },
    { code: 'wP', sig: 'fill="#fff" stroke="#000" stroke-width="1.5" stroke-linecap="round"' },
    { code: 'bP', sig: 'fill="#000" stroke="#000" stroke-width="1.5" stroke-linecap="round"' }
  ];

  let tacticsEnabled = false;

  function sqName(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function identifyPieceFromEl(pieceEl) {
    if (!pieceEl) return null;
    const html = pieceEl.innerHTML || '';
    if (html.includes('<svg')) {
      for (const entry of SVG_SIGNATURES) {
        if (html.includes(entry.sig)) {
          return { color: entry.code[0], type: entry.code[1] };
        }
      }
    }
    const txt = (pieceEl.textContent || '').trim();
    if (UNICODE_MAP[txt]) {
      const code = UNICODE_MAP[txt];
      return { color: code[0], type: code[1] };
    }
    return null;
  }

  function readBoardFromDOM() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const sqEls = document.querySelectorAll('#chessboard .square');
    if (sqEls.length !== 64) return null;

    sqEls.forEach((sq) => {
      const r = parseInt(sq.dataset.r, 10);
      const c = parseInt(sq.dataset.c, 10);
      if (isNaN(r) || isNaN(c)) return;
      const pEl = sq.querySelector('.piece');
      if (pEl) {
        board[r][c] = identifyPieceFromEl(pEl);
      }
    });
    return board;
  }

  function getActiveTurn() {
    const status = document.getElementById('game-status');
    if (status && status.textContent.toLowerCase().includes('black to move')) return 'b';
    return 'w';
  }

  function getAttackedSquares(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const targets = [];
    const { color, type } = p;

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      for (const dc of [-1, 1]) {
        if (inBounds(r + dir, c + dc)) targets.push({ r: r + dir, c: c + dc });
      }
    } else if (type === 'N') {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) {
        if (inBounds(r + dr, c + dc)) targets.push({ r: r + dr, c: c + dc });
      }
    } else if (type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if ((dr || dc) && inBounds(r + dr, c + dc)) targets.push({ r: r + dr, c: c + dc });
        }
      }
    } else {
      const dirs = type === 'R' ? [[-1,0],[1,0],[0,-1],[0,1]]
                 : type === 'B' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
                 : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
      for (const [dr, dc] of dirs) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
          targets.push({ r: nr, c: nc });
          if (board[nr][nc]) break;
          nr += dr; nc += dc;
        }
      }
    }
    return targets;
  }

  function buildAttackMap(board, color) {
    const map = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => []));
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== color) continue;
        for (const t of getAttackedSquares(board, r, c)) {
          map[t.r][t.c].push({ r, c, piece: p });
        }
      }
    }
    return map;
  }

  function analyzeTactics(board, turn) {
    const opp = turn === 'w' ? 'b' : 'w';
    const myAttacks = buildAttackMap(board, turn);
    const oppAttacks = buildAttackMap(board, opp);

    const alerts = new Set();
    const targets = new Set();
    const xray = new Set();
    const findings = [];
    const seenKeys = new Set();

    function addFinding(key, text) {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        findings.push(text);
      }
    }

    // 1. Check Top-3 eval for forced mate sequences
    const firstEval = document.querySelector('#top-moves-list .eval-tag');
    if (firstEval && firstEval.textContent.includes('M')) {
      const mateTag = firstEval.textContent.trim();
      const isMyMate = (turn === 'w' && !mateTag.startsWith('-')) || (turn === 'b' && mateTag.startsWith('-'));
      if (isMyMate) {
        addFinding('forced-mate', `Forced Checkmate sequence available (${mateTag})`);
      }
    }

    // 2. Direct Attacks: Undefended enemy pieces & winning exchanges
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== opp || p.type === 'K') continue;
        const attackers = myAttacks[r][c];
        const defenders = oppAttacks[r][c];

        if (attackers.length > 0 && defenders.length === 0) {
          targets.add(`${r},${c}`);
          attackers.forEach(a => alerts.add(`${a.r},${a.c}`));
          const atk = attackers[0];
          addFinding(
            `loose-${r}-${c}`,
            `Undefended piece: ${PIECE_NAMES[atk.piece.type]} (${sqName(atk.r, atk.c)}) can capture free ${PIECE_NAMES[p.type]} on ${sqName(r, c)}`
          );
        } else if (attackers.length > 0) {
          const minAtkVal = Math.min(...attackers.map(a => PIECE_VALS[a.piece.type]));
          if (minAtkVal < PIECE_VALS[p.type]) {
            targets.add(`${r},${c}`);
            const lowAtk = attackers.find(a => PIECE_VALS[a.piece.type] === minAtkVal);
            if (lowAtk) alerts.add(`${lowAtk.r},${lowAtk.c}`);
            addFinding(
              `win-exch-${r}-${c}`,
              `Winning capture: ${PIECE_NAMES[lowAtk.piece.type]} (${sqName(lowAtk.r, lowAtk.c)}) attacks higher-value ${PIECE_NAMES[p.type]} on ${sqName(r, c)}`
            );
          }
        }
      }
    }

    // 3. Sliding Rays: Pins, Skewers & Discovered Attacks
    const slideDirs = [
      { dr: -1, dc: 0, types: ['R', 'Q'] },
      { dr: 1, dc: 0, types: ['R', 'Q'] },
      { dr: 0, dc: -1, types: ['R', 'Q'] },
      { dr: 0, dc: 1, types: ['R', 'Q'] },
      { dr: -1, dc: -1, types: ['B', 'Q'] },
      { dr: -1, dc: 1, types: ['B', 'Q'] },
      { dr: 1, dc: -1, types: ['B', 'Q'] },
      { dr: 1, dc: 1, types: ['B', 'Q'] }
    ];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const slider = board[r][c];
        if (!slider || slider.color !== turn) continue;

        for (const d of slideDirs) {
          if (!d.types.includes(slider.type)) continue;
          const ray = [];
          let nr = r + d.dr, nc = c + d.dc;
          while (inBounds(nr, nc) && ray.length < 2) {
            if (board[nr][nc]) ray.push({ r: nr, c: nc, p: board[nr][nc] });
            nr += d.dr; nc += d.dc;
          }
          if (ray.length < 2) continue;

          const [first, second] = ray;
          if (first.p.color === opp && second.p.color === opp) {
            if (second.p.type === 'K' || PIECE_VALS[second.p.type] > PIECE_VALS[first.p.type]) {
              alerts.add(`${r},${c}`);
              xray.add(`${first.r},${first.c}`);
              targets.add(`${second.r},${second.c}`);
              const pinLabel = second.p.type === 'K' ? 'Absolute pin' : 'Relative pin';
              addFinding(
                `pin-${r}-${c}-${first.r}-${first.c}`,
                `${pinLabel}: ${PIECE_NAMES[slider.type]} (${sqName(r, c)}) pins ${PIECE_NAMES[first.p.type]} (${sqName(first.r, first.c)}) to ${PIECE_NAMES[second.p.type]} (${sqName(second.r, second.c)})`
              );
            } else if (PIECE_VALS[first.p.type] >= 5 && PIECE_VALS[first.p.type] > PIECE_VALS[second.p.type]) {
              alerts.add(`${r},${c}`);
              targets.add(`${first.r},${first.c}`);
              xray.add(`${second.r},${second.c}`);
              addFinding(
                `skewer-${r}-${c}-${first.r}-${first.c}`,
                `Skewer: ${PIECE_NAMES[slider.type]} (${sqName(r, c)}) skewers ${PIECE_NAMES[first.p.type]} (${sqName(first.r, first.c)}) and ${PIECE_NAMES[second.p.type]} (${sqName(second.r, second.c)})`
              );
            }
          } else if (first.p.color === turn && second.p.color === opp && (second.p.type === 'K' || PIECE_VALS[second.p.type] >= 3)) {
            alerts.add(`${first.r},${first.c}`);
            targets.add(`${second.r},${second.c}`);
            const discLabel = second.p.type === 'K' ? 'Discovered check' : 'Discovered attack';
            addFinding(
              `disc-${first.r}-${first.c}-${second.r}-${second.c}`,
              `${discLabel}: Moving ${PIECE_NAMES[first.p.type]} (${sqName(first.r, first.c)}) uncovers ${PIECE_NAMES[slider.type]} onto ${PIECE_NAMES[second.p.type]} (${sqName(second.r, second.c)})`
            );
          }
        }
      }
    }

    // 4. One-Move Knight & Pawn Forks (including Royal Forks)
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== turn || (p.type !== 'N' && p.type !== 'P')) continue;

        const candidates = p.type === 'N'
          ? getAttackedSquares(board, r, c).filter(t => !board[t.r][t.c] || board[t.r][t.c].color === opp)
          : [{ r: r + (turn === 'w' ? -1 : 1), c }].filter(t => inBounds(t.r, t.c) && !board[t.r][t.c]);

        for (const dest of candidates) {
          if (oppAttacks[dest.r][dest.c].length > 0 && myAttacks[dest.r][dest.c].length === 0) continue;
          const tempBoard = board.map(row => row.slice());
          tempBoard[dest.r][dest.c] = p;
          tempBoard[r][c] = null;

          const hits = getAttackedSquares(tempBoard, dest.r, dest.c)
            .map(t => ({ r: t.r, c: t.c, p: tempBoard[t.r][t.c] }))
            .filter(x => x.p && x.p.color === opp && (x.p.type === 'K' || PIECE_VALS[x.p.type] >= 3));

          if (hits.length >= 2) {
            alerts.add(`${r},${c}`);
            hits.forEach(h => targets.add(`${h.r},${h.c}`));
            const isRoyal = hits.some(h => h.p.type === 'K');
            const forkNames = hits.slice(0, 2).map(h => `${PIECE_NAMES[h.p.type]} (${sqName(h.r, h.c)})`).join(' & ');
            addFinding(
              `fork-${r}-${c}-${dest.r}-${dest.c}`,
              `${isRoyal ? 'Royal fork' : 'Fork'} available: ${PIECE_NAMES[p.type]} to ${sqName(dest.r, dest.c)} forks ${forkNames}`
            );
          }
        }
      }
    }

    // 5. Overloaded Defenders / Deflection Targets
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const def = board[r][c];
        if (!def || def.color !== opp || def.type === 'K') continue;
        const guardedValuables = getAttackedSquares(board, r, c)
          .map(t => ({ r: t.r, c: t.c, p: board[t.r][t.c] }))
          .filter(x => x.p && x.p.color === opp && x.p.type !== 'K' && PIECE_VALS[x.p.type] >= 3 && myAttacks[x.r][x.c].length > 0);

        if (guardedValuables.length >= 2) {
          targets.add(`${r},${c}`);
          addFinding(
            `overload-${r}-${c}`,
            `Overloaded defender: Enemy ${PIECE_NAMES[def.type]} (${sqName(r, c)}) guards multiple attacked pieces`
          );
        }
      }
    }

    // 6. Back-Rank Mate Vulnerability
    const oppBackRank = opp === 'w' ? 7 : 0;
    const shieldRank = opp === 'w' ? 6 : 1;
    for (let c = 0; c < 8; c++) {
      const k = board[oppBackRank][c];
      if (k && k.color === opp && k.type === 'K') {
        const shieldCols = [c - 1, c, c + 1].filter(sc => sc >= 0 && sc < 8);
        const boxedIn = shieldCols.every(sc => board[shieldRank][sc] && board[shieldRank][sc].color === opp && board[shieldRank][sc].type === 'P');
        const hasHeavyPiece = board.some(row => row.some(cell => cell && cell.color === turn && (cell.type === 'R' || cell.type === 'Q')));
        if (boxedIn && hasHeavyPiece) {
          targets.add(`${oppBackRank},${c}`);
          addFinding(
            `backrank-${oppBackRank}-${c}`,
            `Back-rank threat: Enemy King on ${sqName(oppBackRank, c)} is trapped behind its pawns`
          );
        }
      }
    }

    return { alerts, targets, xray, findings };
  }

  function clearVisuals() {
    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray');
    });
  }

  function renderTactics() {
    const banner = document.getElementById('tactics-banner');
    const btn = document.getElementById('btn-tactics');
    if (btn) btn.classList.toggle('active', tacticsEnabled);

    if (!tacticsEnabled) {
      clearVisuals();
      if (banner) banner.classList.add('hidden');
      return;
    }

    const board = readBoardFromDOM();
    if (!board) return;

    const turn = getActiveTurn();
    const turnName = turn === 'w' ? 'White' : 'Black';
    const { alerts, targets, xray, findings } = analyzeTactics(board, turn);

    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      const key = `${sq.dataset.r},${sq.dataset.c}`;
      sq.classList.toggle('tac-alert', alerts.has(key));
      sq.classList.toggle('tac-target', !alerts.has(key) && targets.has(key));
      sq.classList.toggle('tac-xray', !alerts.has(key) && !targets.has(key) && xray.has(key));
    });

    if (banner) {
      banner.classList.remove('hidden');
      const lines = findings.length > 0
        ? findings.slice(0, 5)
        : ['No immediate tactical motifs available in this position.'];

      const linesHtml = lines
        .map((item) => `<div class="tac-line">${item}</div>`)
        .join('');

      banner.innerHTML = `<div class="tac-header">⚡ Tactics (${turnName}):</div>${linesHtml}`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        tacticsEnabled = !tacticsEnabled;
        renderTactics();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const boardObs = new MutationObserver(() => {
        if (tacticsEnabled) renderTactics();
      });
      boardObs.observe(boardEl, { childList: true });
    }

    const topMovesEl = document.getElementById('top-moves-list');
    if (topMovesEl) {
      const movesObs = new MutationObserver(() => {
        if (tacticsEnabled) renderTactics();
      });
      movesObs.observe(topMovesEl, { childList: true });
    }
  });
})();
