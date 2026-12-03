/* tactics.js - Standalone Tactical Scanner & Optimal Placement Radar */
(function () {
  let radarEnabled = false;

  const PIECE_NAMES = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };
  const PIECE_VAL = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  function sqToName(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function readBoardFromDOM() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const squares = document.querySelectorAll('#chessboard .square');
    squares.forEach((sq) => {
      const r = parseInt(sq.dataset.r, 10);
      const c = parseInt(sq.dataset.c, 10);
      if (isNaN(r) || isNaN(c)) return;
      const pieceEl = sq.querySelector('.piece');
      if (!pieceEl) return;
      const isWhite = pieceEl.classList.contains('white-piece');
      const color = isWhite ? 'w' : 'b';
      const html = pieceEl.innerHTML + ' ' + pieceEl.textContent;
      let type = null;
      if (html.includes('M22.5 11.63V6') || html.includes('♔') || html.includes('♚')) type = 'K';
      else if (html.includes('M8 12a2') || html.includes('circle cx="6"') || html.includes('♕') || html.includes('♛')) type = 'Q';
      else if (html.includes('M9 39h27v-3') || html.includes('♖') || html.includes('♜')) type = 'R';
      else if (html.includes('M9 36c3.39') || html.includes('♗') || html.includes('♝')) type = 'B';
      else if (html.includes('M22 10c10.5') || html.includes('♘') || html.includes('♞')) type = 'N';
      else if (html.includes('M22.5 9c-2.21') || html.includes('♙') || html.includes('♟')) type = 'P';
      if (type) board[r][c] = { color, type, code: color + type, r, c, sq: sqToName(r, c) };
    });
    return board;
  }

  function getActiveTurn() {
    const statusText = (document.getElementById('game-status')?.textContent || '').toLowerCase();
    if (statusText.includes('black to move')) return 'b';
    if (statusText.includes('white to move')) return 'w';
    const sel = document.getElementById('player-color');
    return sel ? sel.value : 'w';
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
        if (inBounds(nr, nc)) targets.push({ r: nr, c: nc, sq: sqToName(nr, nc), target: board[nr][nc] });
      }
    } else if (type === 'N') {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) {
        const nr = r + dr, nc = c + dc;
        if (inBounds(nr, nc)) targets.push({ r: nr, c: nc, sq: sqToName(nr, nc), target: board[nr][nc] });
      }
    } else if (type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr, nc = c + dc;
          if (inBounds(nr, nc)) targets.push({ r: nr, c: nc, sq: sqToName(nr, nc), target: board[nr][nc] });
        }
      }
    } else {
      const dirs = type === 'R' ? [[-1,0],[1,0],[0,-1],[0,1]]
                 : type === 'B' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
                 : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
      for (const [dr, dc] of dirs) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
          const occ = board[nr][nc];
          targets.push({ r: nr, c: nc, sq: sqToName(nr, nc), target: occ });
          if (occ) break;
          nr += dr; nc += dc;
        }
      }
    }
    return targets;
  }

  function isSquareDefended(board, r, c, defenderColor) {
    for (let rr = 0; rr < 8; rr++) {
      for (let cc = 0; cc < 8; cc++) {
        const p = board[rr][cc];
        if (p && p.color === defenderColor) {
          const atks = getAttacksFrom(board, rr, cc);
          if (atks.some(a => a.r === r && a.c === c)) return true;
        }
      }
    }
    return false;
  }

  function scanPosition(board, turn) {
    const opp = turn === 'w' ? 'b' : 'w';
    const findings = [];
    const highlights = new Map(); // sq -> { kind: 'tactic' | 'outpost', label }

    function addHighlight(sq, kind, label) {
      if (!highlights.has(sq) || kind === 'tactic') {
        highlights.set(sq, { kind, label });
      }
    }

    const pieces = [];
    let oppKing = null;
    let myKing = null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) continue;
        pieces.push(p);
        if (p.code === opp + 'K') oppKing = p;
        if (p.code === turn + 'K') myKing = p;
      }
    }

    // 1. Pins, Skewers, & Discovered Attacks along sliding rays
    const rayDirs = [
      { dirs: [[-1,0],[1,0],[0,-1],[0,1]], sliders: ['R', 'Q'] },
      { dirs: [[-1,-1],[-1,1],[1,-1],[1,1]], sliders: ['B', 'Q'] }
    ];

    for (const p of pieces) {
      if (p.color !== turn) continue;
      for (const group of rayDirs) {
        if (!group.sliders.includes(p.type)) continue;
        for (const [dr, dc] of group.dirs) {
          let nr = p.r + dr, nc = p.c + dc;
          const linePieces = [];
          while (inBounds(nr, nc)) {
            if (board[nr][nc]) {
              linePieces.push(board[nr][nc]);
              if (linePieces.length === 2) break;
            }
            nr += dr; nc += dc;
          }
          if (linePieces.length === 2) {
            const [first, second] = linePieces;
            if (first.color === opp && second.color === opp) {
              if (PIECE_VAL[second.type] > PIECE_VAL[first.type] && PIECE_VAL[first.type] < 100) {
                const pinType = second.type === 'K' ? 'Absolute Pin' : 'Relative Pin';
                findings.push(`${pinType}: ${PIECE_NAMES[p.type]} (${p.sq}) pins ${PIECE_NAMES[first.type]} on ${first.sq}`);
                addHighlight(first.sq, 'tactic', pinType);
                addHighlight(p.sq, 'tactic', pinType);
              } else if (PIECE_VAL[first.type] > PIECE_VAL[second.type] && PIECE_VAL[first.type] >= 5) {
                findings.push(`Skewer potential: ${PIECE_NAMES[p.type]} (${p.sq}) lines up ${PIECE_NAMES[first.type]} (${first.sq}) & ${PIECE_NAMES[second.type]} (${second.sq})`);
                addHighlight(first.sq, 'tactic', 'Skewer');
              }
            } else if (first.color === turn && second.color === opp && (second.type === 'K' || PIECE_VAL[second.type] >= 5)) {
              const discLabel = second.type === 'K' ? 'Discovered Attack / Double Check setup' : 'Discovered Attack';
              findings.push(`${discLabel}: moving ${PIECE_NAMES[first.type]} (${first.sq}) unleashes ${PIECE_NAMES[p.type]} on ${second.sq}`);
              addHighlight(first.sq, 'tactic', 'Discovered');
            }
          }
        }
      }
    }

    // 2. Forks & Double Attacks (current or 1-move lookahead for Knights/Pawns/Queens)
    for (const p of pieces) {
      if (p.color !== turn) continue;
      const currentAtks = getAttacksFrom(board, p.r, p.c).filter(a => a.target && a.target.color === opp);
      const valuableCurrent = currentAtks.filter(a => PIECE_VAL[a.target.type] >= 3 || !isSquareDefended(board, a.r, a.c, opp));
      if (valuableCurrent.length >= 2) {
        const names = valuableCurrent.map(a => `${PIECE_NAMES[a.target.type]} (${a.sq})`).join(' & ');
        findings.push(`Fork active: ${PIECE_NAMES[p.type]} on ${p.sq} attacks ${names}`);
        addHighlight(p.sq, 'tactic', 'Fork');
      }

      if (p.type === 'N' || p.type === 'P' || p.type === 'B' || p.type === 'Q') {
        const candidates = getAttacksFrom(board, p.r, p.c).filter(m => !m.target || m.target.color === opp);
        for (const cand of candidates) {
          if (isSquareDefended(board, cand.r, cand.c, opp)) continue;
          const nextAtks = getAttacksFrom(board, cand.r, cand.c).filter(a => a.target && a.target.color === opp && a.sq !== p.sq);
          const highTargets = nextAtks.filter(a => PIECE_VAL[a.target.type] >= 5 || a.target.type === 'K');
          if (highTargets.length >= 2) {
            findings.push(`Fork threat: ${PIECE_NAMES[p.type]} to ${cand.sq} forks ${highTargets.map(t => t.target.type + '@' + t.sq).join(' & ')}`);
            addHighlight(cand.sq, 'tactic', 'Fork Target');
            break;
          }
        }
      }
    }

    // 3. Overloading & Interference / Deflection opportunities
    for (const oppP of pieces) {
      if (oppP.color !== opp || oppP.type === 'P' || oppP.type === 'K') continue;
      const defendedByOpp = getAttacksFrom(board, oppP.r, oppP.c).filter(a => a.target && a.target.color === opp);
      const underFire = defendedByOpp.filter(a => isSquareDefended(board, a.r, a.c, turn));
      if (underFire.length >= 2) {
        findings.push(`Overloaded defender / Deflection target: Black ${PIECE_NAMES[oppP.type]} (${oppP.sq}) guards ${underFire.map(u => u.sq).join(' & ')}`);
        addHighlight(oppP.sq, 'tactic', 'Overloaded');
      }
    }

    // 4. Back-Rank Mate Weakness
    if (oppKing) {
      const backRank = opp === 'b' ? 0 : 7;
      const escapeRank = opp === 'b' ? 1 : 6;
      if (oppKing.r === backRank) {
        let trapped = true;
        for (let dc = -1; dc <= 1; dc++) {
          const ec = oppKing.c + dc;
          if (inBounds(escapeRank, ec)) {
            const blocker = board[escapeRank][ec];
            if (!blocker || blocker.color !== opp) {
              trapped = false;
              break;
            }
          }
        }
        const hasHeavy = pieces.some(p => p.color === turn && (p.type === 'R' || p.type === 'Q'));
        if (trapped && hasHeavy) {
          findings.push(`Back-rank mate vulnerability on ${oppKing.sq} (look for deflection, decoy, or rook/queen invasion)`);
          addHighlight(oppKing.sq, 'tactic', 'Back-Rank');
        }
      }
    }

    // 5. Tactical Sacrifice / Zwischenzug (In-Between Move) Check Signals
    const hangingHighValue = pieces.filter(p =>
      p.color === opp && PIECE_VAL[p.type] >= 3 &&
      isSquareDefended(board, p.r, p.c, turn) &&
      !isSquareDefended(board, p.r, p.c, opp)
    );
    if (hangingHighValue.length > 0) {
      const h = hangingHighValue[0];
      findings.push(`Undefended target / Zwischenzug option: ${PIECE_NAMES[h.type]} on ${h.sq}`);
      addHighlight(h.sq, 'tactic', 'Target');
    }

    // 6. Optimal Piece Placements & Outposts (Positional Guidance)
    const idealOutposts = turn === 'w'
      ? [{ r: 3, c: 3, sq: 'd5' }, { r: 3, c: 4, sq: 'e5' }, { r: 4, c: 2, sq: 'c4' }, { r: 4, c: 5, sq: 'f4' }, { r: 5, c: 2, sq: 'c3' }, { r: 5, c: 5, sq: 'f3' }]
      : [{ r: 4, c: 3, sq: 'd4' }, { r: 4, c: 4, sq: 'e4' }, { r: 3, c: 2, sq: 'c5' }, { r: 3, c: 5, sq: 'f5' }, { r: 2, c: 2, sq: 'c6' }, { r: 2, c: 5, sq: 'f6' }];

    for (const spot of idealOutposts) {
      if (!board[spot.r][spot.c] && !isSquareDefended(board, spot.r, spot.c, opp)) {
        addHighlight(spot.sq, 'outpost', 'Optimal Square');
      }
    }

    // Suggest castling square if king is still uncastled on home square
    const homeR = turn === 'w' ? 7 : 0;
    if (myKing && myKing.r === homeR && myKing.c === 4) {
      if (!board[homeR][5] && !board[homeR][6] && board[homeR][7]?.code === turn + 'R') {
        addHighlight(sqToName(homeR, 6), 'outpost', 'Safe King');
      }
    }

    return { findings: [...new Set(findings)], highlights };
  }

  function renderRadar() {
    const squares = document.querySelectorAll('#chessboard .square');
    const banner = document.getElementById('tactics-banner');

    squares.forEach((sq) => {
      sq.classList.remove('tactic-alert', 'optimal-outpost');
      const oldBadge = sq.querySelector('.radar-tag');
      if (oldBadge) oldBadge.remove();
    });

    if (!radarEnabled) {
      if (banner) banner.classList.add('hidden');
      return;
    }

    if (banner) banner.classList.remove('hidden');

    const board = readBoardFromDOM();
    const turn = getActiveTurn();
    const { findings, highlights } = scanPosition(board, turn);

    squares.forEach((sq) => {
      const r = parseInt(sq.dataset.r, 10);
      const c = parseInt(sq.dataset.c, 10);
      if (isNaN(r) || isNaN(c)) return;
      const name = sqToName(r, c);
      const info = highlights.get(name);
      if (!info) return;

      if (info.kind === 'tactic') {
        sq.classList.add('tactic-alert');
        const tag = document.createElement('span');
        tag.className = 'radar-tag';
        tag.textContent = info.label;
        sq.appendChild(tag);
      } else if (info.kind === 'outpost') {
        sq.classList.add('optimal-outpost');
      }
    });

    if (banner) {
      if (findings.length > 0) {
        const items = findings.slice(0, 3).map(f => `<li>${f}</li>`).join('');
        banner.innerHTML = `<div class="tactics-title">⚡ Tactical & Strategic Radar (${turn === 'w' ? 'White' : 'Black'})</div><ul class="tactics-list">${items}</ul>`;
      } else {
        banner.innerHTML = `<div class="tactics-title">🧭 Positional Phase (${turn === 'w' ? 'White' : 'Black'})</div><div class="tactics-empty">No immediate forks, pins, skewers, or back-rank mates detected. Green-ringed squares show optimal outposts & piece coordination targets.</div>`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const toggleBtn = document.getElementById('btn-tactics-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        radarEnabled = !radarEnabled;
        toggleBtn.classList.toggle('active-toggle', radarEnabled);
        toggleBtn.textContent = radarEnabled ? '⚡ Tactics: ON' : '⚡ Tactics: OFF';
        renderRadar();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const obs = new MutationObserver(() => {
        if (radarEnabled) renderRadar();
      });
      obs.observe(boardEl, { childList: true });
    }
  });
})();
