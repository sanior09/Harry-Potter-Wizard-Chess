import { PIECE_THAI_NAMES } from './chessPersonalities.js';
import { soundEngine } from './soundEngine.js';

// High-craft multi-element medieval Gothic SVGs matching the sculpted Blender 3D chessmen
const PIECE_SVGS = {
  p: `<svg viewBox="0 0 64 64" class="piece-svg">
    <path d="M14 55h36l-3-6H17l-3 6z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M20 49l2-14h20l2 14H20z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 35c-1-5 1-10 9-10s10 5 9 10" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2"/>
    <path d="M15 24c4-7 11-11 17-11s13 4 17 11l-3 3H18l-3-3z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M24 28h16" stroke="var(--svg-stroke)" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M20 43l24-18M44 43L20 25" stroke="var(--svg-accent)" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M23 38l5 4M41 38l-5 4" stroke="var(--svg-accent)" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,
  r: `<svg viewBox="0 0 64 64" class="piece-svg">
    <path d="M12 55h40l-3-6H15l-3 6z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M18 49l2-24-3-4V10h7v5h5v-5h6v5h5v-5h7v11l-3 4 2 24H18z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M20 33h24M20 41h24M27 25v8M37 25v8M32 33v8" stroke="var(--svg-stroke)" stroke-width="1.4" opacity="0.6"/>
    <path d="M14 27l8 3v14l-4 4-4-4V27z" fill="currentColor" stroke="var(--svg-accent)" stroke-width="2"/>
    <path d="M26 21h12v7l-6 4-6-4v-7z" fill="currentColor" stroke="var(--svg-accent)" stroke-width="1.8"/>
    <path d="M49 16v30M49 17c5 1 8 5 8 10s-3 8-8 9" fill="none" stroke="var(--svg-accent)" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`,
  n: `<svg viewBox="0 0 64 64" class="piece-svg">
    <path d="M13 55h38l-3-6H16l-3 6z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M19 49c0-11 3-20 10-25l-5 3-4-4c3-7 9-12 16-14l2-4 5 5c5 6 7 15 6 24l-2 15H19z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M27 18c0-5 3-9 7-9s7 4 7 9v6H27v-6z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2"/>
    <path d="M31 15h6M34 12v6" stroke="var(--svg-accent)" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M17 29l9 2v11l-4 3-5-3V29z" fill="currentColor" stroke="var(--svg-accent)" stroke-width="2"/>
    <path d="M45 12l6 26M42 33l8-2" stroke="var(--svg-accent)" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`,
  b: `<svg viewBox="0 0 64 64" class="piece-svg">
    <path d="M13 55h38l-3-6H16l-3 6z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M19 49l4-22h18l4 22H19z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M26 27v22M38 27v22" stroke="var(--svg-stroke)" stroke-width="1.5" opacity="0.55"/>
    <path d="M22 26c0-5 4-9 10-9s10 4 10 9" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2"/>
    <path d="M21 20l6-12 5 6 5-6 6 12H21z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M21 21h22M32 12v7M29 15.5h6" stroke="var(--svg-accent)" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M48 16v33M48 16c0-4 5-5 5-1s-3 4-5 3" fill="none" stroke="var(--svg-accent)" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,
  q: `<svg viewBox="0 0 64 64" class="piece-svg">
    <path d="M11 55h42l-3-6H14l-3 6z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M16 49V20l3-4 3 4v29M42 49V20l3-4 3 4v29" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M19 49l4-24h18l4 24H19z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M27 25v24M32 25v24M37 25v24" stroke="var(--svg-stroke)" stroke-width="1.4" opacity="0.55"/>
    <path d="M23 23l-3-12 6 5 6-8 6 8 6-5-3 12H23z" fill="currentColor" stroke="var(--svg-accent)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M49 16v31" stroke="var(--svg-accent)" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="49" cy="14" r="4.2" fill="var(--svg-accent)"/>
  </svg>`,
  k: `<svg viewBox="0 0 64 64" class="piece-svg">
    <path d="M11 55h42l-3-6H14l-3 6z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M15 49V17l3-4 3 4v32M43 49V17l3-4 3 4v32" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M19 49l3-24h20l3 24H19z" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M22 25c2-5 6-7 10-7s8 2 10 7" fill="currentColor" stroke="var(--svg-stroke)" stroke-width="2"/>
    <path d="M21 19l2-7c5-2 13-2 18 0l2 7H21z" fill="currentColor" stroke="var(--svg-accent)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M32 5v8M28 9h8" stroke="var(--svg-accent)" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M32 26v22M26 31h12" stroke="var(--svg-accent)" stroke-width="2.8" stroke-linecap="round"/>
  </svg>`,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export class WizardBoard2D {
  constructor(containerEl, callbacks) {
    this.container = containerEl;
    this.callbacks = callbacks;
    this.flipped = false;
    this.squareEls = new Map();
    this.speechOverlayEl = null;
    this.fxLayerEl = null;

    this.buildDOM();
  }

  buildDOM() {
    this.container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'board2d-wrapper';

    const grid = document.createElement('div');
    grid.className = 'board2d-grid';
    this.gridEl = grid;

    this.fxLayerEl = document.createElement('div');
    this.fxLayerEl.className = 'board2d-fx-layer';

    this.speechOverlayEl = document.createElement('div');
    this.speechOverlayEl.className = 'board2d-speech hidden';

    wrapper.appendChild(grid);
    wrapper.appendChild(this.fxLayerEl);
    wrapper.appendChild(this.speechOverlayEl);
    this.container.appendChild(wrapper);

    this.rebuildSquares();
  }

  setFlipped(flipped) {
    this.flipped = flipped;
    this.rebuildSquares();
  }

  rebuildSquares() {
    this.gridEl.innerHTML = '';
    this.squareEls.clear();

    for (let visualRow = 0; visualRow < 8; visualRow++) {
      for (let visualCol = 0; visualCol < 8; visualCol++) {
        const rank = this.flipped ? visualRow + 1 : 8 - visualRow;
        const fileIdx = this.flipped ? 7 - visualCol : visualCol;
        const sq = `${FILES[fileIdx]}${rank}`;
        const isLight = (visualRow + visualCol) % 2 === 0;

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `sq2d ${isLight ? 'sq-light' : 'sq-dark'}`;
        cell.dataset.square = sq;
        cell.setAttribute('aria-label', `ช่อง ${sq}`);

        if (visualCol === 0) {
          const rankTag = document.createElement('span');
          rankTag.className = 'coord-rank';
          rankTag.textContent = String(rank);
          cell.appendChild(rankTag);
        }
        if (visualRow === 7) {
          const fileTag = document.createElement('span');
          fileTag.className = 'coord-file';
          fileTag.textContent = FILES[fileIdx];
          cell.appendChild(fileTag);
        }

        const marker = document.createElement('span');
        marker.className = 'move-marker';
        cell.appendChild(marker);

        const pieceWrap = document.createElement('div');
        pieceWrap.className = 'piece2d-holder';
        cell.appendChild(pieceWrap);

        cell.addEventListener('click', () => {
          this.callbacks.onSquareClick?.(sq);
        });
        cell.addEventListener('mouseenter', () => {
          this.callbacks.onSquareHover?.(sq);
        });

        this.gridEl.appendChild(cell);
        this.squareEls.set(sq, { cell, pieceWrap, visualRow, visualCol });
      }
    }
  }

  renderState({ chess, selectedSquare, legalMoves, lastMove, dangerSquare, protestSquare, roleplaySquare }) {
    const inCheck = chess.inCheck();
    const turnColor = chess.turn();
    const legalMap = new Map();
    for (const m of legalMoves || []) {
      legalMap.set(m.to, m);
    }

    for (const [sq, info] of this.squareEls.entries()) {
      const { cell, pieceWrap } = info;
      const piece = chess.get(sq);

      cell.classList.toggle('is-selected', sq === selectedSquare);
      cell.classList.toggle('is-last-from', lastMove?.from === sq);
      cell.classList.toggle('is-last-to', lastMove?.to === sq);
      cell.classList.toggle('is-danger', sq === dangerSquare);
      cell.classList.toggle('is-protest', sq === protestSquare);
      cell.classList.toggle('is-roleplay', sq === roleplaySquare);

      const moveInfo = legalMap.get(sq);
      cell.classList.toggle('is-legal', Boolean(moveInfo) && !moveInfo.captured);
      cell.classList.toggle('is-legal-capture', Boolean(moveInfo) && Boolean(moveInfo.captured));
      cell.classList.toggle('is-check', inCheck && piece?.type === 'k' && piece?.color === turnColor);

      if (piece) {
        const key = `${piece.color}_${piece.type}`;
        if (pieceWrap.dataset.pieceKey !== key) {
          pieceWrap.dataset.pieceKey = key;
          pieceWrap.className = `piece2d-holder faction-${piece.color === 'w' ? 'white' : 'black'}`;
          pieceWrap.innerHTML = PIECE_SVGS[piece.type] || '';
          pieceWrap.title = PIECE_THAI_NAMES[piece.type] || '';
        }
      } else if (pieceWrap.dataset.pieceKey) {
        pieceWrap.dataset.pieceKey = '';
        pieceWrap.className = 'piece2d-holder';
        pieceWrap.innerHTML = '';
      }
    }
  }

  showSpeechBubble(square, text, mood = 'confident') {
    const info = this.squareEls.get(square);
    if (!info || !text) {
      this.speechOverlayEl.classList.add('hidden');
      return;
    }

    const leftPct = (info.visualCol + 0.5) * 12.5;
    const topPct = info.visualRow * 12.5;

    this.speechOverlayEl.textContent = text;
    this.speechOverlayEl.dataset.mood = mood;
    this.speechOverlayEl.style.left = `${Math.min(82, Math.max(18, leftPct))}%`;
    this.speechOverlayEl.style.top = `${Math.max(6, topPct)}%`;
    this.speechOverlayEl.classList.remove('hidden');

    clearTimeout(this._speechTimer);
    this._speechTimer = setTimeout(() => {
      this.speechOverlayEl.classList.add('hidden');
    }, 4200);
  }

  async animateMove2D(fromSq, toSq, isCapture = false, victimColor = 'b') {
    const fromInfo = this.squareEls.get(fromSq);
    const toInfo = this.squareEls.get(toSq);
    if (!fromInfo || !toInfo || !fromInfo.pieceWrap.innerHTML) return;

    const x0 = (fromInfo.visualCol + 0.5) * 12.5;
    const y0 = (fromInfo.visualRow + 0.5) * 12.5;
    const x1 = (toInfo.visualCol + 0.5) * 12.5;
    const y1 = (toInfo.visualRow + 0.5) * 12.5;

    const ghost = document.createElement('div');
    ghost.className = `${fromInfo.pieceWrap.className} piece2d-ghost`;
    ghost.innerHTML = fromInfo.pieceWrap.innerHTML;
    ghost.style.left = `${x0}%`;
    ghost.style.top = `${y0}%`;
    this.fxLayerEl.appendChild(ghost);

    fromInfo.pieceWrap.style.opacity = '0';
    soundEngine.playStoneSlide(0.28);

    const dur = isCapture ? 300 : 260;
    await new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const cx = x0 + (x1 - x0) * ease;
        const cy = y0 + (y1 - y0) * ease;
        const scale = isCapture && p > 0.72 ? 1 + Math.sin(((p - 0.72) / 0.28) * Math.PI) * 0.22 : 1;
        ghost.style.left = `${cx}%`;
        ghost.style.top = `${cy}%`;
        ghost.style.transform = `translate(-50%, -50%) scale(${scale})`;
        if (p < 1) {
          requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(step);
    });

    if (isCapture) {
      this.playCaptureShatter2D(toSq, victimColor);
      soundEngine.playStoneShatter(1.0);
    } else {
      soundEngine.playFootstepThud(0.20);
    }

    ghost.remove();
    fromInfo.pieceWrap.style.opacity = '';
  }

  playCaptureShatter2D(square, victimColor = 'b') {
    const info = this.squareEls.get(square);
    if (!info) return;

    const cx = (info.visualCol + 0.5) * 12.5;
    const cy = (info.visualRow + 0.5) * 12.5;

    // Slash shockwave + 14 flying stone shards
    const slash = document.createElement('div');
    slash.className = 'fx2d-slash';
    slash.style.left = `${cx}%`;
    slash.style.top = `${cy}%`;
    this.fxLayerEl.appendChild(slash);
    setTimeout(() => slash.remove(), 650);

    for (let i = 0; i < 14; i++) {
      const shard = document.createElement('span');
      shard.className = `fx2d-shard ${victimColor === 'w' ? 'shard-white' : 'shard-black'}`;
      shard.style.left = `${cx}%`;
      shard.style.top = `${cy}%`;
      const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.4;
      const dist = 34 + Math.random() * 58;
      shard.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      shard.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
      shard.style.setProperty('--rot', `${Math.floor(Math.random() * 480 - 240)}deg`);
      this.fxLayerEl.appendChild(shard);
      setTimeout(() => shard.remove(), 780);
    }
  }
}
