import { chooseWizardAIMove } from '../chessAI.js';

class WizardAIClient {
  constructor() {
    this.worker = null;
    this.nextId = 1;
    this.pending = new Map();
    this.engineMode = 'wasm'; // 'wasm' | 'js'
  }

  setEngineMode(mode) {
    this.engineMode = mode === 'js' ? 'js' : 'wasm';
  }

  getEngineMode() {
    return this.engineMode;
  }

  ensureWorker() {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;

    try {
      this.worker = new Worker(new URL('./aiWorker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event) => {
        const data = event.data;
        if (!data || !data.id) return;
        const entry = this.pending.get(data.id);
        if (!entry) return;
        this.pending.delete(data.id);
        entry.resolve(data);
      };
      this.worker.onerror = (err) => {
        console.warn('[AI Client] Worker error, clearing pending requests for JS fallback:', err);
        for (const [, entry] of this.pending.entries()) {
          entry.reject(err);
        }
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    } catch (err) {
      console.warn('[AI Client] Could not spawn Web Worker:', err);
      this.worker = null;
    }
    return this.worker;
  }

  warmup() {
    const worker = this.ensureWorker();
    if (!worker) return;
    worker.postMessage({ type: 'warmup', id: 0 });
  }

  cancelPending() {
    for (const [, entry] of this.pending.entries()) {
      entry.resolve({ cancelled: true, move: null });
    }
    this.pending.clear();
  }

  async chooseMove(fen, difficulty = 'ron', engineOverride = null) {
    const engine = engineOverride || this.engineMode;
    const worker = this.ensureWorker();

    if (worker) {
      try {
        const id = this.nextId++;
        const result = await new Promise((resolve, reject) => {
          this.pending.set(id, { resolve, reject });
          worker.postMessage({ type: 'search', id, fen, difficulty, engine });
        });
        if (result?.cancelled) return null;
        return result;
      } catch {
        // Fall through to synchronous JS fallback
      }
    }

    const t0 = performance.now();
    const move = chooseWizardAIMove(fen, difficulty);
    const elapsedMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)));
    return {
      engineUsed: 'js-fallback',
      move,
      stats: {
        depth: difficulty === 'mcgonagall' ? 3 : difficulty === 'ron' ? 2 : 1,
        nodes: null,
        elapsedMs,
        nps: null,
        score: null,
      },
    };
  }

  async runBenchmark(fen, difficulty = 'ron') {
    const worker = this.ensureWorker();
    if (!worker) {
      const t0 = performance.now();
      const move = chooseWizardAIMove(fen, difficulty);
      return {
        js: {
          move,
          stats: { depth: difficulty === 'mcgonagall' ? 3 : difficulty === 'ron' ? 2 : 1, elapsedMs: Math.max(0.1, Number((performance.now() - t0).toFixed(2))) },
        },
        wasm: { error: 'Web Worker not supported' },
      };
    }

    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ type: 'benchmark', id, fen, difficulty });
    });
  }
}

export const aiClient = new WizardAIClient();
