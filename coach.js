/* coach.js - Lightweight Evaluation Bar & Top-3 Hints Toggle */
(function () {
  let lastWhiteCp = 0;
  let lastMateText = null;
  let hintsEnabled = true;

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

  function syncEvalFromTopMoves() {
    const list = document.getElementById('top-moves-list');
    if (!list) return;

    const cards = list.querySelectorAll('.hint-card');
    if (!cards.length) return;

    const firstEval = cards[0].querySelector('.eval-tag');
    if (firstEval) {
      const parsed = parseScoreText(firstEval.textContent);
      updateEvalBar(parsed.whiteCp, parsed.mateText);
    }
  }

  function applyHintsVisibility() {
    const appEl = document.querySelector('.app');
    const hintsBtn = document.getElementById('btn-hints');
    const modeSel = document.getElementById('app-mode');
    const isPlayMode = !modeSel || modeSel.value === 'play';

    if (appEl) {
      appEl.classList.toggle('hints-off', isPlayMode && !hintsEnabled);
    }
    if (hintsBtn) {
      hintsBtn.classList.toggle('active', hintsEnabled);
      hintsBtn.setAttribute('aria-pressed', String(hintsEnabled));
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const list = document.getElementById('top-moves-list');
    if (list) {
      const observer = new MutationObserver(() => {
        syncEvalFromTopMoves();
        applyHintsVisibility();
      });
      observer.observe(list, { childList: true });
    }

    const hintsBtn = document.getElementById('btn-hints');
    if (hintsBtn) {
      hintsBtn.addEventListener('click', () => {
        hintsEnabled = !hintsEnabled;
        applyHintsVisibility();
      });
    }

    const modeSel = document.getElementById('app-mode');
    if (modeSel) {
      modeSel.addEventListener('change', () => {
        setTimeout(applyHintsVisibility, 10);
      });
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

    applyHintsVisibility();
    updateEvalBar(0, null);
  });
})();
