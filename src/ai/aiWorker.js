import { chooseWizardAIMove } from '../chessAI.js';
import initWasm, { choose_wizard_move_wasm } from '../wasm/wizard_chess_wasm.js';

let wasmReadyPromise = null;
let wasmAvailable = true;

async function ensureWasm() {
  if (!wasmAvailable) return false;
  if (!wasmReadyPromise) {
    wasmReadyPromise = initWasm()
      .then(() => true)
      .catch((err) => {
        console.warn('[AI Worker] Failed to initialize Rust Wasm, falling back to JS AI:', err);
        wasmAvailable = false;
        return false;
      });
  }
  return wasmReadyPromise;
}

const JS_DEPTH_MAP = {
  apprentice: 1,
  ron: 2,
  mcgonagall: 3,
};

const WASM_BUDGET_MS = {
  apprentice: 80,
  ron: 350,
  mcgonagall: 850,
};

function runJsSearch(fen, difficulty) {
  const t0 = performance.now();
  const move = chooseWizardAIMove(fen, difficulty);
  const elapsedMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)));
  return {
    move: move
      ? {
          from: move.from,
          to: move.to,
          promotion: move.promotion || null,
          piece: move.piece,
          captured: move.captured || null,
        }
      : null,
    stats: {
      depth: JS_DEPTH_MAP[difficulty] || 2,
      nodes: null,
      elapsedMs,
      nps: null,
      score: null,
    },
  };
}

function runWasmSearch(fen, difficulty, timeLimitMs) {
  const seed = Math.floor(Math.random() * 0xffffffff) >>> 0;
  const budget = timeLimitMs || WASM_BUDGET_MS[difficulty] || 350;
  const raw = choose_wizard_move_wasm(fen, difficulty, budget, seed);
  const parsed = JSON.parse(raw);
  if (!parsed) {
    return { move: null, stats: null };
  }
  return {
    move: {
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion || null,
      piece: parsed.piece,
      captured: parsed.captured || null,
    },
    stats: {
      depth: parsed.depth,
      nodes: parsed.nodes,
      elapsedMs: parsed.elapsed_ms,
      nps: parsed.nps,
      score: parsed.score,
    },
  };
}

self.onmessage = async (event) => {
  const { type, id, fen, difficulty = 'ron', engine = 'wasm', timeLimitMs } = event.data || {};

  if (type === 'warmup') {
    const ok = await ensureWasm();
    self.postMessage({ type: 'warmupResult', id, wasmReady: ok });
    return;
  }

  if (type === 'benchmark') {
    const jsRes = runJsSearch(fen, difficulty);
    const hasWasm = await ensureWasm();
    let wasmRes = null;
    if (hasWasm) {
      try {
        wasmRes = runWasmSearch(fen, difficulty, timeLimitMs);
      } catch (err) {
        wasmRes = { error: String(err) };
      }
    }
    self.postMessage({
      type: 'benchmarkResult',
      id,
      js: jsRes,
      wasm: wasmRes,
    });
    return;
  }

  if (type === 'search') {
    if (engine === 'wasm') {
      const hasWasm = await ensureWasm();
      if (hasWasm) {
        try {
          const res = runWasmSearch(fen, difficulty, timeLimitMs);
          self.postMessage({
            type: 'result',
            id,
            engineUsed: 'wasm',
            move: res.move,
            stats: res.stats,
          });
          return;
        } catch (err) {
          console.warn('[AI Worker] Wasm search error, falling back to JS:', err);
        }
      }
      const fallback = runJsSearch(fen, difficulty);
      self.postMessage({
        type: 'result',
        id,
        engineUsed: 'js-fallback',
        move: fallback.move,
        stats: fallback.stats,
      });
      return;
    }

    const jsRes = runJsSearch(fen, difficulty);
    self.postMessage({
      type: 'result',
      id,
      engineUsed: 'js',
      move: jsRes.move,
      stats: jsRes.stats,
    });
  }
};
