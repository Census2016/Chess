/* coach.js - Lightweight Evaluation Bar & Strategic Move Explainer */
(function () {
  const PIECE_NAMES = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  const CENTER_SQS = new Set(['d4', 'e4', 'd5', 'e5']);
  const EXT_CENTER = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'f4', 'c5', 'f5', 'c6', 'd6', 'e6', 'f6']);

  let lastWhiteCp = 0;
  let lastMateText = null;

  function isFlippedBoard() {
    const firstSq = document.querySelector('#chessboard .square');
    return firstSq ? firstSq.dataset.r === '0' && firstSq.dataset.c === '7' : false;
  }

  function updateEvalBar(whiteCp, mateText = null) {
    lastWhiteCp = whiteCp;
    lastMateText = mateText;

    const bar = document.getElementById('eval-bar');
    const fill = document.getElementById('eval-fill');
    const label = document.getElementById('eval-score');
    if (!bar || !fill || !label) return;

    const flipped = isFlippedBoard();
    bar.classList.toggle('flipped', flipped);

    // Sigmoid mapping: +400cp -> ~88%, 0cp -> 50%
    let whitePct = 50;
    if (mateText) {
      whitePct = whiteCp >= 0 ? 97 : 3;
    } else {
      const clamped = Math.max(-1200, Math.min(1200, whiteCp));
      whitePct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
    }

    const displayPct = flipped ? 100 - whitePct : whitePct;
    fill.style.height = `${displayPct.toFixed(1)}%`;

    if (mateText) {
      label.textContent = mateText;
    } else {
      const pawns = (whiteCp / 100).toFixed(1);
      label.textContent = whiteCp > 0 ? `+${pawns}` : pawns;
    }

    const topIsLight = flipped ? whitePct > 50 : whitePct <= 50;
    label.style.color = topIsLight ? '#0f172a' : '#f8fafc';
  }

  function parseScoreText(scoreText) {
    if (!scoreText) return { whiteCp: 0, mateText: null };
    const clean = scoreText.trim();
    if (clean.includes('M')) {
      const isNeg = clean.startsWith('-');
      return { whiteCp: isNeg ? -10000 : 10000, mateText: clean };
    }
    const val = parseFloat(clean);
    return { whiteCp: isNaN(val) ? 0 : Math.round(val * 100), mateText: null };
  }

  function explainMoveFromSAN(san, lineUci) {
    const reasons = [];
    const clean = san.replace(/[+#!?]/g, '');

    if (san.includes('#')) reasons.push('Delivers immediate checkmate');
    else if (san.includes('+')) reasons.push('Checks the enemy king to seize the initiative');

    if (clean === 'O-O') {
      reasons.push('Castles kingside to tuck the king away and activate the rook');
    } else if (clean === 'O-O-O') {
      reasons.push('Castles queenside to safeguard the king and bring the rook to the center');
    } else {
      const pieceChar = /^[NBRQK]/.test(clean) ? clean[0] : 'P';
      const destMatch = clean.match(/([a-h][1-8])(?:=[QRBN])?$/);
      const dest = destMatch ? destMatch[1] : '';

      if (clean.includes('=')) {
        reasons.push('Promotes a pawn into a powerful piece');
      }
      if (clean.includes('x')) {
        reasons.push(`Captures material on ${dest} to weaken the opponent's structure`);
      }
      if (CENTER_SQS.has(dest)) {
        reasons.push(`Claims direct control over the central ${dest} square`);
      } else if (EXT_CENTER.has(dest) && (pieceChar === 'N' || pieceChar === 'B')) {
        reasons.push(`Develops the ${PIECE_NAMES[pieceChar]} toward active central squares`);
      } else if (pieceChar === 'R' && (dest[0] === 'd' || dest[0] === 'e' || dest[0] === 'c')) {
        reasons.push(`Places the rook on the ${dest[0]}-file to pressure key lines`);
      } else if (pieceChar === 'P' && (dest[1] === '5' || dest[1] === '4' || dest[1] === '6' || dest[1] === '3')) {
        reasons.push('Gains space and restricts enemy piece mobility');
      } else if (pieceChar === 'Q') {
        reasons.push('Repositions the queen to coordinate pressure across the board');
      }
    }

    if (reasons.length === 0) {
      reasons.push('Improves piece coordination and maintains long-term balance');
    }

    if (lineUci) {
      const followUps = lineUci.split(/\s+/).slice(1, 3);
      if (followUps.length > 0) {
        reasons.push(`follows up with ${followUps.join(' → ')}`);
      }
    }

    return reasons.slice(0, 2).join('; ') + '.';
  }

  function enhanceTopMovesUI() {
    const list = document.getElementById('top-moves-list');
    if (!list) return;

    const cards = list.querySelectorAll('.hint-card');
    if (!cards.length) return;

    // Update evaluation bar from the #1 top move's score
    const firstEval = cards[0].querySelector('.eval-tag');
    if (firstEval) {
      const parsed = parseScoreText(firstEval.textContent);
      updateEvalBar(parsed.whiteCp, parsed.mateText);
    }

    // Inject strategic description into each Top-3 card if not already added
    cards.forEach((card) => {
      if (card.dataset.coachEnhanced) return;
      const sanEl = card.querySelector('strong');
      const rankPill = card.querySelector('.rank-pill');
      if (!sanEl || !rankPill || rankPill.textContent === 'Book') return;

      const san = sanEl.textContent.trim();
      const explanation = explainMoveFromSAN(san, card.dataset.line || '');

      const desc = document.createElement('div');
      desc.className = 'move-strategy';
      desc.textContent = explanation;

      card.style.flexWrap = 'wrap';
      card.appendChild(desc);
      card.dataset.coachEnhanced = '1';
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const list = document.getElementById('top-moves-list');
    if (list) {
      const observer = new MutationObserver(() => enhanceTopMovesUI());
      observer.observe(list, { childList: true });
    }

    const flipBtn = document.getElementById('btn-flip');
    if (flipBtn) {
      flipBtn.addEventListener('click', () => {
        setTimeout(() => updateEvalBar(lastWhiteCp, lastMateText), 10);
      });
    }

    const colorSel = document.getElementById('player-color');
    if (colorSel) {
      colorSel.addEventListener('change', () => {
        setTimeout(() => updateEvalBar(lastWhiteCp, lastMateText), 20);
      });
    }

    updateEvalBar(0, null);
  });
})();
