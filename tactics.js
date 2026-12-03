/* tactics.js - Live Tactical Radar & Attacker/Defender Counters */
(function () {
  let tacticsEnabled = false;
  let lastBoardKey = '';

  const SVG_TYPE_SIGNATURES = [
    { type: 'K', sig: 'M22.5 11.63V6' },
    { type: 'Q', sig: 'M9 26c8.5-1.5 21-1.5 27 0' },
    { type: 'R', sig: 'M9 39h27v-3H9v3' },
    { type: 'B', sig: 'M9 36c3.39-.97' },
    { type: 'N', sig: 'M22 10c10.5 1 16.5 8' },
    { type: 'P', sig: 'M22.5 9c-2.21 0-4 1.79-4 4' }
  ];

  const UNICODE_TO_TYPE = {
    '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P',
    '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': 'P'
  };

  const PIECE_NAMES = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function sqName(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function getUserColor() {
    const sel = document.getElementById('player-color');
    return sel && sel.value === 'b' ? 'b' : 'w';
  }

  function readBoardFromDOM() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const squares = document.querySelectorAll('#chessboard .square');
    if (squares.length !== 64) return null;

    squares.forEach((sq) => {
      const r = parseInt(sq.dataset.r, 10);
      const c = parseInt(sq.dataset.c, 10);
      if (!inBounds(r, c)) return;

      const pEl = sq.querySelector('.piece');
      if (!pEl) return;

      const color = pEl.classList.contains('white-piece') ? 'w'
                  : pEl.classList.contains('black-piece') ? 'b'
                  : null;
      if (!color) return;

      let type = null;
      const html = pEl.innerHTML;
      if (html.includes('<svg')) {
        for (const item of SVG_TYPE_SIGNATURES) {
          if (html.includes(item.sig)) {
            type = item.type;
            break;
          }
        }
      } else {
        const txt = pEl.textContent.trim();
        type = UNICODE_TO_TYPE[txt] || null;
      }

      if (type) {
        board[r][c] = { color, type, code: color + type, r, c, sq: sqName(r, c) };
      }
    });

    return board;
  }

  function getSquareControl(board, tr, tc, byColor) {
    let count = 0;
    const contributors = [];

    // Pawns
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = tr + pawnDir, pc = tc + dc;
      if (inBounds(pr, pc) && board[pr][pc] && board[pr][pc].code === byColor + 'P') {
        count++;
        contributors.push(board[pr][pc]);
      }
    }

    // Knights
    const knightOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of knightOffsets) {
      const nr = tr + dr, nc = tc + dc;
      if (inBounds(nr, nc) && board[nr][nc] && board[nr][nc].code === byColor + 'N') {
        count++;
        contributors.push(board[nr][nc]);
      }
    }

    // King
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const kr = tr + dr, kc = tc + dc;
        if (inBounds(kr, kc) && board[kr][kc] && board[kr][kc].code === byColor + 'K') {
          count++;
          contributors.push(board[kr][kc]);
        }
      }
    }

    // Orthogonal sliders + X-ray batteries (Rooks & Queens)
    const orth = [[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dr, dc] of orth) {
      let nr = tr + dr, nc = tc + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p.color === byColor && (p.type === 'R' || p.type === 'Q')) {
            count++;
            contributors.push(p);
            nr += dr;
            nc += dc;
            continue;
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // Diagonal sliders + X-ray batteries (Bishops & Queens)
    const diag = [[-1,-1],[-1,1],[1,-1],[1,1]];
    for (const [dr, dc] of diag) {
      let nr = tr + dr, nc = tc + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p.color === byColor && (p.type === 'B' || p.type === 'Q')) {
            count++;
            contributors.push(p);
            nr += dr;
            nc += dc;
            continue;
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return { count, contributors };
  }

  function analyzeBoardTactics(board, userColor) {
    const enemyColor = userColor === 'w' ? 'b' : 'w';
    const findings = [];
    const highlights = new Map();
    const badges = new Map();

    function addHighlight(r, c, cls) {
      const key = `${r},${c}`;
      if (!highlights.has(key)) highlights.set(key, new Set());
      highlights.get(key).add(cls);
    }

    // 1. Attacker vs Defender Counts & Hanging/Under-defended Pieces
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.type === 'K') continue;

        const userCtrl = getSquareControl(board, r, c, userColor);
        const enemyCtrl = getSquareControl(board, r, c, enemyColor);

        if (p.color === enemyColor) {
          // Only show Green +N on enemy pieces when user attackers outnumber enemy defenders
          if (userCtrl.count > enemyCtrl.count) {
            const diff = userCtrl.count - enemyCtrl.count;
            badges.set(`${r},${c}`, { diff, type: 'advantage' });
            addHighlight(r, c, 'tac-target');
            userCtrl.contributors.forEach((atk) => addHighlight(atk.r, atk.c, 'tac-alert'));
            findings.push(
              enemyCtrl.count === 0
                ? `Undefended ${PIECE_NAMES[p.type]} on ${p.sq} (+${diff} attacker advantage)`
                : `Outnumbered ${PIECE_NAMES[p.type]} on ${p.sq} (${userCtrl.count} attackers vs ${enemyCtrl.count} defenders)`
            );
          }
        } else {
          // Only show Red +N on user's own pieces when enemy attackers outnumber user defenders
          if (enemyCtrl.count > userCtrl.count) {
            const diff = enemyCtrl.count - userCtrl.count;
            badges.set(`${r},${c}`, { diff, type: 'danger' });
            addHighlight(r, c, 'tac-target');
            findings.push(
              userCtrl.count === 0
                ? `Your ${PIECE_NAMES[p.type]} on ${p.sq} is undefended (+${diff} enemy attacker)`
                : `Your ${PIECE_NAMES[p.type]} on ${p.sq} is under-defended (${enemyCtrl.count} vs ${userCtrl.count})`
            );
          }
        }
      }
    }

    // 2. Pins, Skewers & Discovered Attacks along slider rays
    const allDirs = [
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
        const slider = board[r][c];
        if (!slider || slider.color !== userColor) continue;

        for (const d of allDirs) {
          if (!d.sliders.includes(slider.type)) continue;
          let nr = r + d.dr, nc = c + d.dc;
          const rayPieces = [];
          while (inBounds(nr, nc)) {
            if (board[nr][nc]) {
              rayPieces.push(board[nr][nc]);
              if (rayPieces.length === 2) break;
            }
            nr += d.dr;
            nc += d.dc;
          }

          if (rayPieces.length === 2) {
            const [first, second] = rayPieces;
            if (first.color === enemyColor && second.color === enemyColor) {
              if (second.type === 'K') {
                addHighlight(slider.r, slider.c, 'tac-alert');
                addHighlight(first.r, first.c, 'tac-xray');
                addHighlight(second.r, second.c, 'tac-target');
                findings.push(`Absolute pin: your ${PIECE_NAMES[slider.type]} on ${slider.sq} pins ${PIECE_NAMES[first.type]} on ${first.sq} to the king`);
              } else if (PIECE_VALUES[second.type] > PIECE_VALUES[first.type]) {
                addHighlight(slider.r, slider.c, 'tac-alert');
                addHighlight(first.r, first.c, 'tac-xray');
                addHighlight(second.r, second.c, 'tac-target');
                findings.push(`Relative pin: ${PIECE_NAMES[first.type]} on ${first.sq} shields higher-value ${PIECE_NAMES[second.type]} on ${second.sq}`);
              } else if (PIECE_VALUES[first.type] > PIECE_VALUES[second.type] && PIECE_VALUES[first.type] >= 5) {
                addHighlight(slider.r, slider.c, 'tac-alert');
                addHighlight(first.r, first.c, 'tac-target');
                addHighlight(second.r, second.c, 'tac-xray');
                findings.push(`Skewer alignment: ${PIECE_NAMES[first.type]} on ${first.sq} in front of ${PIECE_NAMES[second.type]} on ${second.sq}`);
              }
            } else if (first.color === userColor && second.color === enemyColor && (second.type === 'K' || PIECE_VALUES[second.type] >= 5)) {
              addHighlight(slider.r, slider.c, 'tac-alert');
              addHighlight(first.r, first.c, 'tac-alert');
              addHighlight(second.r, second.c, 'tac-target');
              findings.push(`Discovered attack potential: moving ${PIECE_NAMES[first.type]} on ${first.sq} unleashes ${PIECE_NAMES[slider.type]} on ${second.sq}`);
            }
          }
        }
      }
    }

    // 3. Knight Fork Potential (1-move double attacks on King/Queen/Rook)
    const knightOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const kn = board[r][c];
        if (!kn || kn.code !== userColor + 'N') continue;

        for (const [dr, dc] of knightOffsets) {
          const mr = r + dr, mc = c + dc;
          if (!inBounds(mr, mc)) continue;
          if (board[mr][mc] && board[mr][mc].color === userColor) continue;

          const enemyCtrlOnLanding = getSquareControl(board, mr, mc, enemyColor);
          if (enemyCtrlOnLanding.count > 0) continue;

          const targets = [];
          for (const [fdr, fdc] of knightOffsets) {
            const tr = mr + fdr, tc = mc + fdc;
            if (!inBounds(tr, tc)) continue;
            const tp = board[tr][tc];
            if (tp && tp.color === enemyColor && PIECE_VALUES[tp.type] >= 5) {
              targets.push(tp);
            }
          }

          if (targets.length >= 2) {
            addHighlight(kn.r, kn.c, 'tac-alert');
            targets.forEach((t) => addHighlight(t.r, t.c, 'tac-target'));
            findings.push(`Knight fork threat: ${kn.sq} → ${sqName(mr, mc)} forks ${targets.map((t) => `${PIECE_NAMES[t.type]} on ${t.sq}`).join(' & ')}`);
            break;
          }
        }
      }
    }

    // 4. Back-Rank Mate Vulnerability
    const hasHeavyPiece = board.flat().some((p) => p && p.color === userColor && (p.type === 'R' || p.type === 'Q'));
    if (hasHeavyPiece) {
      const enemyBackRank = enemyColor === 'b' ? 0 : 7;
      const escapeRank = enemyColor === 'b' ? 1 : 6;
      const enemyKing = board[enemyBackRank].find((p) => p && p.code === enemyColor + 'K');
      if (enemyKing) {
        const kc = enemyKing.c;
        const trapped = [-1, 0, 1].every((dc) => {
          const ec = kc + dc;
          if (!inBounds(escapeRank, ec)) return true;
          const blocker = board[escapeRank][ec];
          return blocker && blocker.color === enemyColor;
        });
        if (trapped) {
          addHighlight(enemyKing.r, enemyKing.c, 'tac-target');
          findings.push(`Back-rank weakness: enemy king on ${enemyKing.sq} has no luft escape squares`);
        }
      }
    }

    const uniqueFindings = [...new Set(findings)];
    return { findings: uniqueFindings, highlights, badges };
  }

  function clearTacticsOverlay() {
    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray');
      const oldBadge = sq.querySelector('.atk-badge');
      if (oldBadge) oldBadge.remove();
    });
    const banner = document.getElementById('tactics-banner');
    if (banner) banner.classList.add('hidden');
  }

  function renderTacticsOverlay() {
    const banner = document.getElementById('tactics-banner');
    if (!tacticsEnabled) {
      clearTacticsOverlay();
      return;
    }

    const board = readBoardFromDOM();
    if (!board) return;

    const userColor = getUserColor();
    const { findings, highlights, badges } = analyzeBoardTactics(board, userColor);

    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray');
      const oldBadge = sq.querySelector('.atk-badge');
      if (oldBadge) oldBadge.remove();

      const key = `${sq.dataset.r},${sq.dataset.c}`;
      const clsSet = highlights.get(key);
      if (clsSet) {
        clsSet.forEach((cls) => sq.classList.add(cls));
      }

      const badgeInfo = badges.get(key);
      if (badgeInfo) {
        const badge = document.createElement('span');
        badge.className = `atk-badge ${badgeInfo.type === 'advantage' ? 'atk-advantage' : 'atk-danger'}`;
        badge.textContent = `+${badgeInfo.diff}`;
        sq.appendChild(badge);
      }
    });

    if (banner) {
      banner.classList.remove('hidden');
      const sideLabel = userColor === 'w' ? 'White' : 'Black';
      if (findings.length === 0) {
        banner.innerHTML = `<div class="tac-header">⚡ Tactics (${sideLabel}):</div><div class="tac-line">• No immediate tactical strikes detected — focus on solid development and king safety.</div>`;
      } else {
        const linesHtml = findings
          .slice(0, 5)
          .map((item) => `<div class="tac-line">• ${item}</div>`)
          .join('');
        banner.innerHTML = `<div class="tac-header">⚡ Tactics (${sideLabel}):</div>${linesHtml}`;
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        tacticsEnabled = !tacticsEnabled;
        btn.classList.toggle('active', tacticsEnabled);
        renderTacticsOverlay();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const observer = new MutationObserver(() => {
        if (!tacticsEnabled) return;
        const board = readBoardFromDOM();
        if (!board) return;
        const key = board.flat().map((p) => (p ? p.code : '.')).join('') + getUserColor();
        if (key !== lastBoardKey) {
          lastBoardKey = key;
          renderTacticsOverlay();
        }
      });
      observer.observe(boardEl, { childList: true });
    }

    const colorSel = document.getElementById('player-color');
    if (colorSel) {
      colorSel.addEventListener('change', () => {
        lastBoardKey = '';
        if (tacticsEnabled) setTimeout(renderTacticsOverlay, 30);
      });
    }
  });
})();
