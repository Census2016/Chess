/* tactics.js - Live Tactical Motif Radar & Attacker/Defender Counter Badges */
(function () {
  let radarEnabled = false;

  const PIECE_NAMES = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };
  const PIECE_VALS = { P: 1, N: 3, B: 3.1, R: 5, Q: 9, K: 100 };

  const PATH_SIGNATURES = [
    { type: 'K', sig: 'M22.5 11.63V6' },
    { type: 'Q', sig: 'M9 26c8.5-1.5 21-1.5 27 0' },
    { type: 'R', sig: 'M9 39h27v-3H9v3z' },
    { type: 'B', sig: 'M9 36c3.39-.97 10.11.43 13.5-2' },
    { type: 'N', sig: 'M22 10c10.5 1 16.5 8 16 29H15' },
    { type: 'P', sig: 'M22.5 9c-2.21 0-4 1.79-4 4' }
  ];

  const UNICODE_MAP = {
    '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P',
    '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': 'P'
  };

  function identifyPiece(sqEl) {
    const pEl = sqEl.querySelector('.piece');
    if (!pEl) return null;

    const color = pEl.classList.contains('white-piece')
      ? 'w'
      : pEl.classList.contains('black-piece')
        ? 'b'
        : null;
    if (!color) return null;

    const svg = pEl.querySelector('svg');
    if (svg) {
      const html = svg.innerHTML;
      for (const item of PATH_SIGNATURES) {
        if (html.includes(item.sig)) return color + item.type;
      }
    }

    const txt = pEl.textContent.trim();
    if (UNICODE_MAP[txt]) return color + UNICODE_MAP[txt];
    return null;
  }

  function readBoardFromDOM() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const sqMap = {};
    const squares = document.querySelectorAll('#chessboard .square');
    squares.forEach((sq) => {
      const r = parseInt(sq.dataset.r, 10);
      const c = parseInt(sq.dataset.c, 10);
      if (isNaN(r) || isNaN(c)) return;
      sqMap[`${r},${c}`] = sq;
      board[r][c] = identifyPiece(sq);
    });
    return { board, sqMap };
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function sqName(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function getPlayerColor() {
    const sel = document.getElementById('player-color');
    return sel ? sel.value : 'w';
  }

  function getActiveTurn() {
    const statusEl = document.getElementById('game-status');
    if (!statusEl) return getPlayerColor();
    const txt = statusEl.textContent || '';
    if (txt.includes('Black to move')) return 'b';
    if (txt.includes('White to move')) return 'w';
    return getPlayerColor();
  }

  function isSliderCompatible(pieceType, dr, dc) {
    const isOrth = dr === 0 || dc === 0;
    const isDiag = Math.abs(dr) === Math.abs(dc);
    if (pieceType === 'Q') return isOrth || isDiag;
    if (pieceType === 'R') return isOrth;
    if (pieceType === 'B') return isDiag;
    return false;
  }

  // Counts direct attackers + aligned behind-piece X-ray battery attackers of `byColor` on (r, c)
  function countAttackersWithBatteries(board, r, c, byColor) {
    const list = [];

    // Pawns
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = r + pawnDir;
      const pc = c + dc;
      if (inBounds(pr, pc) && board[pr][pc] === byColor + 'P') {
        list.push({ r: pr, c: pc, piece: byColor + 'P', xray: false });
      }
    }

    // Knights
    const kOffsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (const [dr, dc] of kOffsets) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc] === byColor + 'N') {
        list.push({ r: nr, c: nc, piece: byColor + 'N', xray: false });
      }
    }

    // King
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const kr = r + dr;
        const kc = c + dc;
        if (inBounds(kr, kc) && board[kr][kc] === byColor + 'K') {
          list.push({ r: kr, c: kc, piece: byColor + 'K', xray: false });
        }
      }
    }

    // Sliding rays (direct + aligned same-color battery pieces behind the first attacker)
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      let seenFriendlySlider = false;

      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p[0] === byColor && isSliderCompatible(p[1], dr, dc)) {
            list.push({ r: nr, c: nc, piece: p, xray: seenFriendlySlider });
            seenFriendlySlider = true;
          } else {
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
    }

    return list;
  }

  function findKing(board, color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c] === color + 'K') return { r, c };
      }
    }
    return null;
  }

  function generatePieceMoves(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const color = p[0];
    const opp = color === 'w' ? 'b' : 'w';
    const type = p[1];
    const moves = [];

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      const startRank = color === 'w' ? 6 : 1;
      if (inBounds(r + dir, c) && !board[r + dir][c]) {
        moves.push({ r: r + dir, c });
        if (r === startRank && !board[r + 2 * dir][c]) {
          moves.push({ r: r + 2 * dir, c });
        }
      }
      for (const dc of [-1, 1]) {
        const nr = r + dir;
        const nc = c + dc;
        if (inBounds(nr, nc) && board[nr][nc] && board[nr][nc][0] === opp) {
          moves.push({ r: nr, c: nc });
        }
      }
    } else if (type === 'N') {
      const offsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
      for (const [dr, dc] of offsets) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && (!board[nr][nc] || board[nr][nc][0] === opp)) {
          moves.push({ r: nr, c: nc });
        }
      }
    } else if (type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && (!board[nr][nc] || board[nr][nc][0] === opp)) {
            moves.push({ r: nr, c: nc });
          }
        }
      }
    } else {
      const dirs = type === 'R'
        ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
        : type === 'B'
          ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
          : [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (!target) {
            moves.push({ r: nr, c: nc });
          } else {
            if (target[0] === opp) moves.push({ r: nr, c: nc });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    }
    return moves;
  }

  function analyzeBoardTactics(board, side) {
    const opp = side === 'w' ? 'b' : 'w';
    const alerts = [];
    const highlights = [];
    const seenKeys = new Set();
    const counters = [];

    function addMotif(key, text, sqList) {
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      alerts.push(text);
      for (const item of sqList) {
        highlights.push(item);
      }
    }

    // 0. Attacker vs. Defender Counter Badges on all occupied squares
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[1] === 'K') continue;
        const owner = p[0];
        const enemy = owner === 'w' ? 'b' : 'w';

        const attackers = countAttackersWithBatteries(board, r, c, enemy);
        const defenders = countAttackersWithBatteries(board, r, c, owner);
        const net = attackers.length - defenders.length;

        if (net > 0) {
          const isEnemyPiece = owner === opp;
          counters.push({
            r,
            c,
            net,
            variant: isEnemyPiece ? 'green' : 'red',
            title: isEnemyPiece
              ? `${PIECE_NAMES[p[1]]} on ${sqName(r, c)}: ${attackers.length} attacker(s) vs ${defenders.length} defender(s) (+${net} advantage)`
              : `Your ${PIECE_NAMES[p[1]]} on ${sqName(r, c)} is under-defended: ${attackers.length} attacker(s) vs ${defenders.length} defender(s) (+${net} danger)`
          });
        }
      }
    }

    // 1. Check Stockfish Top-1 evaluation for forced mate alerts
    const firstEvalEl = document.querySelector('#top-moves-list .eval-tag');
    if (firstEvalEl) {
      const evalTxt = firstEvalEl.textContent.trim();
      if (evalTxt.includes('M')) {
        const isWhiteMate = evalTxt.startsWith('+');
        if ((side === 'w' && isWhiteMate) || (side === 'b' && !isWhiteMate)) {
          const oppKing = findKing(board, opp);
          addMotif(
            'forced-mate',
            `Forced Checkmate (${evalTxt.replace('+', '')}): Forcing mating sequence available`,
            oppKing ? [{ r: oppKing.r, c: oppKing.c, cls: 'tac-target' }] : []
          );
        }
      }
    }

    // 2. Pins, Skewers, and Discovered Attacks along orthogonal & diagonal rays
    const allDirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[0] !== side) continue;
        const type = p[1];
        if (type !== 'R' && type !== 'B' && type !== 'Q') continue;

        for (const [dr, dc] of allDirs) {
          if (!isSliderCompatible(type, dr, dc)) continue;

          const rayPieces = [];
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            if (board[nr][nc]) {
              rayPieces.push({ r: nr, c: nc, piece: board[nr][nc] });
              if (rayPieces.length === 2) break;
            }
            nr += dr;
            nc += dc;
          }

          if (rayPieces.length === 2) {
            const first = rayPieces[0];
            const second = rayPieces[1];

            // Pin or Skewer
            if (first.piece[0] === opp && second.piece[0] === opp) {
              const v1 = PIECE_VALS[first.piece[1]];
              const v2 = PIECE_VALS[second.piece[1]];
              if (second.piece[1] === 'K' || v2 > v1) {
                const pinKind = second.piece[1] === 'K' ? 'Absolute Pin' : 'Relative Pin';
                addMotif(
                  `pin-${r}-${c}-${first.r}-${first.c}`,
                  `${pinKind}: ${PIECE_NAMES[type]} (${sqName(r, c)}) pins ${PIECE_NAMES[first.piece[1]]} (${sqName(first.r, first.c)}) to ${PIECE_NAMES[second.piece[1]]}`,
                  [
                    { r, c, cls: 'tac-alert' },
                    { r: first.r, c: first.c, cls: 'tac-xray' },
                    { r: second.r, c: second.c, cls: 'tac-target' }
                  ]
                );
              } else if (v1 > v2 && v1 >= 5) {
                addMotif(
                  `skewer-${r}-${c}-${first.r}-${first.c}`,
                  `Skewer: ${PIECE_NAMES[type]} (${sqName(r, c)}) skewers ${PIECE_NAMES[first.piece[1]]} (${sqName(first.r, first.c)}) to ${PIECE_NAMES[second.piece[1]]}`,
                  [
                    { r, c, cls: 'tac-alert' },
                    { r: first.r, c: first.c, cls: 'tac-target' },
                    { r: second.r, c: second.c, cls: 'tac-xray' }
                  ]
                );
              }
            }

            // Discovered Attack / Double Check
            if (first.piece[0] === side && second.piece[0] === opp) {
              const targetVal = PIECE_VALS[second.piece[1]];
              const secondDefenders = countAttackersWithBatteries(board, second.r, second.c, opp);
              if (second.piece[1] === 'K' || targetVal >= 3 || secondDefenders.length === 0) {
                const label = second.piece[1] === 'K' ? 'Discovered Check / Double Check' : 'Discovered Attack';
                addMotif(
                  `disc-${first.r}-${first.c}-${second.r}-${second.c}`,
                  `${label}: Moving ${PIECE_NAMES[first.piece[1]]} (${sqName(first.r, first.c)}) unleashes ${PIECE_NAMES[type]} on ${PIECE_NAMES[second.piece[1]]} (${sqName(second.r, second.c)})`,
                  [
                    { r: first.r, c: first.c, cls: 'tac-alert' },
                    { r: second.r, c: second.c, cls: 'tac-target' }
                  ]
                );
              }
            }
          }
        }
      }
    }

    // 3. Direct Attacks on Undefended Pieces & Overloaded Defenders
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const target = board[r][c];
        if (!target || target[0] !== opp || target[1] === 'K') continue;

        const attackers = countAttackersWithBatteries(board, r, c, side);
        if (attackers.length === 0) continue;

        const defenders = countAttackersWithBatteries(board, r, c, opp);
        const atk = attackers[0];

        if (defenders.length === 0) {
          addMotif(
            `hanging-${r}-${c}`,
            `Undefended Piece: ${PIECE_NAMES[atk.piece[1]]} (${sqName(atk.r, atk.c)}) attacks loose ${PIECE_NAMES[target[1]]} on ${sqName(r, c)}`,
            [
              { r: atk.r, c: atk.c, cls: 'tac-alert' },
              { r, c, cls: 'tac-target' }
            ]
          );
        } else if (attackers.length > defenders.length) {
          addMotif(
            `outnumbered-${r}-${c}`,
            `Outnumbered Target: ${PIECE_NAMES[target[1]]} on ${sqName(r, c)} has ${attackers.length} attackers vs ${defenders.length} defender(s)`,
            [
              { r: atk.r, c: atk.c, cls: 'tac-alert' },
              { r, c, cls: 'tac-target' }
            ]
          );
        } else if (defenders.length === 1 && defenders[0].piece[1] !== 'K') {
          const def = defenders[0];
          let defendedCount = 0;
          for (let tr = 0; tr < 8; tr++) {
            for (let tc = 0; tc < 8; tc++) {
              const ally = board[tr][tc];
              if (!ally || ally[0] !== opp || (tr === r && tc === c)) continue;
              const allyAttackers = countAttackersWithBatteries(board, tr, tc, side);
              if (allyAttackers.length > 0) {
                const allyDefs = countAttackersWithBatteries(board, tr, tc, opp);
                if (allyDefs.some((d) => d.r === def.r && d.c === def.c)) {
                  defendedCount++;
                }
              }
            }
          }
          if (defendedCount >= 1) {
            addMotif(
              `overload-${def.r}-${def.c}`,
              `Overloaded Defender / Deflection: ${PIECE_NAMES[def.piece[1]]} (${sqName(def.r, def.c)}) is tied down defending multiple attacked pieces`,
              [
                { r: def.r, c: def.c, cls: 'tac-target' },
                { r, c, cls: 'tac-alert' }
              ]
            );
          }
        }
      }
    }

    // 4. One-Move Forks & Double Attacks
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[0] !== side || p[1] === 'K') continue;
        const candMoves = generatePieceMoves(board, r, c);

        for (const mv of candMoves) {
          const destDefenders = countAttackersWithBatteries(board, mv.r, mv.c, opp);
          if (destDefenders.length > 0 && PIECE_VALS[p[1]] > 1) continue;

          const sim = board.map((row) => [...row]);
          sim[mv.r][mv.c] = p;
          sim[r][c] = null;

          const targets = [];
          for (let tr = 0; tr < 8; tr++) {
            for (let tc = 0; tc < 8; tc++) {
              const tp = sim[tr][tc];
              if (!tp || tp[0] !== opp) continue;
              const atks = countAttackersWithBatteries(sim, tr, tc, side);
              if (atks.some((a) => a.r === mv.r && a.c === mv.c)) {
                const tDefs = countAttackersWithBatteries(sim, tr, tc, opp);
                if (tp[1] === 'K' || PIECE_VALS[tp[1]] > PIECE_VALS[p[1]] || tDefs.length === 0) {
                  targets.push({ r: tr, c: tc, piece: tp });
                }
              }
            }
          }

          if (targets.length >= 2) {
            const hasKing = targets.some((t) => t.piece[1] === 'K');
            const forkTitle = hasKing ? 'Royal Fork / Double Attack' : 'Fork Threat';
            const tDesc = targets.slice(0, 2).map((t) => `${PIECE_NAMES[t.piece[1]]} (${sqName(t.r, t.c)})`).join(' & ');
            addMotif(
              `fork-${r}-${c}-${mv.r}-${mv.c}`,
              `${forkTitle}: ${PIECE_NAMES[p[1]]} to ${sqName(mv.r, mv.c)} forks ${tDesc}`,
              [
                { r, c, cls: 'tac-alert' },
                { r: targets[0].r, c: targets[0].c, cls: 'tac-target' },
                { r: targets[1].r, c: targets[1].c, cls: 'tac-target' }
              ]
            );
            break;
          }
        }
      }
    }

    // 5. Back-Rank Mate Vulnerability (only if attacking side actually has a Rook or Queen)
    const hasHeavyPiece = board.some((row) =>
      row.some((p) => p && p[0] === side && (p[1] === 'R' || p[1] === 'Q'))
    );
    const oppKing = findKing(board, opp);
    const backRank = opp === 'w' ? 7 : 0;
    const escapeRank = opp === 'w' ? 6 : 1;
    if (hasHeavyPiece && oppKing && oppKing.r === backRank) {
      let hasLuft = false;
      for (const dc of [-1, 0, 1]) {
        const ec = oppKing.c + dc;
        if (inBounds(escapeRank, ec)) {
          const blocker = board[escapeRank][ec];
          if (!blocker || blocker[0] !== opp) {
            hasLuft = true;
            break;
          }
        }
      }
      if (!hasLuft) {
        addMotif(
          `backrank-${opp}`,
          `Back-Rank Threat: ${opp === 'w' ? 'White' : 'Black'}'s king on ${sqName(oppKing.r, oppKing.c)} lacks luft on the back rank`,
          [{ r: oppKing.r, c: oppKing.c, cls: 'tac-target' }]
        );
      }
    }

    return { alerts, highlights, counters };
  }

  function clearOverlays() {
    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray');
      const oldBadge = sq.querySelector('.atk-badge');
      if (oldBadge) oldBadge.remove();
    });
  }

  function renderTacticsRadar() {
    const banner = document.getElementById('tactics-banner');
    const btn = document.getElementById('btn-tactics');
    if (btn) btn.classList.toggle('active', radarEnabled);

    if (!radarEnabled) {
      clearOverlays();
      if (banner) banner.classList.add('hidden');
      return;
    }

    const { board, sqMap } = readBoardFromDOM();
    const activeSide = getActiveTurn();
    const { alerts, highlights, counters } = analyzeBoardTactics(board, activeSide);

    clearOverlays();

    for (const h of highlights) {
      const sq = sqMap[`${h.r},${h.c}`];
      if (sq) sq.classList.add(h.cls);
    }

    for (const item of counters) {
      const sq = sqMap[`${item.r},${item.c}`];
      if (!sq) continue;
      const badge = document.createElement('span');
      badge.className = `atk-badge ${item.variant}`;
      badge.textContent = `+${item.net}`;
      badge.title = item.title;
      sq.appendChild(badge);
    }

    if (banner) {
      banner.classList.remove('hidden');
      banner.innerHTML = '';

      const header = document.createElement('div');
      header.className = 'tac-header';
      header.textContent = `⚡ Tactics (${activeSide === 'w' ? 'White' : 'Black'}):`;
      banner.appendChild(header);

      if (alerts.length > 0) {
        alerts.slice(0, 5).forEach((text) => {
          const line = document.createElement('div');
          line.className = 'tac-line';
          line.textContent = text;
          banner.appendChild(line);
        });
      } else {
        const line = document.createElement('div');
        line.className = 'tac-line tac-muted';
        line.textContent = 'No immediate tactical motifs—focus on piece coordination & king safety.';
        banner.appendChild(line);
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        radarEnabled = !radarEnabled;
        renderTacticsRadar();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const observer = new MutationObserver(() => {
        if (radarEnabled) {
          setTimeout(renderTacticsRadar, 15);
        }
      });
      observer.observe(boardEl, { childList: true });
    }

    const topMovesEl = document.getElementById('top-moves-list');
    if (topMovesEl) {
      const moveObserver = new MutationObserver(() => {
        if (radarEnabled) {
          setTimeout(renderTacticsRadar, 15);
        }
      });
      moveObserver.observe(topMovesEl, { childList: true });
    }
  });
})();
