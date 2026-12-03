/* tactics.js - Tactical Radar & Consistent Attacker/Defender Advantage Counter */
(function () {
  let tacticsEnabled = false;

  const SVG_TYPE_SIGNATURES = [
    ['K', 'M22.5 11.63V6'],
    ['Q', 'M9 26c8.5-1.5 21-1.5 27 0'],
    ['R', 'M9 39h27v-3H9v3'],
    ['B', 'M9 36c3.39-.97'],
    ['N', 'M22 10c10.5 1 16.5 8'],
    ['P', 'M22.5 9c-2.21 0-4 1.79-4 4']
  ];

  const UNICODE_TYPE_MAP = {
    '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♙': 'P',
    '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♟': 'P'
  };

  const PIECE_NAMES = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  const PIECE_VALS = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

  function detectPieceFromSquare(sqEl) {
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
      for (const [type, sig] of SVG_TYPE_SIGNATURES) {
        if (html.includes(sig)) return color + type;
      }
    }

    const txt = pEl.textContent.trim();
    if (UNICODE_TYPE_MAP[txt]) return color + UNICODE_TYPE_MAP[txt];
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
      board[r][c] = detectPieceFromSquare(sq);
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
    const status = document.getElementById('game-status');
    if (status && status.textContent.toLowerCase().includes('black to move')) return 'b';
    return 'w';
  }

  function getUserColor() {
    const sel = document.getElementById('player-color');
    return sel && sel.value === 'b' ? 'b' : 'w';
  }

  /* Count direct + aligned battery attackers/defenders of (r, c) by `byColor` */
  function countControl(board, r, c, byColor) {
    let count = 0;

    // Pawns
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = r + pawnDir, pc = c + dc;
      if (inBounds(pr, pc) && board[pr][pc] === byColor + 'P') count++;
    }

    // Knights
    const kOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of kOffsets) {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc] === byColor + 'N') count++;
    }

    // King
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const kr = r + dr, kc = c + dc;
        if (inBounds(kr, kc) && board[kr][kc] === byColor + 'K') count++;
      }
    }

    // Orthogonal sliders + X-ray batteries (Rooks / Queens)
    const orth = [[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dr, dc] of orth) {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p === byColor + 'R' || p === byColor + 'Q') {
            count++;
          } else {
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
    }

    // Diagonal sliders + X-ray batteries (Bishops / Queens)
    const diag = [[-1,-1],[-1,1],[1,-1],[1,1]];
    for (const [dr, dc] of diag) {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p) {
          if (p === byColor + 'B' || p === byColor + 'Q') {
            count++;
          } else {
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
    }

    return count;
  }

  function getPieceReach(board, r, c) {
    const p = board[r][c];
    if (!p) return [];
    const color = p[0], type = p[1];
    const opp = color === 'w' ? 'b' : 'w';
    const hits = [];

    const pushIfValid = (nr, nc) => {
      if (!inBounds(nr, nc)) return false;
      const target = board[nr][nc];
      if (!target) {
        hits.push({ r: nr, c: nc, target: null });
        return true;
      }
      if (target[0] === opp) {
        hits.push({ r: nr, c: nc, target });
      }
      return false;
    };

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      for (const dc of [-1, 1]) {
        const nr = r + dir, nc = c + dc;
        if (inBounds(nr, nc) && board[nr][nc] && board[nr][nc][0] === opp) {
          hits.push({ r: nr, c: nc, target: board[nr][nc] });
        }
      }
    } else if (type === 'N') {
      [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr, dc]) => pushIfValid(r + dr, c + dc));
    } else if (type === 'K') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr || dc) pushIfValid(r + dr, c + dc);
        }
      }
    } else {
      const dirs = type === 'R' ? [[-1,0],[1,0],[0,-1],[0,1]]
                 : type === 'B' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
                 : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
      for (const [dr, dc] of dirs) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
          if (!pushIfValid(nr, nc)) break;
          nr += dr;
          nc += dc;
        }
      }
    }
    return hits;
  }

  function clearTacticsOverlay() {
    document.querySelectorAll('#chessboard .square').forEach((sq) => {
      sq.classList.remove('tac-alert', 'tac-target', 'tac-xray');
      const oldBadge = sq.querySelector('.atk-badge');
      if (oldBadge) oldBadge.remove();
    });
  }

  function renderAttackerDefenderBadges(board, sqMap) {
    const userColor = getUserColor();
    const enemyColor = userColor === 'w' ? 'b' : 'w';

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece || piece[1] === 'K') continue;

        const pieceOwner = piece[0];
        const attackerColor = pieceOwner === 'w' ? 'b' : 'w';

        // Only display a badge when the piece is actively being attacked by at least 1 enemy piece
        const enemyAttackCount = countControl(board, r, c, attackerColor);
        if (enemyAttackCount === 0) continue;

        const userControl = countControl(board, r, c, userColor);
        const enemyControl = countControl(board, r, c, enemyColor);
        const diff = userControl - enemyControl;

        if (diff === 0) continue;

        const badge = document.createElement('span');
        const userHasAdvantage = diff > 0;
        badge.className = `atk-badge ${userHasAdvantage ? 'atk-advantage' : 'atk-danger'}`;
        badge.textContent = `+${Math.abs(diff)}`;
        badge.title = userHasAdvantage
          ? `Your side leads control by +${diff} (${userControl} vs ${enemyControl})`
          : `Opponent leads control by +${Math.abs(diff)} (${enemyControl} vs ${userControl})`;

        if (sqMap[r][c]) {
          sqMap[r][c].appendChild(badge);
        }
      }
    }
  }

  function scanTactics() {
    clearTacticsOverlay();
    const banner = document.getElementById('tactics-banner');
    if (!banner) return;

    if (!tacticsEnabled) {
      banner.classList.add('hidden');
      return;
    }

    banner.classList.remove('hidden');
    const { board, sqMap } = readBoardFromDOM();
    if (!sqMap[0][0]) return;

    // 1. Render Attacker vs. Defender +N counters (Green = User leads, Red = Enemy leads)
    renderAttackerDefenderBadges(board, sqMap);

    // 2. Scan tactical motifs for the side to move
    const turn = getActiveTurn();
    const opp = turn === 'w' ? 'b' : 'w';
    const foundTactics = [];
    const seenKeys = new Set();

    const addTactic = (key, text, alertSqs = [], targetSqs = [], xraySqs = []) => {
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      foundTactics.push(text);
      alertSqs.forEach(([r, c]) => sqMap[r][c] && sqMap[r][c].classList.add('tac-alert'));
      targetSqs.forEach(([r, c]) => sqMap[r][c] && sqMap[r][c].classList.add('tac-target'));
      xraySqs.forEach(([r, c]) => sqMap[r][c] && sqMap[r][c].classList.add('tac-xray'));
    };

    const firstEval = document.querySelector('#top-moves-list .eval-tag');
    if (firstEval && firstEval.textContent.includes('M')) {
      const mTxt = firstEval.textContent.trim();
      const isWhiteMate = mTxt.startsWith('+');
      if ((turn === 'w' && isWhiteMate) || (turn === 'b' && !isWhiteMate)) {
        addTactic('mate-seq', `Forced checkmate sequence available (${mTxt})`);
      }
    }

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p[0] !== turn) continue;
        const type = p[1];
        const fromSq = sqName(r, c);
        const hits = getPieceReach(board, r, c);
        const enemyTargets = hits.filter((h) => h.target);

        if (enemyTargets.length >= 2) {
          const valTargets = enemyTargets.filter(
            (t) => PIECE_VALS[t.target[1]] > PIECE_VALS[type] || countControl(board, t.r, t.c, opp) === 0
          );
          if (valTargets.length >= 2) {
            const desc = valTargets.map((t) => `${PIECE_NAMES[t.target[1]]} on ${sqName(t.r, t.c)}`).join(' & ');
            addTactic(`fork-${fromSq}`, `Fork / double attack by ${PIECE_NAMES[type]} (${fromSq}) on ${desc}`, [[r, c]], valTargets.map((t) => [t.r, t.c]));
          }
        }

        for (const t of enemyTargets) {
          const tType = t.target[1];
          if (tType === 'K') continue;
          const defenders = countControl(board, t.r, t.c, opp);
          const attackers = countControl(board, t.r, t.c, turn);
          const isCheck = getPieceReach(board, t.r, t.c).some((x) => x.target === opp + 'K');

          if (defenders === 0) {
            addTactic(
              `loose-${sqName(t.r, t.c)}`,
              `Undefended ${PIECE_NAMES[tType]} on ${sqName(t.r, t.c)} attacked by ${PIECE_NAMES[type]} (${fromSq})${isCheck ? ' with check' : ''}`,
              [[r, c]],
              [[t.r, t.c]]
            );
          } else if (PIECE_VALS[tType] > PIECE_VALS[type] || attackers > defenders) {
            addTactic(
              `win-${fromSq}-${sqName(t.r, t.c)}`,
              `Winning capture: ${PIECE_NAMES[type]} (${fromSq}) attacks ${PIECE_NAMES[tType]} on ${sqName(t.r, t.c)} (${attackers} attackers vs ${defenders} defenders)`,
              [[r, c]],
              [[t.r, t.c]]
            );
          }
        }

        if (type === 'N') {
          for (const h of hits.filter((x) => !x.target)) {
            const forkHits = [];
            [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr, dc]) => {
              const nr = h.r + dr, nc = h.c + dc;
              if (inBounds(nr, nc) && board[nr][nc] && board[nr][nc][0] === opp) {
                const tt = board[nr][nc][1];
                if (tt === 'K' || tt === 'Q' || tt === 'R') {
                  forkHits.push({ r: nr, c: nc, type: tt });
                }
              }
            });
            if (forkHits.length >= 2 && countControl(board, h.r, h.c, opp) === 0) {
              const names = forkHits.map((f) => `${PIECE_NAMES[f.type]} (${sqName(f.r, f.c)})`).join(' & ');
              addTactic(
                `nfork-${sqName(h.r, h.c)}`,
                `Knight fork threat: N${sqName(h.r, h.c)} forks ${names}`,
                [[r, c]],
                forkHits.map((f) => [f.r, f.c])
              );
            }
          }
        }

        if (type === 'B' || type === 'R' || type === 'Q') {
          const dirs = type === 'R' ? [[-1,0],[1,0],[0,-1],[0,1]]
                     : type === 'B' ? [[-1,-1],[-1,1],[1,-1],[1,1]]
                     : [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
          for (const [dr, dc] of dirs) {
            let nr = r + dr, nc = c + dc;
            let first = null, second = null;
            while (inBounds(nr, nc)) {
              const cell = board[nr][nc];
              if (cell) {
                if (!first) first = { r: nr, c: nc, p: cell };
                else { second = { r: nr, c: nc, p: cell }; break; }
              }
              nr += dr;
              nc += dc;
            }
            if (first && second && first.p[0] === opp && second.p[0] === opp) {
              const v1 = PIECE_VALS[first.p[1]];
              const v2 = PIECE_VALS[second.p[1]];
              if (second.p[1] === 'K' || v2 > v1) {
                addTactic(
                  `pin-${fromSq}-${sqName(first.r, first.c)}`,
                  `${second.p[1] === 'K' ? 'Absolute pin' : 'Pin'} by ${PIECE_NAMES[type]} (${fromSq}) on ${PIECE_NAMES[first.p[1]]} (${sqName(first.r, first.c)}) against ${PIECE_NAMES[second.p[1]]} (${sqName(second.r, second.c)})`,
                  [[r, c]],
                  [[first.r, first.c]],
                  [[second.r, second.c]]
                );
              } else if (v1 > v2 && (first.p[1] === 'K' || v1 >= 5)) {
                addTactic(
                  `skewer-${fromSq}-${sqName(first.r, first.c)}`,
                  `Skewer by ${PIECE_NAMES[type]} (${fromSq}) through ${PIECE_NAMES[first.p[1]]} (${sqName(first.r, first.c)}) onto ${PIECE_NAMES[second.p[1]]} (${sqName(second.r, second.c)})`,
                  [[r, c]],
                  [[first.r, first.c]],
                  [[second.r, second.c]]
                );
              }
            }
            if (first && second && first.p[0] === turn && second.p[0] === opp && (second.p[1] === 'K' || PIECE_VALS[second.p[1]] >= 5)) {
              addTactic(
                `disc-${sqName(first.r, first.c)}`,
                `Discovered attack / double-check battery: moving ${PIECE_NAMES[first.p[1]]} (${sqName(first.r, first.c)}) unleashes ${PIECE_NAMES[type]} (${fromSq}) on ${PIECE_NAMES[second.p[1]]} (${sqName(second.r, second.c)})`,
                [[r, c], [first.r, first.c]],
                [[second.r, second.c]]
              );
            }
          }
        }
      }
    }

    const oppHasHeavyPiece = board.some((row) => row.some((p) => p === opp + 'R' || p === opp + 'Q'));
    const turnHasHeavyPiece = board.some((row) => row.some((p) => p === turn + 'R' || p === turn + 'Q'));
    const oppBackRank = opp === 'w' ? 7 : 0;
    const turnBackRank = turn === 'w' ? 7 : 0;

    if (turnHasHeavyPiece) {
      for (let c = 0; c < 8; c++) {
        if (board[oppBackRank][c] === opp + 'K') {
          const escapeRank = opp === 'w' ? 6 : 1;
          const trapped = [c - 1, c, c + 1].every(
            (ec) => !inBounds(escapeRank, ec) || (board[escapeRank][ec] && board[escapeRank][ec][0] === opp)
          );
          const backRankDefended = countControl(board, oppBackRank, c, opp) > 0;
          if (trapped && !backRankDefended) {
            addTactic('backrank-opp', `Back-rank mate threat against ${opp === 'w' ? 'White' : 'Black'}'s boxed-in king on ${sqName(oppBackRank, c)}`, [], [[oppBackRank, c]]);
          }
        }
      }
    }

    if (oppHasHeavyPiece) {
      for (let c = 0; c < 8; c++) {
        if (board[turnBackRank][c] === turn + 'K') {
          const escapeRank = turn === 'w' ? 6 : 1;
          const trapped = [c - 1, c, c + 1].every(
            (ec) => !inBounds(escapeRank, ec) || (board[escapeRank][ec] && board[escapeRank][ec][0] === turn)
          );
          if (trapped) {
            addTactic('backrank-self', `Back-rank vulnerability on ${sqName(turnBackRank, c)} — create luft or guard the 1st/8th rank`, [[turnBackRank, c]]);
          }
        }
      }
    }

    const sideLabel = turn === 'w' ? 'White' : 'Black';
    if (foundTactics.length > 0) {
      const linesHtml = foundTactics
        .slice(0, 5)
        .map((t) => `<div class="tac-line">• ${t}</div>`)
        .join('');
      banner.innerHTML = `<div class="tac-header">⚡ Tactics (${sideLabel}):</div>${linesHtml}`;
    } else {
      banner.innerHTML = `<div class="tac-header">⚡ Tactics (${sideLabel}):</div><div class="tac-line">• No immediate tactical strikes detected — focus on solid development and king safety.</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-tactics');
    if (btn) {
      btn.addEventListener('click', () => {
        tacticsEnabled = !tacticsEnabled;
        btn.classList.toggle('active', tacticsEnabled);
        scanTactics();
      });
    }

    const boardEl = document.getElementById('chessboard');
    if (boardEl) {
      const obs = new MutationObserver(() => {
        if (tacticsEnabled) scanTactics();
      });
      obs.observe(boardEl, { childList: true });
    }

    const topList = document.getElementById('top-moves-list');
    if (topList) {
      const topObs = new MutationObserver(() => {
        if (tacticsEnabled) scanTactics();
      });
      topObs.observe(topList, { childList: true });
    }
  });
})();
