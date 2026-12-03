/* tactics.js - Tactical & Optimal Piece Placement Radar */
(function () {
  let radarActive = false;

  const SVG_SIGNATURES = [
    { key: 'K', match: 'M22.5 11.63V6' },
    { key: 'Q', match: 'M9 26c8.5-1.5 21-1.5 27 0' },
    { key: 'R', match: 'M9 39h27v-3H9v3z' },
    { key: 'B', match: 'M9 36c3.39-.97 10.11.43 13.5-2' },
    { key: 'N', match: 'M22 10c10.5 1 16.5 8 16 29H15' },
    { key: 'P', match: 'M22.5 9c-2.21 0-4 1.79-4 4' }
  ];

  const UNICODE_MAP = {
    '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P',
    '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': 'P'
  };

  const PIECE_NAMES = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };
  const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  function coordToSq(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function identifyPieceType(pieceEl) {
    const html = pieceEl.innerHTML || '';
    for (const sig of SVG_SIGNATURES) {
      if (html.includes(sig.match)) return sig.key;
    }
    const txt = (pieceEl.textContent || '').trim();
    return UNICODE_MAP[txt] || null;
  }

  function readBoardFromDOM() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const sqEls = Array.from(document.querySelectorAll('#chessboard .square'));
    const sqMap = {};

    sqEls.forEach((el) => {
      const r = parseInt(el.dataset.r, 10);
      const c = parseInt(el.dataset.c, 10);
      if (isNaN(r) || isNaN(c)) return;
      sqMap[`${r},${c}`] = el;

      const pieceEl = el.querySelector('.piece');
      if (pieceEl) {
        const color = pieceEl.classList.contains('white-piece') ? 'w'
                    : pieceEl.classList.contains('black-piece') ? 'b' : null;
        const type = identifyPieceType(pieceEl);
        if (color && type) {
          board[r][c] = { color, type, r, c, sq: coordToSq(r, c) };
        }
      }
    });

    return { board, sqEls, sqMap };
  }

  function getActiveColor() {
    const statusEl = document.getElementById('game-status');
    if (statusEl && statusEl.textContent.toLowerCase().includes('black to move')) {
      return 'b';
    }
    return 'w';
  }

  function getAttackedSquares(board, piece) {
    const targets = [];
    const { r, c, color, type } = piece;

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

  function analyzeTacticsAndOutposts(board, activeColor) {
    const oppColor = activeColor === 'w' ? 'b' : 'w';
    const motifs = [];
    const alerts = new Set();
    const targets = new Set();
    const xrays = new Set();
    const outposts = new Set();

    const friendly = [];
    const enemy = [];
    const defendedByEnemy = new Set();
    const defendedByFriendly = new Set();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) continue;
        if (p.color === activeColor) friendly.push(p);
        else enemy.push(p);
      }
    }

    friendly.forEach((p) => {
      getAttackedSquares(board, p).forEach((sq) => defendedByFriendly.add(`${sq.r},${sq.c}`));
    });
    enemy.forEach((p) => {
      getAttackedSquares(board, p).forEach((sq) => defendedByEnemy.add(`${sq.r},${sq.c}`));
    });

    // 1. Pins, Skewers, & Discovered Attacks along sliding rays
    const rayDirs = [
      { dr: -1, dc: 0, sliders: ['R', 'Q'] },
      { dr: 1, dc: 0, sliders: ['R', 'Q'] },
      { dr: 0, dc: -1, sliders: ['R', 'Q'] },
      { dr: 0, dc: 1, sliders: ['R', 'Q'] },
      { dr: -1, dc: -1, sliders: ['B', 'Q'] },
      { dr: -1, dc: 1, sliders: ['B', 'Q'] },
      { dr: 1, dc: -1, sliders: ['B', 'Q'] },
      { dr: 1, dc: 1, sliders: ['B', 'Q'] }
    ];

    friendly.forEach((p) => {
      for (const d of rayDirs) {
        if (!d.sliders.includes(p.type)) continue;
        let nr = p.r + d.dr, nc = p.c + d.dc;
        const line = [];
        while (inBounds(nr, nc) && line.length < 2) {
          if (board[nr][nc]) line.push(board[nr][nc]);
          nr += d.dr; nc += d.dc;
        }
        if (line.length === 2) {
          const [first, second] = line;
          if (first.color === oppColor && second.color === oppColor) {
            if (PIECE_VALUES[second.type] > PIECE_VALUES[first.type]) {
              motifs.push(`Pin: ${PIECE_NAMES[p.type]} on ${p.sq} pins ${PIECE_NAMES[first.type]} (${first.sq}) to ${PIECE_NAMES[second.type]}`);
              alerts.add(`${p.r},${p.c}`);
              xrays.add(`${first.r},${first.c}`);
              targets.add(`${second.r},${second.c}`);
            } else if (PIECE_VALUES[first.type] >= 5 && PIECE_VALUES[first.type] > PIECE_VALUES[second.type]) {
              motifs.push(`Skewer: ${PIECE_NAMES[p.type]} on ${p.sq} skewers ${PIECE_NAMES[first.type]} (${first.sq})`);
              alerts.add(`${p.r},${p.c}`);
              targets.add(`${first.r},${first.c}`);
              xrays.add(`${second.r},${second.c}`);
            }
          } else if (first.color === activeColor && second.color === oppColor && PIECE_VALUES[second.type] >= 5) {
            motifs.push(`Discovered Attack: Move ${PIECE_NAMES[first.type]} (${first.sq}) to unleash ${PIECE_NAMES[p.type]} on ${PIECE_NAMES[second.type]} (${second.sq})`);
            alerts.add(`${first.r},${first.c}`);
            xrays.add(`${p.r},${p.c}`);
            targets.add(`${second.r},${second.c}`);
          }
        }
      }
    });

    // 2. Forks (Knight & Pawn candidate squares attacking 2+ high-value/undefended targets)
    friendly.forEach((p) => {
      if (p.type !== 'N' && p.type !== 'P') return;
      const candMoves = [];
      if (p.type === 'N') {
        const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        for (const [dr, dc] of jumps) {
          const nr = p.r + dr, nc = p.c + dc;
          if (inBounds(nr, nc) && (!board[nr][nc] || board[nr][nc].color === oppColor)) {
            candMoves.push({ r: nr, c: nc });
          }
        }
      } else {
        const dir = activeColor === 'w' ? -1 : 1;
        if (inBounds(p.r + dir, p.c) && !board[p.r + dir][p.c]) {
          candMoves.push({ r: p.r + dir, c: p.c });
        }
      }

      for (const dest of candMoves) {
        const destKey = `${dest.r},${dest.c}`;
        if (defendedByEnemy.has(destKey) && !defendedByFriendly.has(destKey)) continue;
        const simPiece = { color: activeColor, type: p.type, r: dest.r, c: dest.c };
        const forked = getAttackedSquares(board, simPiece)
          .map((sq) => board[sq.r][sq.c])
          .filter((t) => t && t.color === oppColor && (PIECE_VALUES[t.type] >= 5 || !defendedByEnemy.has(`${t.r},${t.c}`)));
        if (forked.length >= 2) {
          const destSq = coordToSq(dest.r, dest.c);
          motifs.push(`Fork threat: ${PIECE_NAMES[p.type]} to ${destSq} forks ${forked.map(f => PIECE_NAMES[f.type]).join(' & ')}`);
          alerts.add(`${p.r},${p.c}`);
          outposts.add(destKey);
          forked.forEach((f) => targets.add(`${f.r},${f.c}`));
          break;
        }
      }
    });

    // 3. Overloaded Defenders & Undefended Targets
    enemy.forEach((target) => {
      if (target.type === 'K') return;
      const tKey = `${target.r},${target.c}`;
      if (defendedByFriendly.has(tKey) && !defendedByEnemy.has(tKey)) {
        motifs.push(`Loose piece: Enemy ${PIECE_NAMES[target.type]} on ${target.sq} is undefended`);
        targets.add(tKey);
      }
    });

    // 4. Back-Rank Mate Vulnerability
    const enemyKing = enemy.find((p) => p.type === 'K');
    const backRank = oppColor === 'w' ? 7 : 0;
    const shieldRank = oppColor === 'w' ? 6 : 1;
    if (enemyKing && enemyKing.r === backRank) {
      let trapped = true;
      for (const dc of [-1, 0, 1]) {
        const sc = enemyKing.c + dc;
        if (inBounds(shieldRank, sc)) {
          const blocker = board[shieldRank][sc];
          if (!blocker || blocker.color !== oppColor) {
            trapped = false;
            break;
          }
        }
      }
      const hasHeavy = friendly.some((p) => p.type === 'R' || p.type === 'Q');
      if (trapped && hasHeavy) {
        motifs.push(`Back-rank weakness: Enemy King on ${enemyKing.sq} is boxed in by its pawns`);
        targets.add(`${enemyKing.r},${enemyKing.c}`);
      }
    }

    // 5. Optimal Piece Outposts & Central Squares
    const idealRanks = activeColor === 'w' ? [3, 4, 5] : [2, 3, 4];
    for (const r of idealRanks) {
      for (let c = 2; c <= 5; c++) {
        if (board[r][c]) continue;
        const key = `${r},${c}`;
        const pawnSupport = defendedByFriendly.has(key);
        const oppPawnDir = oppColor === 'w' ? 1 : -1;
        const attackedByOppPawn =
          (inBounds(r + oppPawnDir, c - 1) && board[r + oppPawnDir][c - 1]?.color === oppColor && board[r + oppPawnDir][c - 1]?.type === 'P') ||
          (inBounds(r + oppPawnDir, c + 1) && board[r + oppPawnDir][c + 1]?.color === oppColor && board[r + oppPawnDir][c + 1]?.type === 'P');
        if (pawnSupport && !attackedByOppPawn) {
          outposts.add(key);
        }
      }
    }

    return { motifs, alerts, targets, xrays, outposts };
  }

  function clearOverlays() {
    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray', 'tac-outpost');
    });
  }

  function renderTacticsRadar() {
    const banner = document.getElementById('tactics-banner');
    const btn = document.getElementById('btn-tactics');
    if (btn) btn.classList.toggle('active', radarActive);

    clearOverlays();

    if (!radarActive) {
      if (banner) banner.classList.add('hidden');
      return;
    }

    const { board, sqMap } = readBoardFromDOM();
    const activeColor = getActiveColor();
    const { motifs, alerts, targets, xrays, outposts } = analyzeTacticsAndOutposts(board, activeColor);

    alerts.forEach((k) => sqMap[k]?.classList.add('tac-alert'));
    targets.forEach((k) => sqMap[k]?.classList.add('tac-target'));
    xrays.forEach((k) => sqMap[k]?.classList.add('tac-xray'));
    outposts.forEach((k) => {
      if (!alerts.has(k) && !targets.has(k)) {
        sqMap[k]?.classList.add('tac-outpost');
      }
    });

    if (banner) {
      banner.classList.remove('hidden');
      const uniqueMotifs = [...new Set(motifs)].slice(0, 3);
      if (uniqueMotifs.length > 0) {
        banner.innerHTML = `<strong>⚡ Tactics (${activeColor === 'w' ? 'White' : 'Black'}):</strong> ${uniqueMotifs.join(' • ')}`;
      } else {
        banner.innerHTML = `<strong>⚡ Tactics Radar:</strong> No immediate tactical strikes—green rings mark optimal central outposts.`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        radarActive = !radarActive;
        renderTacticsRadar();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const observer = new MutationObserver(() => {
        if (radarActive) renderTacticsRadar();
      });
      observer.observe(boardEl, { childList: true });
    }
  });
})();
