/* tactics.js - Live Tactical & Optimal Placement Radar (v2 - Exact SVG Signature & Full Motif Scanner) */
(function () {
  let radarActive = false;

  const PIECE_NAMES = {
    P: 'Pawn',
    N: 'Knight',
    B: 'Bishop',
    R: 'Rook',
    Q: 'Queen',
    K: 'King'
  };

  const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  // Unique path substrings verified directly against pieces.js (Cburnett SVGs)
  const SVG_SIGNATURES = [
    { code: 'wK', sig: 'M22.5 11.63V6M20 8h5' },
    { code: 'bK', sig: 'M32 29.5s8.5-4 6.03-9.65' },
    { code: 'wQ', sig: 'M8 12a2 2 0 1 1-4 0' },
    { code: 'bQ', sig: 'circle cx="6" cy="12" r="2.75"' },
    { code: 'wR', sig: 'M31 29.5l1.5 2.5h-20l1.5-2.5' },
    { code: 'bR', sig: 'M14 29.5v-13h17v13H14z' },
    { code: 'wB', sig: 'M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke-linejoin' },
    { code: 'bB', sig: 'stroke="#fff" stroke-linejoin="miter"' },
    { code: 'wN', sig: 'M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0zm5.433-9.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z" fill="#000"' },
    { code: 'bN', sig: 'M24.55 10.4l-.45 1.45' },
    { code: 'wP', sig: 'fill="#fff" stroke="#000" stroke-width="1.5" stroke-linecap="round"' },
    { code: 'bP', sig: 'fill="#000" stroke="#000" stroke-width="1.5" stroke-linecap="round"' }
  ];

  const UNICODE_MAP = {
    '♔': 'wK', '♕': 'wQ', '♖': 'wR', '♗': 'wB', '♘': 'wN', '♙': 'wP',
    '♚': 'bK', '♛': 'bQ', '♜': 'bR', '♝': 'bB', '♞': 'bN', '♟': 'bP'
  };

  function identifyPiece(pieceEl) {
    if (!pieceEl) return null;
    const html = pieceEl.innerHTML || '';
    if (html.includes('<svg')) {
      for (const entry of SVG_SIGNATURES) {
        if (html.includes(entry.sig)) {
          return { color: entry.code[0], type: entry.code[1], code: entry.code };
        }
      }
    }
    const txt = (pieceEl.textContent || '').trim();
    if (UNICODE_MAP[txt]) {
      const code = UNICODE_MAP[txt];
      return { color: code[0], type: code[1], code };
    }
    return null;
  }

  function readBoardFromDOM() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const sqMap = Array.from({ length: 8 }, () => Array(8).fill(null));
    const squares = document.querySelectorAll('#chessboard .square');
    squares.forEach((sq) => {
      const r = parseInt(sq.dataset.r, 10);
      const c = parseInt(sq.dataset.c, 10);
      if (isNaN(r) || isNaN(c)) return;
      sqMap[r][c] = sq;
      const pEl = sq.querySelector('.piece');
      board[r][c] = identifyPiece(pEl);
    });
    return { board, sqMap };
  }

  function sqName(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function getActiveTurn() {
    const statusEl = document.getElementById('game-status');
    if (statusEl && statusEl.textContent.toLowerCase().includes('black to move')) {
      return 'b';
    }
    return 'w';
  }

  function getAttackers(board, targetR, targetC, byColor) {
    const attackers = [];
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = targetR + pawnDir;
      const pc = targetC + dc;
      if (inBounds(pr, pc) && board[pr][pc]?.code === byColor + 'P') {
        attackers.push({ r: pr, c: pc, piece: board[pr][pc] });
      }
    }

    const knightSteps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (const [dr, dc] of knightSteps) {
      const nr = targetR + dr;
      const nc = targetC + dc;
      if (inBounds(nr, nc) && board[nr][nc]?.code === byColor + 'N') {
        attackers.push({ r: nr, c: nc, piece: board[nr][nc] });
      }
    }

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const kr = targetR + dr;
        const kc = targetC + dc;
        if (inBounds(kr, kc) && board[kr][kc]?.code === byColor + 'K') {
          attackers.push({ r: kr, c: kc, piece: board[kr][kc] });
        }
      }
    }

    const rays = [
      { dr: -1, dc: 0, types: ['R', 'Q'] },
      { dr: 1, dc: 0, types: ['R', 'Q'] },
      { dr: 0, dc: -1, types: ['R', 'Q'] },
      { dr: 0, dc: 1, types: ['R', 'Q'] },
      { dr: -1, dc: -1, types: ['B', 'Q'] },
      { dr: -1, dc: 1, types: ['B', 'Q'] },
      { dr: 1, dc: -1, types: ['B', 'Q'] },
      { dr: 1, dc: 1, types: ['B', 'Q'] }
    ];

    for (const ray of rays) {
      let nr = targetR + ray.dr;
      let nc = targetC + ray.dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p.color === byColor && ray.types.includes(p.type)) {
            attackers.push({ r: nr, c: nc, piece: p });
          }
          break;
        }
        nr += ray.dr;
        nc += ray.dc;
      }
    }
    return attackers;
  }

  function getReachableSquares(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const moves = [];
    const color = p.color;
    const opp = color === 'w' ? 'b' : 'w';

    if (p.type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      if (inBounds(r + dir, c) && !board[r + dir][c]) {
        moves.push({ r: r + dir, c });
        const startRank = color === 'w' ? 6 : 1;
        if (r === startRank && !board[r + 2 * dir][c]) {
          moves.push({ r: r + 2 * dir, c });
        }
      }
      for (const dc of [-1, 1]) {
        const nr = r + dir;
        const nc = c + dc;
        if (inBounds(nr, nc) && board[nr][nc]?.color === opp) {
          moves.push({ r: nr, c: nc });
        }
      }
    } else if (p.type === 'N') {
      const steps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
      for (const [dr, dc] of steps) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && board[nr][nc]?.color !== color) {
          moves.push({ r: nr, c: nc });
        }
      }
    } else if (p.type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && board[nr][nc]?.color !== color) {
            moves.push({ r: nr, c: nc });
          }
        }
      }
    } else {
      const dirs = p.type === 'R'
        ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
        : p.type === 'B'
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
            if (target.color === opp) moves.push({ r: nr, c: nc });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    }
    return moves;
  }

  function cloneBoard(board) {
    return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  }

  function analyzeTactics(board, turn) {
    const opp = turn === 'w' ? 'b' : 'w';
    const findings = [];
    const seenKeys = new Set();

    function addFinding(key, text, highlights) {
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      findings.push({ text, highlights });
    }

    // 0. Check if top engine move already spots a forced checkmate
    const topEval = document.querySelector('#top-moves-list .hint-card .eval-tag');
    if (topEval && topEval.textContent.includes('M')) {
      const evalStr = topEval.textContent.trim();
      const isWhiteMate = !evalStr.startsWith('-');
      if ((turn === 'w' && isWhiteMate) || (turn === 'b' && !isWhiteMate)) {
        addFinding(`mate-${evalStr}`, `Forced Mate (${evalStr}): Winning mating sequence available`, []);
      }
    }

    // 1. Direct attacks on undefended enemy pieces & higher-value targets
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const target = board[r][c];
        if (!target || target.color !== opp || target.type === 'K') continue;

        const myAttackers = getAttackers(board, r, c, turn);
        if (myAttackers.length === 0) continue;

        const oppDefenders = getAttackers(board, r, c, opp);
        const atk = myAttackers[0];
        const atkSq = sqName(atk.r, atk.c);
        const tgtSq = sqName(r, c);

        if (oppDefenders.length === 0) {
          addFinding(
            `loose-${tgtSq}`,
            `Undefended Piece: ${PIECE_NAMES[atk.piece.type]} (${atkSq}) attacks loose ${PIECE_NAMES[target.type]} on ${tgtSq}`,
            [
              { r: atk.r, c: atk.c, cls: 'tac-alert' },
              { r, c, cls: 'tac-target' }
            ]
          );
        } else {
          const lowestAtk = [...myAttackers].sort((a, b) => PIECE_VALUES[a.piece.type] - PIECE_VALUES[b.piece.type])[0];
          if (PIECE_VALUES[lowestAtk.piece.type] < PIECE_VALUES[target.type]) {
            addFinding(
              `trade-${tgtSq}`,
              `Winning Capture: ${PIECE_NAMES[lowestAtk.piece.type]} (${sqName(lowestAtk.r, lowestAtk.c)}) threatens higher-value ${PIECE_NAMES[target.type]} on ${tgtSq}`,
              [
                { r: lowestAtk.r, c: lowestAtk.c, cls: 'tac-alert' },
                { r, c, cls: 'tac-target' }
              ]
            );
          }
        }
      }
    }

    // 2. Active Pins, Skewers & Discovered Attacks along slider rays
    const sliderDirs = [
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
        const p = board[r][c];
        if (!p || p.color !== turn) continue;

        for (const dir of sliderDirs) {
          if (!dir.types.includes(p.type)) continue;
          let nr = r + dir.dr;
          let nc = c + dir.dc;
          const rayPieces = [];
          while (inBounds(nr, nc)) {
            if (board[nr][nc]) {
              rayPieces.push({ r: nr, c: nc, piece: board[nr][nc] });
              if (rayPieces.length === 2) break;
            }
            nr += dir.dr;
            nc += dir.dc;
          }

          if (rayPieces.length === 2) {
            const [first, second] = rayPieces;
            // Pin or Skewer on two enemy pieces
            if (first.piece.color === opp && second.piece.color === opp) {
              const v1 = PIECE_VALUES[first.piece.type];
              const v2 = PIECE_VALUES[second.piece.type];
              if (second.piece.type === 'K' || v2 > v1) {
                addFinding(
                  `pin-${sqName(r, c)}-${sqName(first.r, first.c)}`,
                  `Pin: ${PIECE_NAMES[p.type]} (${sqName(r, c)}) pins ${PIECE_NAMES[first.piece.type]} (${sqName(first.r, first.c)}) to ${PIECE_NAMES[second.piece.type]} (${sqName(second.r, second.c)})`,
                  [
                    { r, c, cls: 'tac-alert' },
                    { r: first.r, c: first.c, cls: 'tac-target' },
                    { r: second.r, c: second.c, cls: 'tac-xray' }
                  ]
                );
              } else if (v1 > v2 && (first.piece.type === 'K' || first.piece.type === 'Q' || first.piece.type === 'R')) {
                addFinding(
                  `skewer-${sqName(r, c)}-${sqName(first.r, first.c)}`,
                  `Skewer: ${PIECE_NAMES[p.type]} (${sqName(r, c)}) skewers ${PIECE_NAMES[first.piece.type]} (${sqName(first.r, first.c)}) onto ${PIECE_NAMES[second.piece.type]} (${sqName(second.r, second.c)})`,
                  [
                    { r, c, cls: 'tac-alert' },
                    { r: first.r, c: first.c, cls: 'tac-target' },
                    { r: second.r, c: second.c, cls: 'tac-xray' }
                  ]
                );
              }
            }
            // Discovered attack / double check battery (friendly blocker in front of high-value enemy target)
            if (first.piece.color === turn && second.piece.color === opp && (second.piece.type === 'K' || PIECE_VALUES[second.piece.type] >= 5)) {
              addFinding(
                `disc-${sqName(first.r, first.c)}-${sqName(second.r, second.c)}`,
                `Discovered Attack: Moving ${PIECE_NAMES[first.piece.type]} (${sqName(first.r, first.c)}) unmasks ${PIECE_NAMES[p.type]} (${sqName(r, c)}) onto ${PIECE_NAMES[second.piece.type]} (${sqName(second.r, second.c)})`,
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

    // 3. One-move Forks & Double Attacks (including Queen/Knight/Pawn/Rook/Bishop forks)
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== turn || p.type === 'K') continue;
        const candidates = getReachableSquares(board, r, c);

        for (const dest of candidates) {
          // Skip squares guarded by a lower-value enemy piece (unless delivering check to King)
          const sim = cloneBoard(board);
          sim[dest.r][dest.c] = { ...p };
          sim[r][c] = null;

          const destDefenders = getAttackers(sim, dest.r, dest.c, opp);
          const guardedByCheaper = destDefenders.some((d) => PIECE_VALUES[d.piece.type] < PIECE_VALUES[p.type]);

          const attackedTargets = [];
          for (let tr = 0; tr < 8; tr++) {
            for (let tc = 0; tc < 8; tc++) {
              const target = sim[tr][tc];
              if (!target || target.color !== opp) continue;
              const atks = getAttackers(sim, tr, tc, turn);
              if (atks.some((a) => a.r === dest.r && a.c === dest.c)) {
                const isDefended = getAttackers(sim, tr, tc, opp).length > 0;
                const isProfitable = target.type === 'K' || !isDefended || PIECE_VALUES[target.type] > PIECE_VALUES[p.type];
                if (isProfitable) {
                  attackedTargets.push({ r: tr, c: tc, piece: target });
                }
              }
            }
          }

          if (attackedTargets.length >= 2 && (!guardedByCheaper || attackedTargets.some((t) => t.piece.type === 'K'))) {
            const t1 = attackedTargets[0];
            const t2 = attackedTargets[1];
            const forkType = attackedTargets.some((t) => t.piece.type === 'K') ? 'Royal Fork / Double Attack' : 'Fork';
            addFinding(
              `fork-${sqName(r, c)}-${sqName(dest.r, dest.c)}`,
              `${forkType}: ${PIECE_NAMES[p.type]} (${sqName(r, c)}) → ${sqName(dest.r, dest.c)} attacks ${PIECE_NAMES[t1.piece.type]} (${sqName(t1.r, t1.c)}) & ${PIECE_NAMES[t2.piece.type]} (${sqName(t2.r, t2.c)})`,
              [
                { r, c, cls: 'tac-alert' },
                { r: dest.r, c: dest.c, cls: 'tac-outpost' },
                { r: t1.r, c: t1.c, cls: 'tac-target' },
                { r: t2.r, c: t2.c, cls: 'tac-target' }
              ]
            );
          }
        }
      }
    }

    // 4. Overloaded Enemy Defenders (one enemy piece defending 2+ attacked pieces)
    const oppDefMap = new Map();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const target = board[r][c];
        if (!target || target.color !== opp || target.type === 'K') continue;
        if (getAttackers(board, r, c, turn).length === 0) continue;

        const defs = getAttackers(board, r, c, opp);
        if (defs.length === 1) {
          const dKey = `${defs[0].r},${defs[0].c}`;
          if (!oppDefMap.has(dKey)) oppDefMap.set(dKey, { def: defs[0], targets: [] });
          oppDefMap.get(dKey).targets.push({ r, c, piece: target });
        }
      }
    }
    oppDefMap.forEach((entry) => {
      if (entry.targets.length >= 2) {
        const dSq = sqName(entry.def.r, entry.def.c);
        const tNames = entry.targets.map((t) => `${PIECE_NAMES[t.piece.type]} (${sqName(t.r, t.c)})`).join(' & ');
        addFinding(
          `overload-${dSq}`,
          `Overloaded Defender / Deflection: Enemy ${PIECE_NAMES[entry.def.piece.type]} (${dSq}) is tied down defending ${tNames}`,
          [
            { r: entry.def.r, c: entry.def.c, cls: 'tac-target' },
            ...entry.targets.map((t) => ({ r: t.r, c: t.c, cls: 'tac-xray' }))
          ]
        );
      }
    });

    // 5. Back-Rank Mate Vulnerability
    const oppBackRank = opp === 'w' ? 7 : 0;
    const shieldRank = opp === 'w' ? 6 : 1;
    let oppKingCol = -1;
    for (let c = 0; c < 8; c++) {
      if (board[oppBackRank][c]?.code === opp + 'K') {
        oppKingCol = c;
        break;
      }
    }
    if (oppKingCol !== -1) {
      let boxedIn = true;
      for (let dc = -1; dc <= 1; dc++) {
        const sc = oppKingCol + dc;
        if (inBounds(shieldRank, sc)) {
          const sp = board[shieldRank][sc];
          if (!sp || sp.color !== opp) {
            boxedIn = false;
            break;
          }
        }
      }
      if (boxedIn) {
        const hasHeavyPiece = board.some((row) => row.some((p) => p && p.color === turn && (p.type === 'R' || p.type === 'Q')));
        if (hasHeavyPiece) {
          addFinding(
            `backrank-${opp}`,
            `Back-Rank Mate Threat: Enemy King on ${sqName(oppBackRank, oppKingCol)} has no luft (escape square)`,
            [{ r: oppBackRank, c: oppKingCol, cls: 'tac-target' }]
          );
        }
      }
    }

    // 6. Optimal Central & Outpost Squares for Active Side
    const outposts = [];
    const candidateCoords = turn === 'w'
      ? [[4, 3], [4, 4], [3, 2], [3, 3], [3, 4], [3, 5]]
      : [[3, 3], [3, 4], [4, 2], [4, 3], [4, 4], [4, 5]];

    for (const [or, oc] of candidateCoords) {
      if (board[or][oc]) continue;
      const oppPawnDir = opp === 'w' ? 1 : -1;
      const pawnAttacked = [-1, 1].some((dc) => {
        const pr = or + oppPawnDir;
        const pc = oc + dc;
        return inBounds(pr, pc) && board[pr][pc]?.code === opp + 'P';
      });
      if (!pawnAttacked) {
        outposts.push({ r: or, c: oc });
      }
    }

    return { findings: findings.slice(0, 5), outposts: outposts.slice(0, 4) };
  }

  function clearOverlays() {
    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray', 'tac-outpost');
    });
  }

  function renderRadar() {
    const banner = document.getElementById('tactics-banner');
    const btn = document.getElementById('btn-tactics');
    if (btn) btn.classList.toggle('active', radarActive);

    clearOverlays();

    if (!radarActive) {
      if (banner) banner.classList.add('hidden');
      return;
    }

    const { board, sqMap } = readBoardFromDOM();
    const turn = getActiveTurn();
    const turnLabel = turn === 'w' ? 'White' : 'Black';
    const { findings, outposts } = analyzeTactics(board, turn);

    // Apply outpost highlights first so tactical alerts take visual priority
    outposts.forEach(({ r, c }) => {
      if (sqMap[r]?.[c]) sqMap[r][c].classList.add('tac-outpost');
    });

    findings.forEach((f) => {
      f.highlights.forEach(({ r, c, cls }) => {
        const sq = sqMap[r]?.[c];
        if (sq) {
          sq.classList.remove('tac-outpost');
          sq.classList.add(cls);
        }
      });
    });

    if (banner) {
      banner.classList.remove('hidden');
      if (findings.length > 0) {
        const linesHtml = findings
          .map((f) => `<div class="tac-line">• ${f.text}</div>`)
          .join('');
        banner.innerHTML = `<div class="tac-header">⚡ Tactics (${turnLabel}):</div>${linesHtml}`;
      } else {
        banner.innerHTML = `<div class="tac-header">⚡ Tactics (${turnLabel}):</div><div class="tac-line">No immediate tactical motifs—focus on green optimal outpost squares.</div>`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        radarActive = !radarActive;
        renderRadar();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const boardObs = new MutationObserver(() => {
        if (radarActive) renderRadar();
      });
      boardObs.observe(boardEl, { childList: true });
    }

    const movesList = document.getElementById('top-moves-list');
    if (movesList) {
      const movesObs = new MutationObserver(() => {
        if (radarActive) renderRadar();
      });
      movesObs.observe(movesList, { childList: true });
    }
  });
})();
