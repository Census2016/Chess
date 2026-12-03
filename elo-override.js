/* elo-override.js - Realistic Beginner-to-Master Opponent Strength & Max-Strength Player Hints */
(function () {
  const ORIGINAL_WORKER = window.Worker;

  const ELO_PROFILES = {
    200:  { skill: 0,  depth: 1, multipv: 10, minRank: 3, maxRank: 9, blunderChance: 0.85 },
    400:  { skill: 0,  depth: 1, multipv: 8,  minRank: 2, maxRank: 7, blunderChance: 0.70 },
    600:  { skill: 1,  depth: 2, multipv: 6,  minRank: 1, maxRank: 5, blunderChance: 0.50 },
    800:  { skill: 3,  depth: 2, multipv: 4,  minRank: 0, maxRank: 3, blunderChance: 0.32 },
    1100: { skill: 6,  depth: 4, multipv: 3,  minRank: 0, maxRank: 2, blunderChance: 0.18 },
    1400: { skill: 10, depth: 6, multipv: 2,  minRank: 0, maxRank: 1, blunderChance: 0.08 },
    1750: { skill: 14, depth: 9, multipv: 1,  minRank: 0, maxRank: 0, blunderChance: 0.00 },
    2100: { skill: 18, depth: 12, multipv: 1, minRank: 0, maxRank: 0, blunderChance: 0.00 },
    2800: { skill: 20, depth: 15, multipv: 1, minRank: 0, maxRank: 0, blunderChance: 0.00 }
  };

  function getSelectedElo() {
    const sel = document.getElementById('elo-select');
    const val = sel ? parseInt(sel.value, 10) : 1400;
    return ELO_PROFILES[val] ? val : 1400;
  }

  function getPlayerColor() {
    const sel = document.getElementById('player-color');
    return sel ? sel.value : 'w';
  }

  function inferSideToMoveFromPositionCmd(cmd) {
    const fenMatch = cmd.match(/position\s+fen\s+([^\s]+)\s+([wb])/i);
    let side = fenMatch ? fenMatch[2].toLowerCase() : 'w';

    const movesIdx = cmd.indexOf(' moves ');
    if (movesIdx !== -1) {
      const movesStr = cmd.slice(movesIdx + 7).trim();
      if (movesStr) {
        const count = movesStr.split(/\s+/).length;
        if (count % 2 === 1) {
          side = side === 'w' ? 'b' : 'w';
        }
      }
    }
    return side;
  }

  if (ORIGINAL_WORKER) {
    window.Worker = function (scriptURL, options) {
      const worker = new ORIGINAL_WORKER(scriptURL, options);
      const isStockfish = String(scriptURL).toLowerCase().includes('stockfish');
      if (!isStockfish) return worker;

      let lastSideToMove = 'w';
      let isAiTurn = false;
      let activeProfile = ELO_PROFILES[2800];
      let candidateMoves = {};

      const origPostMessage = worker.postMessage.bind(worker);

      worker.postMessage = function (msg) {
        if (typeof msg !== 'string') {
          return origPostMessage(msg);
        }

        const trimmed = msg.trim();

        if (trimmed.startsWith('position ')) {
          lastSideToMove = inferSideToMoveFromPositionCmd(trimmed);
          const playerColor = getPlayerColor();
          isAiTurn = lastSideToMove !== playerColor;
          activeProfile = isAiTurn ? ELO_PROFILES[getSelectedElo()] : ELO_PROFILES[2800];
          candidateMoves = {};
          return origPostMessage(msg);
        }

        if (trimmed.startsWith('setoption name Skill Level')) {
          return origPostMessage(`setoption name Skill Level value ${activeProfile.skill}`);
        }

        if (trimmed.startsWith('setoption name UCI_LimitStrength')) {
          return origPostMessage('setoption name UCI_LimitStrength value false');
        }

        if (trimmed.startsWith('setoption name MultiPV')) {
          if (isAiTurn) {
            return origPostMessage(`setoption name MultiPV value ${activeProfile.multipv}`);
          }
          return origPostMessage(msg);
        }

        if (trimmed.startsWith('go ')) {
          candidateMoves = {};
          if (isAiTurn) {
            origPostMessage(`setoption name Skill Level value ${activeProfile.skill}`);
            origPostMessage('setoption name UCI_LimitStrength value false');
            origPostMessage(`setoption name MultiPV value ${activeProfile.multipv}`);
            return origPostMessage(`go depth ${activeProfile.depth}`);
          } else {
            origPostMessage('setoption name Skill Level value 20');
            origPostMessage('setoption name UCI_LimitStrength value false');
            return origPostMessage('go depth 14');
          }
        }

        return origPostMessage(msg);
      };

      const listeners = new Set();

      worker.addEventListener('message', function (e) {
        const data = typeof e.data === 'string' ? e.data : '';
        if (!isAiTurn || !data) {
          dispatchToListeners(e);
          return;
        }

        if (data.startsWith('info ') && data.includes(' pv ')) {
          const pvMatch = data.match(/\bmultipv\s+(\d+)/);
          const moveMatch = data.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/);
          if (moveMatch) {
            const idx = pvMatch ? parseInt(pvMatch[1], 10) : 1;
            candidateMoves[idx] = moveMatch[1];
          }
          dispatchToListeners(e);
          return;
        }

        if (data.startsWith('bestmove ')) {
          const movesList = Object.keys(candidateMoves)
            .map(Number)
            .sort((a, b) => a - b)
            .map((k) => candidateMoves[k])
            .filter(Boolean);

          let chosenMove = null;
          if (movesList.length > 1 && Math.random() < activeProfile.blunderChance) {
            const minIdx = Math.min(activeProfile.minRank, movesList.length - 1);
            const maxIdx = Math.min(activeProfile.maxRank, movesList.length - 1);
            const pick = minIdx + Math.floor(Math.random() * (maxIdx - minIdx + 1));
            chosenMove = movesList[pick];
          }

          if (chosenMove) {
            const rewritten = data.replace(/^bestmove\s+[a-h][1-8][a-h][1-8][qrbn]?/, `bestmove ${chosenMove}`);
            dispatchToListeners(new MessageEvent('message', { data: rewritten }));
            return;
          }
        }

        dispatchToListeners(e);
      });

      function dispatchToListeners(event) {
        if (typeof worker.onmessage === 'function') {
          worker.onmessage(event);
        }
        listeners.forEach((fn) => fn(event));
      }

      const origAddEventListener = worker.addEventListener.bind(worker);
      worker.addEventListener = function (type, listener, opts) {
        if (type === 'message') {
          listeners.add(listener);
          return;
        }
        return origAddEventListener(type, listener, opts);
      };

      const origRemoveEventListener = worker.removeEventListener.bind(worker);
      worker.removeEventListener = function (type, listener, opts) {
        if (type === 'message') {
          listeners.delete(listener);
          return;
        }
        return origRemoveEventListener(type, listener, opts);
      };

      Object.defineProperty(worker, 'onmessage', {
        get() { return this._customOnMessage || null; },
        set(fn) { this._customOnMessage = fn; }
      });

      return worker;
    };
  }
})();
