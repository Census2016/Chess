/* tactics.js - Tactical Radar & Motif Analyzer (Color-Accurate & Back-Rank Refined) */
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

  const PIECE_VALS = {
    P: 1,
    N: 3,
    B: 3,
    R: 5,
    Q: 9,
    K: 100
  };

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function sqName(r, c) {
    return String.fromCharCode(97 + c) + (8 - r);
  }

  function detectPieceTypeFromSVG(svgHtml) {
    if (!svgHtml) return null;
    if (svgHtml.includes('M22.5 11.63V6')) return 'K';
    if (svgHtml.includes('M9 26c8.5-1.5')) return 'Q';
    if (svgHtml.includes('M9 39h27v-3H9v3z')) return 'R';
    if (svgHtml.includes('M9 36c3.39-.97')) return 'B';
    if (svgHtml.includes('M22 10c10.5 1')) return 'N';
    if (svgHtml.includes('M22.5 9c-2.21 0')) return 'P';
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

      const pEl = sq.querySelector('.piece');
      if (!pEl) return;

      // 100% reliable color detection from app.js CSS classes
      let color = null;
      if (pEl.classList.contains('white-piece')) color = 'w';
      else if (pEl.classList.contains('black-piece')) color = 'b';
      if (!color) return;

      let type = null;
      const svg = pEl.querySelector('svg');
      if (svg) {
        type = detectPieceTypeFromSVG(svg.innerHTML);
      }
      if (!type) {
        const txt = (pEl.textContent || '').trim();
        const uniMap = {
          '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P',
          '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': 'P'
        };
        type = uniMap[txt] || null;
      }

      if (type) {
        board[r][c] = color + type;
      }
    });

    return { board, sqMap };
  }

  function getActiveTurn() {
    const statusEl = document.getElementById('game-status');
    if (statusEl && statusEl.textContent.toLowerCase().includes('black to move')) {
      return 'b';
    }
    return 'w';
  }

  function getAttackedSquares(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const color = p[0];
    const type = p[1];
    const targets = [];

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      for (const dc of [-1, 1]) {
        const nr = r + dir;
        const nc = c + dc;
        if (inBounds(nr, nc)) targets.push({ r: nr, c: nc });
      }
    } else if (type === 'N') {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc)) targets.push({ r: nr, c: nc });
      }
    } else if (type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc)) targets.push({ r: nr, c: nc });
        }
      }
    } else {
      const dirs = type === 'R'
        ? [[-1,0],[1,0],[0,-1],[0,1]]
        : type === 'B'
          ? [[-1,-1],[-1,1],[1,-1],[1,1]]
          : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];

      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          targets.push({ r: nr, c: nc });
          if (board[nr][nc]) break;
          nr += dr;
          nc += dc;
        }
      }
    }
    return targets;
  }

  function getPseudoMoves(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const color = p[0];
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
        if (inBounds(nr, nc) && board[nr][nc] && board[nr][nc][0] !== color) {
          moves.push({ r: nr, c: nc });
        }
      }
      return moves;
    }

    return getAttackedSquares(board, r, c).filter(
      (t) => !board[t.r][t.c] || board[t.r][t.c][0] !== color
    );
  }

  function isSquareDefendedBy(board, targetR, targetC, defenderColor, ignoreR = -1, ignoreC = -1) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (r === ignoreR && c === ignoreC) continue;
        const p = board[r][c];
        if (!p || p[0] !== defenderColor) continue;
        const attacks = getAttackedSquares(board, r, c);
        if (attacks.some((a) => a.r === targetR && a.c === targetC)) {
          return true;
        }
      }
    }
    return false;
  }

  function countDefenders(board, targetR, targetC, defenderColor) {
    let count = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[0] !== defenderColor) continue;
        const attacks = getAttackedSquares(board, r, c);
        if (attacks.some((a) => a.r === targetR && a.c === targetC)) {
          count++;
        }
      }
    }
    return count;
  }

  function cloneBoard(board) {
    return board.map((row) => [...row]);
  }

  function clearOverlays() {
    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray', 'tac-outpost');
    });
  }

  function analyzeTactics() {
    clearOverlays();
    const banner = document.getElementById('tactics-banner');
    if (!banner) return;

    if (!radarActive) {
      banner.classList.add('hidden');
      return;
    }

    banner.classList.remove('hidden');
    const { board, sqMap } = readBoardFromDOM();
    const turn = getActiveTurn();
    const opp = turn === 'w' ? 'b' : 'w';
    const turnLabel = turn === 'w' ? 'White' : 'Black';

    const findings = [];
    const seenKeys = new Set();

    function addFinding(key, text, alertSqs = [], targetSqs = [], xraySqs = []) {
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      findings.push(text);
      alertSqs.forEach(([r, c]) => {
        const el = sqMap[`${r},${c}`];
        if (el) el.classList.add('tac-alert');
      });
      targetSqs.forEach(([r, c]) => {
        const el = sqMap[`${r},${c}`];
        if (el) el.classList.add('tac-target');
      });
      xraySqs.forEach(([r, c]) => {
        const el = sqMap[`${r},${c}`];
        if (el) el.classList.add('tac-xray');
      });
    }

    // 0. Check Stockfish Top-1 evaluation for forced mate
    const firstEval = document.querySelector('#top-moves-list .eval-tag');
    if (firstEval) {
      const scoreTxt = firstEval.textContent.trim();
      const isMateForTurn =
        (turn === 'w' && scoreTxt.startsWith('+M')) ||
        (turn === 'b' && scoreTxt.startsWith('-M'));
      if (isMateForTurn) {
        const topSanEl = document.querySelector('#top-moves-list strong');
        const bestMove = topSanEl ? topSanEl.textContent.trim() : '';
        addFinding(
          'forced-mate',
          `Forced mate: ${bestMove ? bestMove + ' leads to ' : ''}${scoreTxt.replace(/[+-]/, '')}`
        );
      }
    }

    // 1. Direct Winning Captures & Undefended Enemy Pieces
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[0] !== turn) continue;
        const attacks = getAttackedSquares(board, r, c);
        for (const t of attacks) {
          const target = board[t.r][t.c];
          if (!target || target[0] !== opp || target[1] === 'K') continue;

          const defended = isSquareDefendedBy(board, t.r, t.c, opp);
          if (!defended) {
            addFinding(
              `loose-${t.r}-${t.c}`,
              `Undefended piece: ${PIECE_NAMES[p[1]]} (${sqName(r, c)}) can capture free ${PIECE_NAMES[target[1]]} on ${sqName(t.r, t.c)}`,
              [[r, c]],
              [[t.r, t.c]]
            );
          } else if (PIECE_VALS[target[1]] > PIECE_VALS[p[1]]) {
            addFinding(
              `win-trade-${r}-${c}-${t.r}-${t.c}`,
              `Winning trade: ${PIECE_NAMES[p[1]]} (${sqName(r, c)}) attacks higher-value ${PIECE_NAMES[target[1]]} on ${sqName(t.r, t.c)}`,
              [[r, c]],
              [[t.r, t.c]]
            );
          }
        }
      }
    }

    // 2. Active Pins & Skewers by friendly sliders (R, B, Q)
    const allSliderDirs = [
      { dirs: [[-1,0],[1,0],[0,-1],[0,1]], types: ['R', 'Q'] },
      { dirs: [[-1,-1],[-1,1],[1,-1],[1,1]], types: ['B', 'Q'] }
    ];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[0] !== turn) continue;

        for (const group of allSliderDirs) {
          if (!group.types.includes(p[1])) continue;
          for (const [dr, dc] of group.dirs) {
            let nr = r + dr;
            let nc = c + dc;
            let first = null;
            let second = null;

            while (inBounds(nr, nc)) {
              const occ = board[nr][nc];
              if (occ) {
                if (!first) {
                  first = { r: nr, c: nc, piece: occ };
                } else {
                  second = { r: nr, c: nc, piece: occ };
                  break;
                }
              }
              nr += dr;
              nc += dc;
            }

            if (first && second && first.piece[0] === opp && second.piece[0] === opp) {
              const v1 = PIECE_VALS[first.piece[1]];
              const v2 = PIECE_VALS[second.piece[1]];
              if (second.piece[1] === 'K' || v2 > v1) {
                addFinding(
                  `pin-${r}-${c}-${first.r}-${first.c}`,
                  `Pin: ${PIECE_NAMES[p[1]]} (${sqName(r, c)}) pins ${PIECE_NAMES[first.piece[1]]} (${sqName(first.r, first.c)}) to ${PIECE_NAMES[second.piece[1]]}`,
                  [[r, c]],
                  [[second.r, second.c]],
                  [[first.r, first.c]]
                );
              } else if (first.piece[1] === 'K' || (v1 >= 5 && v2 >= 3)) {
                addFinding(
                  `skewer-${r}-${c}-${first.r}-${first.c}`,
                  `Skewer: ${PIECE_NAMES[p[1]]} (${sqName(r, c)}) skewers ${PIECE_NAMES[first.piece[1]]} (${sqName(first.r, first.c)}) and ${PIECE_NAMES[second.piece[1]]}`,
                  [[r, c]],
                  [[first.r, first.c]],
                  [[second.r, second.c]]
                );
              }
            }
          }
        }
      }
    }

    // 3. Discovered Attack / Double Check Potential
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const slider = board[r][c];
        if (!slider || slider[0] !== turn) continue;

        for (const group of allSliderDirs) {
          if (!group.types.includes(slider[1])) continue;
          for (const [dr, dc] of group.dirs) {
            let nr = r + dr;
            let nc = c + dc;
            let blocker = null;
            let behind = null;

            while (inBounds(nr, nc)) {
              const occ = board[nr][nc];
              if (occ) {
                if (!blocker) blocker = { r: nr, c: nc, piece: occ };
                else { behind = { r: nr, c: nc, piece: occ }; break; }
              }
              nr += dr;
              nc += dc;
            }

            if (blocker && blocker.piece[0] === turn && behind && behind.piece[0] === opp) {
              const behindDefended = isSquareDefendedBy(board, behind.r, behind.c, opp);
              if (behind.piece[1] === 'K' || !behindDefended || PIECE_VALS[behind.piece[1]] > PIECE_VALS[slider[1]]) {
                addFinding(
                  `disc-${blocker.r}-${blocker.c}-${behind.r}-${behind.c}`,
                  `Discovered attack: Moving ${PIECE_NAMES[blocker.piece[1]]} (${sqName(blocker.r, blocker.c)}) unleashes ${PIECE_NAMES[slider[1]]} on ${PIECE_NAMES[behind.piece[1]]} (${sqName(behind.r, behind.c)})`,
                  [[blocker.r, blocker.c]],
                  [[behind.r, behind.c]],
                  [[r, c]]
                );
              }
            }
          }
        }
      }
    }

    // 4. One-Move Fork / Double Attack Opportunities
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[0] !== turn) continue;
        const moves = getPseudoMoves(board, r, c);

        for (const m of moves) {
          const sim = cloneBoard(board);
          sim[m.r][m.c] = p;
          sim[r][c] = null;

          const newAttacks = getAttackedSquares(sim, m.r, m.c);
          const forked = [];

          for (const a of newAttacks) {
            const victim = sim[a.r][a.c];
            if (!victim || victim[0] !== opp) continue;
            const victimDefended = isSquareDefendedBy(sim, a.r, a.c, opp);
            if (victim[1] === 'K' || !victimDefended || PIECE_VALS[victim[1]] > PIECE_VALS[p[1]]) {
              forked.push({ r: a.r, c: a.c, piece: victim });
            }
          }

          if (forked.length >= 2) {
            const names = forked.map((f) => `${PIECE_NAMES[f.piece[1]]} (${sqName(f.r, f.c)})`).join(' & ');
            addFinding(
              `fork-${r}-${c}-${m.r}-${m.c}`,
              `Fork opportunity: ${PIECE_NAMES[p[1]]} to ${sqName(m.r, m.c)} forks ${names}`,
              [[r, c]],
              forked.map((f) => [f.r, f.c])
            );
            break;
          }
        }
      }
    }

    // 5. Overloaded Enemy Defenders
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const defPiece = board[r][c];
        if (!defPiece || defPiece[0] !== opp || defPiece[1] === 'K') continue;

        const guarded = getAttackedSquares(board, r, c).filter((a) => {
          const ally = board[a.r][a.c];
          if (!ally || ally[0] !== opp || ally[1] === 'K') return false;
          const underAttack = isSquareDefendedBy(board, a.r, a.c, turn);
          return underAttack && countDefenders(board, a.r, a.c, opp) === 1;
        });

        if (guarded.length >= 2) {
          const list = guarded.map((g) => `${PIECE_NAMES[board[g.r][g.c][1]]} (${sqName(g.r, g.c)})`).join(' & ');
          addFinding(
            `overload-${r}-${c}`,
            `Overloaded defender: Enemy ${PIECE_NAMES[defPiece[1]]} (${sqName(r, c)}) is the sole guard for ${list}`,
            [[r, c]],
            guarded.map((g) => [g.r, g.c])
          );
        }
      }
    }

    // 6. Back-Rank Mate Threat (Only if enemy King is boxed in AND active side has a Rook or Queen)
    const enemyBackRank = opp === 'w' ? 7 : 0;
    const pawnShieldRank = opp === 'w' ? 6 : 1;
    let hasHeavyPiece = false;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c] === turn + 'R' || board[r][c] === turn + 'Q') {
          hasHeavyPiece = true;
          break;
        }
      }
    }

    if (hasHeavyPiece) {
      for (let c = 0; c < 8; c++) {
        if (board[enemyBackRank][c] === opp + 'K') {
          let escapeSquares = 0;
          for (const dc of [-1, 0, 1]) {
            const nc = c + dc;
            if (!inBounds(pawnShieldRank, nc)) continue;
            const sqPiece = board[pawnShieldRank][nc];
            if (!sqPiece || sqPiece[0] === turn) {
              escapeSquares++;
            }
          }
          // Check if enemy has a rook/queen already guarding the back rank
          const backRankGuarded = isSquareDefendedBy(board, enemyBackRank, c, opp);
          if (escapeSquares === 0 && !backRankGuarded) {
            addFinding(
              `backrank-${enemyBackRank}-${c}`,
              `Back-rank threat: Enemy King on ${sqName(enemyBackRank, c)} has no luft and an unguarded back rank`,
              [],
              [[enemyBackRank, c]]
            );
          }
        }
      }
    }

    if (findings.length === 0) {
      banner.innerHTML =
        `<div class="tac-header">⚡ Tactics (${turnLabel}):</div>` +
        `<div class="tac-line">No immediate tactical motifs—focus on piece development &amp; coordination.</div>`;
    } else {
      const linesHtml = findings
        .slice(0, 5)
        .map((item) => `<div class="tac-line">${item}</div>`)
        .join('');
      banner.innerHTML = `<div class="tac-header">⚡ Tactics (${turnLabel}):</div>${linesHtml}`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        radarActive = !radarActive;
        btn.classList.toggle('active', radarActive);
        analyzeTactics();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const observer = new MutationObserver(() => {
        if (radarActive) analyzeTactics();
      });
      observer.observe(boardEl, { childList: true });
    }

    const topList = document.getElementById('top-moves-list');
    if (topList) {
      const evalObserver = new MutationObserver(() => {
        if (radarActive) analyzeTactics();
      });
      evalObserver.observe(topList, { childList: true });
    }
  });
})();
