/* elo-override.js - Decouples Top-3 Hints (Max Strength) from Opponent ELO (200-2800+) */
(function () {
  const MAX_HINT_ELO = '2800';

  function getActiveTurnColor() {
    const statusEl = document.getElementById('game-status');
    if (!statusEl) return null;
    const text = statusEl.textContent.toLowerCase();
    if (text.includes('white to move') || text.includes('white thinking')) return 'w';
    if (text.includes('black to move') || text.includes('black thinking')) return 'b';
    return null;
  }

  function syncEngineStrengthForTurn() {
    const eloSelect = document.getElementById('elo-select');
    const colorSelect = document.getElementById('player-color');
    if (!eloSelect || !colorSelect) return;

    // Remember the user's chosen opponent ELO whenever they change it manually
    if (!eloSelect.dataset.userOpponentElo) {
      eloSelect.dataset.userOpponentElo = eloSelect.value || '1400';
    }

    const userColor = colorSelect.value || 'w';
    const turnColor = getActiveTurnColor();

    if (!turnColor || turnColor === userColor) {
      // User's turn: temporarily run Top-3 hints & eval bar at maximum strength (2800+)
      if (eloSelect.value !== MAX_HINT_ELO) {
        eloSelect.value = MAX_HINT_ELO;
      }
    } else {
      // Opponent's turn: restore the user's chosen opponent ELO
      const targetOpponentElo = eloSelect.dataset.userOpponentElo;
      if (eloSelect.value !== targetOpponentElo) {
        eloSelect.value = targetOpponentElo;
      }
    }
  }

  // Intercept Worker.prototype.postMessage so low ELOs (200, 400, 600) weaken Stockfish Skill Level & depth on AI turns
  const origPostMessage = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (msg, transfer) {
    if (typeof msg === 'string') {
      const eloSelect = document.getElementById('elo-select');
      const colorSelect = document.getElementById('player-color');
      const userColor = colorSelect ? colorSelect.value : 'w';
      const turnColor = getActiveTurnColor();
      const isAiTurn = turnColor && turnColor !== userColor;
      const chosenElo = parseInt((eloSelect && eloSelect.dataset.userOpponentElo) || '1400', 10);

      if (!isAiTurn) {
        // Force maximum strength during user's Top-3 hint analysis
        if (msg.startsWith('setoption name Skill Level')) {
          msg = 'setoption name Skill Level value 20';
        } else if (msg.startsWith('setoption name UCI_LimitStrength')) {
          msg = 'setoption name UCI_LimitStrength value false';
        }
      } else if (chosenElo <= 600) {
        // Enforce realistic beginner play for 200, 400, and 600 ELO on AI turns
        const skillMap = { 200: 0, 400: 1, 600: 3 };
        const depthMap = { 200: 1, 400: 2, 600: 3 };
        const skill = skillMap[chosenElo] !== undefined ? skillMap[chosenElo] : 1;
        const depth = depthMap[chosenElo] !== undefined ? depthMap[chosenElo] : 2;

        if (msg.startsWith('setoption name Skill Level')) {
          msg = `setoption name Skill Level value ${skill}`;
        } else if (msg.startsWith('go ')) {
          msg = `go depth ${depth}`;
        }
      }
    }
    return origPostMessage.call(this, msg, transfer);
  };

  document.addEventListener('DOMContentLoaded', () => {
    const eloSelect = document.getElementById('elo-select');
    const statusEl = document.getElementById('game-status');

    if (eloSelect) {
      eloSelect.dataset.userOpponentElo = eloSelect.value || '1400';

      // Keep the dropdown visually displaying the user's selected opponent ELO
      eloSelect.addEventListener('change', (e) => {
        if (e.isTrusted) {
          eloSelect.dataset.userOpponentElo = eloSelect.value;
        }
      });
    }

    if (statusEl) {
      const observer = new MutationObserver(() => {
        const turnColor = getActiveTurnColor();
        const colorSelect = document.getElementById('player-color');
        const userColor = colorSelect ? colorSelect.value : 'w';
        if (eloSelect && turnColor && turnColor !== userColor) {
          const oppElo = eloSelect.dataset.userOpponentElo;
          if (oppElo && eloSelect.value !== oppElo) {
            eloSelect.value = oppElo;
            eloSelect.dispatchEvent(new Event('change'));
          }
        }
      });
      observer.observe(statusEl, { childList: true, characterData: true, subtree: true });
    }
  });
})();
