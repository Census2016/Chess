/* tactics.js - Live Tactical & Optimal Piece Placement Radar (Multi-line UI) */
(function () {
  let radarEnabled = false;
  let observer = null;

  const PIECE_NAMES = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };

  function sqName(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function detectPieceFromElement(pieceEl) {
    if (!pieceEl) return null;
    const isWhite = pieceEl.classList.contains('white-piece') || pieceEl.classList.contains('w');
    const color = isWhite ? 'w' : 'b';

    const svg = pieceEl.querySelector('svg');
    if (svg && window.PIECE_SVGS) {
      const inner = svg.innerHTML.replace(/\s+/g, '');
      for (const [key, markup] of Object.entries(window.PIECE_SVGS)) {
        const cleanMarkup = markup.replace(/^<svg[^>]*>|<\/svg>$/g, '').replace(/\s+/g, '');
        if (inner === cleanMarkup) {
          return { color: key[0], type: key[1] };
        }
      }
    }

    const txt = pieceEl.textContent.trim();
    const map = {
      '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P',
      '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': 'P'
    };
    if (map[txt]) return { color, type: map[txt] };
    return null;
  }

  function readBoardFromDOM() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const squares = document.querySelectorAll('#chessboard .square');
    squares.forEach((sq) => {
      const r = parseInt(sq.dataset.r, 10);
      const c = parseInt(sq.dataset.c, 10);
      if (isNaN(r) || isNaN(c)) return;
      const pEl = sq.querySelector('.piece');
      const parsed = detectPieceFromElement(pEl);
      if (parsed) board[r][c] = parsed;
    });
    return board;
  }

  function getActiveTurn() {
    const statusEl = document.getElementById('game-status');
    if (statusEl && statusEl.textContent.toLowerCase().includes('black to move')) return 'b';
    return 'w';
  }

  function getAttacksFrom(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const targets = [];
    const { color, type } = p;

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      for (const dc of [-1, 1]) {
        const nr = r + dir, nc = c + dc;
        if (inBounds(nr, nc)) targets.push({ r: nr, c: nc });
      }
    } else if (type === 'N') {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) {
        const nr = r + dr, nc = c + dc;
        if (inBounds(nr, nc)) targets.push({ r: nr, c: nc });
      }
    } else if (type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr, nc = c + dc;
          if (inBounds(nr, nc)) targets.push({ r: nr, c: nc });
        }
      }
    } else {
      const dirs = [];
      if (type === 'R' || type === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
      if (type === 'B' || type === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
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

  function buildAttackMap(board) {
    const map = Array.from({ length: 8 }, () =>
      Array.from({ length: 8 }, () => ({ w: [], b: [] }))
    );
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) continue;
        const hits = getAttacksFrom(board, r, c);
        for (const h of hits) {
          map[h.r][h.c][p.color].push({ r, c, type: p.type, color: p.color });
        }
      }
    }
    return map;
  }

  function analyzeTactics(board, side) {
    const opp = side === 'w' ? 'b' : 'w';
    const attackMap = buildAttackMap(board);
    const motifs = [];
    const alerts = new Set();
    const targets = new Set();
    const xrays = new Set();
    const outposts = new Set();

    const VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

    // 1. Pins, Skewers & Discovered Attacks along sliding rays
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

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== side) continue;

        for (const { dr, dc, sliders } of rayDirs) {
          if (!sliders.includes(p.type)) continue;
          let nr = r + dr, nc = c + dc;
          let first = null, second = null;
          while (inBounds(nr, nc)) {
            if (board[nr][nc]) {
              if (!first) first = { r: nr, c: nc, ...board[nr][nc] };
              else { second = { r: nr, c: nc, ...board[nr][nc] }; break; }
            }
            nr += dr; nc += dc;
          }

          if (first && second) {
            if (first.color === opp && second.color === opp) {
              if (VAL[second.type] > VAL[first.type]) {
                const label = second.type === 'K' ? 'Absolute Pin' : 'Pin';
                motifs.push(`${label}: ${PIECE_NAMES[p.type]} on ${sqName(r, c)} pins ${PIECE_NAMES[first.type]} (${sqName(first.r, first.c)}) to ${PIECE_NAMES[second.type]}`);
                alerts.add(`${r},${c}`);
                xrays.add(`${first.r},${first.c}`);
                targets.add(`${second.r},${second.c}`);
              } else if (VAL[first.type] >= 5 && VAL[second.type] >= 3) {
                motifs.push(`Skewer: ${PIECE_NAMES[p.type]} on ${sqName(r, c)} skewers ${PIECE_NAMES[first.type]} (${sqName(first.r, first.c)}) & ${PIECE_NAMES[second.type]}`);
                alerts.add(`${r},${c}`);
                targets.add(`${first.r},${first.c}`);
                xrays.add(`${second.r},${second.c}`);
              }
            } else if (first.color === side && second.color === opp && VAL[second.type] >= 5) {
              motifs.push(`Discovered Attack: Moving ${PIECE_NAMES[first.type]} (${sqName(first.r, first.c)}) unleashes ${PIECE_NAMES[p.type]} on ${PIECE_NAMES[second.type]} (${sqName(second.r, second.c)})`);
              alerts.add(`${first.r},${first.c}`);
              targets.add(`${second.r},${second.c}`);
            }
          }
        }
      }
    }

    // 2. Active Forks & Candidate Fork Squares
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== side) continue;
        const hits = getAttacksFrom(board, r, c)
          .map(h => ({ ...h, target: board[h.r][h.c] }))
          .filter(h => h.target && h.target.color === opp && VAL[h.target.type] >= 3);

        if (hits.length >= 2) {
          const names = hits.slice(0, 2).map(h => `${PIECE_NAMES[h.target.type]} (${sqName(h.r, h.c)})`).join(' & ');
          motifs.push(`Fork: ${PIECE_NAMES[p.type]} on ${sqName(r, c)} attacks ${names}`);
          alerts.add(`${r},${c}`);
          hits.forEach(h => targets.add(`${h.r},${h.c}`));
        }
      }
    }

    // 3. Undefended (Loose) Enemy Pieces & Overloaded Defenders
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== opp || p.type === 'K') continue;
        const attackers = attackMap[r][c][side];
        const defenders = attackMap[r][c][opp];
        if (attackers.length > 0 && defenders.length === 0) {
          motifs.push(`Loose piece: Enemy ${PIECE_NAMES[p.type]} on ${sqName(r, c)} is undefended`);
          targets.add(`${r},${c}`);
          attackers.forEach(a => alerts.add(`${a.r},${a.c}`));
        }
      }
    }

    // 4. Back-Rank Mate Vulnerability
    const oppBackRank = opp === 'w' ? 7 : 0;
    const shieldRank = opp === 'w' ? 6 : 1;
    for (let c = 0; c < 8; c++) {
      const p = board[oppBackRank][c];
      if (p && p.color === opp && p.type === 'K') {
        const blocked = [-1, 0, 1].every(dc => {
          const nc = c + dc;
          if (!inBounds(shieldRank, nc)) return true;
          const sp = board[shieldRank][nc];
          return sp && sp.color === opp && sp.type === 'P';
        });
        if (blocked) {
          motifs.push(`Back-rank threat: Enemy King on ${sqName(oppBackRank, c)} is boxed in by pawns`);
          targets.add(`${oppBackRank},${c}`);
        }
      }
    }

    // 5. Optimal Central Outpost Squares
    const idealRows = side === 'w' ? [4, 5] : [2, 3];
    for (const r of idealRows) {
      for (const c of [2, 3, 4, 5]) {
        if (!board[r][c]) {
          const enemyPawnCanChase = [-1, 1].some(dc => {
            const pr = side === 'w' ? r - 1 : r + 1;
            const pc = c + dc;
            return inBounds(pr, pc) && board[pr][pc] && board[pr][pc].color === opp && board[pr][pc].type === 'P';
          });
          if (!enemyPawnCanChase && attackMap[r][c][side].length >= attackMap[r][c][opp].length) {
            outposts.add(`${r},${c}`);
          }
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

  function renderTacticsOverlay() {
    const banner = document.getElementById('tactics-banner');
    const btn = document.getElementById('btn-tactics');
    if (btn) btn.classList.toggle('active-toggle', radarEnabled);

    clearOverlays();

    if (!radarEnabled) {
      if (banner) banner.classList.add('hidden');
      return;
    }

    const board = readBoardFromDOM();
    const side = getActiveTurn();
    const sideLabel = side === 'w' ? 'White' : 'Black';
    const { motifs, alerts, targets, xrays, outposts } = analyzeTactics(board, side);

    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      const key = `${sq.dataset.r},${sq.dataset.c}`;
      if (alerts.has(key)) sq.classList.add('tac-alert');
      if (targets.has(key)) sq.classList.add('tac-target');
      if (xrays.has(key)) sq.classList.add('tac-xray');
      if (outposts.has(key)) sq.classList.add('tac-outpost');
    });

    if (banner) {
      banner.classList.remove('hidden');
      const unique = [...new Set(motifs)].slice(0, 4);
      if (unique.length > 0) {
        const linesHtml = unique.map(item => `<div class="tac-line">• ${item}</div>`).join('');
        banner.innerHTML = `<div class="tac-header">⚡ Tactics (${sideLabel}):</div><div class="tac-list">${linesHtml}</div>`;
      } else {
        banner.innerHTML = `<div class="tac-header">⚡ Tactics (${sideLabel}):</div><div class="tac-line">No immediate tactical motifs—focus on green optimal outpost squares.</div>`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        radarEnabled = !radarEnabled;
        renderTacticsOverlay();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      observer = new MutationObserver(() => {
        if (radarEnabled) renderTacticsOverlay();
      });
      observer.observe(boardEl, { childList: true });
    }
  });
})();
