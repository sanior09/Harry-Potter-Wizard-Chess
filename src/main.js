import { Chess } from 'chess.js';
import { WizardScene3D } from './scene3D.js';
import { WizardBoard2D } from './board2D.js';
import { aiClient } from './ai/aiClient.js';
import {
  PIECE_THAI_NAMES,
  PIECE_VALUES,
  analyzeMoveEmotion,
  getSelectionLine,
  getForcedSacrificeLine,
} from './chessPersonalities.js';
import { soundEngine } from './soundEngine.js';

const SHORT_NAMES = {
  p: 'เบี้ย',
  n: 'ม้า',
  b: 'บิชอป',
  r: 'เรือ',
  q: 'ควีน',
  k: 'คิง',
};

class HogwartsWizardsChessGame {
  constructor() {
    this.chess = new Chess();
    this.viewMode = '3d'; // '3d' | '3d-top' | '2d' | '3d-roleplay'
    this.opponent = 'ron'; // 'ron' | 'apprentice' | 'mcgonagall' | 'pvp'
    this.humanColor = 'w';
    this.protestEnabled = true;
    this.soundEnabled = true;
    this.flipped = false;

    this.selectedSquare = null;
    this.legalMoves = [];
    this.lastMove = null;
    this.dangerSquare = null;
    this.protestState = null; // { from, to, promotion, analysis }
    this.pendingPromotion = null; // { from, to }
    this.roleplayPieceSquare = null;
    this.isBusy = false;
    this.gameSessionId = 0;
    this._aiTimer = null;

    this.capturedByWhite = []; // black pieces shattered
    this.capturedByBlack = []; // white pieces shattered

    this.cacheDOM();
    this.initViews();
    this.bindUI();
  }

  cacheDOM() {
    this.canvas3dHost = document.getElementById('canvas3d-container');
    this.speech3dEl = document.getElementById('speech3d-bubble');
    this.loadingEl = document.getElementById('loading-overlay');
    this.board2dHost = document.getElementById('board2d-container');

    this.turnDotEl = document.getElementById('turn-dot');
    this.turnTextEl = document.getElementById('turn-text');
    this.moveCounterEl = document.getElementById('move-counter');
    this.cameraHintEl = document.getElementById('camera-hint');

    this.roleplayBannerEl = document.getElementById('roleplay-banner');
    this.btnClearRoleplay = document.getElementById('btn-clear-roleplay');

    this.protestBarEl = document.getElementById('protest-bar');
    this.protestTextEl = document.getElementById('protest-text');
    this.btnCancelBlunder = document.getElementById('btn-cancel-blunder');
    this.btnForceBlunder = document.getElementById('btn-force-blunder');

    this.selectOpponent = document.getElementById('select-opponent');
    this.selectSide = document.getElementById('select-side');
    this.selectEngine = document.getElementById('select-engine');
    this.engineTelemetryEl = document.getElementById('engine-telemetry');
    this.btnBenchmark = document.getElementById('btn-benchmark');
    this.btnOpenLobby = document.getElementById('btn-open-lobby');
    this.startLobbyEl = document.getElementById('start-lobby');
    this.lobbySideGroupEl = document.getElementById('lobby-side-group');
    this.btnEnterGame = document.getElementById('btn-enter-game');
    this.chkProtest = document.getElementById('chk-protest');
    this.btnNewGame = document.getElementById('btn-new-game');
    this.btnUndo = document.getElementById('btn-undo');
    this.btnFlip = document.getElementById('btn-flip');
    this.btnSound = document.getElementById('btn-sound');

    this.dialogueFeedEl = document.getElementById('dialogue-feed');
    this.capturedWhiteEl = document.getElementById('captured-white');
    this.capturedBlackEl = document.getElementById('captured-black');
    this.materialScoreEl = document.getElementById('material-score');
    this.moveHistoryEl = document.getElementById('move-history');

    this.promoModalEl = document.getElementById('promotion-modal');
    this.gameoverModalEl = document.getElementById('gameover-modal');
    this.gameoverTitleEl = document.getElementById('gameover-title');
    this.gameoverDescEl = document.getElementById('gameover-desc');
    this.btnCloseGameover = document.getElementById('btn-close-gameover');
    this.btnRematch = document.getElementById('btn-rematch');
  }

  async initViews() {
    const callbacks = {
      onSquareClick: (sq) => this.handleSquareClick(sq),
      onSquareHover: (sq) => this.handleSquareHover(sq),
    };

    this.board2D = new WizardBoard2D(this.board2dHost, callbacks);
    this.scene3D = new WizardScene3D(this.canvas3dHost, this.speech3dEl, callbacks);

    try {
      await this.scene3D.loadBlenderModels('/models/wizard_chess_set.glb');
      aiClient.warmup();
      this.loadingEl.classList.add('hidden');
      this.scene3D.syncBoardFromChess(this.chess);
      this.refreshAllUI();
    } catch (err) {
      console.error('Failed to load Blender GLB:', err);
      this.loadingEl.innerHTML = `<p>โหลดโมเดล .glb ไม่สำเร็จ กรุณาตรวจสอบ public/models/wizard_chess_set.glb</p>`;
    }
  }

  bindLobbyEvents() {
    let lobbyOpponent = this.opponent;
    let lobbySide = this.humanColor;

    const botCards = document.querySelectorAll('.lobby-bot-card');
    const sideBtns = document.querySelectorAll('.lobby-side-btn');

    const syncLobbyCards = () => {
      botCards.forEach((c) => {
        const active = c.dataset.opponent === lobbyOpponent;
        c.classList.toggle('is-selected', active);
        c.setAttribute('aria-pressed', String(active));
      });
      sideBtns.forEach((b) => {
        const active = b.dataset.side === lobbySide;
        b.classList.toggle('is-selected', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (this.lobbySideGroupEl) {
        this.lobbySideGroupEl.classList.toggle('is-disabled', lobbyOpponent === 'pvp');
      }
    };

    botCards.forEach((card) => {
      card.addEventListener('click', () => {
        lobbyOpponent = card.dataset.opponent || 'ron';
        syncLobbyCards();
      });
    });

    sideBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        lobbySide = btn.dataset.side || 'w';
        syncLobbyCards();
      });
    });

    this.btnOpenLobby?.addEventListener('click', () => {
      lobbyOpponent = this.opponent;
      lobbySide = this.humanColor;
      syncLobbyCards();
      this.startLobbyEl?.classList.remove('hidden');
    });

    this.btnEnterGame?.addEventListener('click', () => {
      this.opponent = lobbyOpponent;
      this.humanColor = lobbySide;
      this.flipped = this.opponent !== 'pvp' && this.humanColor === 'b';

      if (this.selectOpponent) this.selectOpponent.value = this.opponent;
      if (this.selectSide) {
        this.selectSide.value = this.humanColor;
        this.selectSide.disabled = this.opponent === 'pvp';
      }

      this.btnFlip.classList.toggle('is-toggled', this.flipped);
      this.btnFlip.setAttribute('aria-pressed', String(this.flipped));
      this.scene3D.setFlipped(this.flipped);
      this.board2D.setFlipped(this.flipped);

      this.startLobbyEl?.classList.add('hidden');
      this.scene3D.handleResize();
      this.startNewGame();
    });
  }

  bindUI() {
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.view;
        this.switchViewMode(mode);
      });
    });

    this.selectOpponent.addEventListener('change', () => {
      this.opponent = this.selectOpponent.value;
      this.selectSide.disabled = this.opponent === 'pvp';
      this.startNewGame();
    });

    this.selectSide.addEventListener('change', () => {
      this.humanColor = this.selectSide.value;
      this.flipped = this.humanColor === 'b';
      this.scene3D.setFlipped(this.flipped);
      this.board2D.setFlipped(this.flipped);
      this.startNewGame();
    });

    this.selectEngine?.addEventListener('change', () => {
      aiClient.setEngineMode(this.selectEngine.value);
      if (this.engineTelemetryEl) {
        this.engineTelemetryEl.textContent =
          this.selectEngine.value === 'wasm'
            ? 'พร้อมคำนวณ · Rust Wasm Worker'
            : 'พร้อมคำนวณ · JS Classic Worker';
      }
    });

    this.btnBenchmark?.addEventListener('click', () => this.runEngineBenchmark());

    this.bindLobbyEvents();

    this.chkProtest.addEventListener('change', () => {
      this.protestEnabled = this.chkProtest.checked;
      this.clearProtest();
    });

    this.btnNewGame.addEventListener('click', () => this.startNewGame());
    this.btnRematch.addEventListener('click', () => {
      this.gameoverModalEl.classList.add('hidden');
      this.startNewGame();
    });
    this.btnCloseGameover.addEventListener('click', () => {
      this.gameoverModalEl.classList.add('hidden');
    });

    this.btnUndo.addEventListener('click', () => this.handleUndo());

    this.btnFlip.addEventListener('click', () => {
      this.flipped = !this.flipped;
      this.btnFlip.classList.toggle('is-toggled', this.flipped);
      this.btnFlip.setAttribute('aria-pressed', String(this.flipped));
      this.scene3D.setFlipped(this.flipped);
      this.board2D.setFlipped(this.flipped);
      this.refreshBoardHighlights();
    });

    this.btnSound.addEventListener('click', () => {
      this.soundEnabled = !this.soundEnabled;
      soundEngine.setMuted(!this.soundEnabled);
      this.btnSound.classList.toggle('is-toggled', this.soundEnabled);
      this.btnSound.setAttribute('aria-pressed', String(this.soundEnabled));
      const label = this.btnSound.querySelector('span');
      if (label) label.textContent = this.soundEnabled ? 'เสียงประกอบ' : 'ปิดเสียง';
    });

    this.btnCancelBlunder.addEventListener('click', () => {
      this.pushDialogue('ระบบบัญชาการ', '—', 'ยกเลิกคำสั่งเสี่ยงตาย ตัวหมากถอนหายใจอย่างโล่งอก', 'confident');
      this.clearProtest();
      this.refreshBoardHighlights();
    });

    this.btnForceBlunder.addEventListener('click', () => {
      if (!this.protestState) return;
      const { from, to, promotion } = this.protestState;
      const movingPiece = this.chess.get(from);
      this.clearProtest();
      if (movingPiece) {
        const line = getForcedSacrificeLine(movingPiece.type);
        this.emitPieceSpeech(from, movingPiece.type, line, 'panicked');
      }
      this.executeValidatedMove(from, to, promotion);
    });

    this.btnClearRoleplay.addEventListener('click', () => {
      this.roleplayPieceSquare = null;
      this.switchViewMode('3d');
    });

    document.querySelectorAll('.promo-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const promoType = btn.dataset.promo;
        this.promoModalEl.classList.add('hidden');
        if (this.pendingPromotion) {
          const { from, to } = this.pendingPromotion;
          this.pendingPromotion = null;
          this.attemptPlayerMove(from, to, promoType);
        }
      });
    });
  }

  switchViewMode(mode) {
    this.viewMode = mode;
    document.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.view === mode);
    });

    if (mode === '2d') {
      this.scene3D.setPaused(true);
      this.canvas3dHost.classList.add('hidden');
      this.board2dHost.classList.remove('hidden');
      this.roleplayBannerEl.classList.add('hidden');
      this.cameraHintEl.textContent = 'มุมมองแผนผังยุทธวิธี 2D · คลิกตัวหมากเพื่อดูช่องเดินและคำเตือนอันตราย';
    } else {
      this.board2dHost.classList.add('hidden');
      this.canvas3dHost.classList.remove('hidden');
      this.scene3D.setPaused(false);
      this.scene3D.handleResize();

      if (mode === '3d-roleplay') {
        this.roleplayBannerEl.classList.remove('hidden');
        if (!this.roleplayPieceSquare) {
          // Default to Ron Weasley's Knight if still alive!
          const defaultSq = this.humanColor === 'w' ? 'g1' : 'g8';
          const p = this.chess.get(defaultSq);
          if (p && p.color === this.humanColor) {
            this.roleplayPieceSquare = defaultSq;
          }
        }
        this.scene3D.roleplaySquare = this.roleplayPieceSquare;
        this.scene3D.setCameraMode('3d-roleplay');
        this.cameraHintEl.textContent = 'โหมดด่านศิลาอาถรรพ์ · คลิกหมากฝ่ายเดียวกันเพื่อย้ายร่างที่สวมบทบาท';
      } else {
        this.roleplayPieceSquare = null;
        this.scene3D.roleplaySquare = null;
        this.roleplayBannerEl.classList.add('hidden');
        this.scene3D.setCameraMode(mode);
        this.cameraHintEl.textContent =
          mode === '3d-top'
            ? 'มุมมอง 3D เหนือกระดาน · เห็นโครงสร้างโมเดล Blender จากมุมสูง'
            : 'ลากเมาส์เพื่อหมุนมุมกล้อง · เลื่อนล้อเมาส์เพื่อซูม · คลิกตัวหมากเพื่อสั่งเดิน';
      }
    }

    this.refreshBoardHighlights();
  }

  startNewGame() {
    this.gameSessionId++;
    clearTimeout(this._aiTimer);
    this._aiTimer = null;
    aiClient.cancelPending();
    this.scene3D.cancelAnimations();
    this.scene3D.clearRubble();
    this.isBusy = false;

    this.chess.reset();
    this.selectedSquare = null;
    this.legalMoves = [];
    this.lastMove = null;
    this.dangerSquare = null;
    this.clearProtest();
    this.capturedByWhite = [];
    this.capturedByBlack = [];

    if (this.viewMode === '3d-roleplay') {
      this.roleplayPieceSquare = this.humanColor === 'w' ? 'g1' : 'g8';
    } else {
      this.roleplayPieceSquare = null;
      this.scene3D.roleplaySquare = null;
    }

    if (this.engineTelemetryEl) {
      this.engineTelemetryEl.textContent =
        aiClient.getEngineMode() === 'wasm'
          ? 'พร้อมคำนวณ · Rust Wasm Worker'
          : 'พร้อมคำนวณ · JS Classic Worker';
    }

    this.dialogueFeedEl.innerHTML = '';
    this.pushDialogue(
      'อัศวินม้าศึก',
      this.humanColor === 'w' ? 'G1' : 'G8',
      'กระดานศิลาฮอกวอตส์พร้อมรบ! สั่งเดินทัพอย่างมีสติล่ะเจ้านาย พวกข้าไม่อยากโดนทุบแหลกฟรีๆ',
      'confident'
    );

    this.scene3D.syncBoardFromChess(this.chess);
    this.refreshAllUI();

    if (this.opponent !== 'pvp' && this.chess.turn() !== this.humanColor) {
      this.triggerAITurn();
    }
  }

  isHumanTurn() {
    if (this.chess.isGameOver()) return false;
    if (this.opponent === 'pvp') return true;
    return this.chess.turn() === this.humanColor;
  }

  handleSquareHover(sq) {
    if (sq === this._lastHoveredSq && this.selectedSquare === this._lastHoverSelectedSq) return;
    this._lastHoveredSq = sq;
    this._lastHoverSelectedSq = this.selectedSquare;

    if (!sq || !this.selectedSquare || !this.isHumanTurn() || this.protestState) {
      if (this.dangerSquare && !this.protestState) {
        this.dangerSquare = null;
        this.refreshBoardHighlights();
      }
      return;
    }

    const isLegalTarget = this.legalMoves.some((m) => m.to === sq);
    if (!isLegalTarget) {
      if (this.dangerSquare) {
        this.dangerSquare = null;
        this.refreshBoardHighlights();
      }
      return;
    }

    const analysis = analyzeMoveEmotion(this.chess, this.selectedSquare, sq);
    const nextDanger = analysis?.isBlunder ? analysis.attackerSquare || sq : null;
    if (nextDanger !== this.dangerSquare) {
      this.dangerSquare = nextDanger;
      this.refreshBoardHighlights();
    }
  }

  handleSquareClick(sq) {
    if (this.isBusy || !this.isHumanTurn()) return;

    // If clicking the exact blunder target a second time while protest toast is up -> confirm sacrifice!
    if (this.protestState && this.protestState.to === sq) {
      this.btnForceBlunder.click();
      return;
    }
    this.clearProtest();

    const clickedPiece = this.chess.get(sq);
    const activeTurn = this.chess.turn();

    // Selecting own piece
    if (clickedPiece && clickedPiece.color === activeTurn) {
      soundEngine.playStoneSelect();

      if (this.viewMode === '3d-roleplay') {
        this.roleplayPieceSquare = sq;
      }

      if (this.selectedSquare === sq) {
        this.selectedSquare = null;
        this.legalMoves = [];
      } else {
        this.selectedSquare = sq;
        this.legalMoves = this.chess.moves({ square: sq, verbose: true });
        if (this.legalMoves.length > 0) {
          const line = getSelectionLine(clickedPiece.type);
          this.showBoardBubbleOnly(sq, line, 'confident');
        } else {
          this.showBoardBubbleOnly(sq, 'ทางถูกขวางหมดแล้วเจ้านาย ข้าขยับไปช่องใดไม่ได้เลย!', 'tense');
        }
      }
      this.dangerSquare = null;
      this.refreshBoardHighlights();
      return;
    }

    // Attempting move to target square
    if (this.selectedSquare) {
      const matchingMoves = this.legalMoves.filter((m) => m.to === sq);
      if (matchingMoves.length > 0) {
        const isPromotion = matchingMoves.some((m) => Boolean(m.promotion));
        if (isPromotion) {
          this.pendingPromotion = { from: this.selectedSquare, to: sq };
          this.promoModalEl.classList.remove('hidden');
          return;
        }
        this.attemptPlayerMove(this.selectedSquare, sq, undefined);
      } else {
        this.selectedSquare = null;
        this.legalMoves = [];
        this.dangerSquare = null;
        this.refreshBoardHighlights();
      }
    }
  }

  attemptPlayerMove(from, to, promotion) {
    const movingPiece = this.chess.get(from);
    const analysis = analyzeMoveEmotion(this.chess, from, to);

    // Living Piece Protest when the player blunders material or exposes Q/R!
    if (this.protestEnabled && analysis?.isBlunder && movingPiece) {
      const protestSq = analysis.protestSquareOverride || from;
      const protestType = analysis.protestPieceType || movingPiece.type;
      this.protestState = { from, to, promotion, analysis, protestSq };
      this.dangerSquare = analysis.attackerSquare || to;
      this.protestTextEl.textContent = analysis.message;
      this.protestBarEl.classList.remove('hidden');

      this.scene3D.triggerProtestHeadShake(protestSq);
      this.emitPieceSpeech(protestSq, protestType, analysis.message, 'panicked');
      this.refreshBoardHighlights();
      return;
    }

    this.executeValidatedMove(from, to, promotion, {
      analysis,
      movingPieceType: movingPiece?.type,
    });
  }

  clearProtest() {
    this.protestState = null;
    this.dangerSquare = null;
    this.protestBarEl.classList.add('hidden');
  }

  async executeValidatedMove(from, to, promotion, emotionMeta = null) {
    let moveResult = null;
    try {
      moveResult = this.chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveResult) return;

    const session = this.gameSessionId;
    this.isBusy = true;
    this.selectedSquare = null;
    this.legalMoves = [];
    this.dangerSquare = null;
    this.lastMove = { from: moveResult.from, to: moveResult.to };

    // Highlight move endpoints while keeping pre-move UI/trays until impact completes
    this.refreshBoardHighlights();

    // Track Roleplay embodied piece movement or impact!
    let embodiedVictimHit = false;
    if (this.roleplayPieceSquare === moveResult.from) {
      this.roleplayPieceSquare = moveResult.to;
    } else if (moveResult.captured && this.roleplayPieceSquare === moveResult.to) {
      embodiedVictimHit = true;
      this.roleplayPieceSquare = null;
    }

    const isCheckmate = this.chess.isCheckmate();

    if (this.viewMode === '2d') {
      await this.board2D.animateMove2D(
        moveResult.from,
        moveResult.to,
        Boolean(moveResult.captured),
        moveResult.color === 'w' ? 'b' : 'w'
      );
      if (session !== this.gameSessionId) return;
      this.scene3D.syncBoardFromChess(this.chess);
    } else {
      await this.scene3D.animateChessMove(moveResult, isCheckmate, embodiedVictimHit);
      if (session !== this.gameSessionId) return;
    }

    if (embodiedVictimHit) {
      this.pushDialogue(
        'ด่านศิลาอาถรรพ์',
        moveResult.to.toUpperCase(),
        'ตัวหมากที่ท่านสวมบทบาทถูกโจมตีอย่างรุนแรงจนร่างหินแตกกระจาย!',
        'panicked'
      );
    }

    if (moveResult.captured) {
      if (moveResult.color === 'w') {
        this.capturedByWhite.push(moveResult.captured);
      } else {
        this.capturedByBlack.push(moveResult.captured);
      }
    }

    this.refreshAllUI();

    // Post-move living piece emotion bubble anchored above the arrived square
    const analysis = emotionMeta?.analysis;
    const movingType = emotionMeta?.movingPieceType;
    if (
      analysis &&
      movingType &&
      (analysis.riskLevel === 'lethal_capture' ||
        analysis.riskLevel === 'check' ||
        analysis.riskLevel === 'checkmate' ||
        Math.random() < 0.45)
    ) {
      this.emitPieceSpeech(moveResult.to, movingType, analysis.message, analysis.mood);
    }

    // If King is placed in Check (not mate), defending King shouts!
    if (this.chess.inCheck() && !isCheckmate) {
      const kingSq = this.findKingSquare(this.chess.turn());
      if (kingSq) {
        this.emitPieceSpeech(
          kingSq,
          'k',
          'คุ้มกันองค์ราชาเดี๋ยวนี้! คมดาบศัตรูจ่อมาที่มงกุฎข้าแล้ว!',
          'panicked'
        );
      }
    }

    this.isBusy = false;

    if (this.chess.isGameOver()) {
      this.presentGameOver();
      return;
    }

    if (this.opponent !== 'pvp' && this.chess.turn() !== this.humanColor) {
      this.triggerAITurn();
    }
  }

  triggerAITurn() {
    const session = this.gameSessionId;
    this.isBusy = true;
    clearTimeout(this._aiTimer);
    if (this.engineTelemetryEl) {
      const modeLabel = aiClient.getEngineMode() === 'wasm' ? 'Rust Wasm' : 'JS Classic';
      this.engineTelemetryEl.textContent = `กำลังคำนวณ (${modeLabel})...`;
    }
    this._aiTimer = setTimeout(async () => {
      if (session !== this.gameSessionId) return;
      const result = await aiClient.chooseMove(this.chess.fen(), this.opponent);
      if (session !== this.gameSessionId) return;
      const aiMove = result?.move;
      if (!aiMove) {
        this.isBusy = false;
        return;
      }

      if (this.engineTelemetryEl && result?.stats) {
        const { depth, nodes, elapsedMs, nps } = result.stats;
        const tag = result.engineUsed === 'wasm' ? 'Wasm' : result.engineUsed === 'js-fallback' ? 'JS Fallback' : 'JS';
        const npsStr = nps ? ` · ${Math.round(nps / 1000)}k n/s` : '';
        const nodesStr = nodes ? ` · ${nodes.toLocaleString()}n` : '';
        this.engineTelemetryEl.textContent = `${tag} D${depth}${nodesStr} · ${elapsedMs}ms${npsStr}`;
      }

      if (aiMove.captured) {
        const personaLabel =
          this.opponent === 'mcgonagall'
            ? 'ศ.มักกอนนากัล'
            : this.opponent === 'ron'
              ? 'รอน วีสลีย์'
              : 'ชุดหมากเชมัส';
        this.pushDialogue(
          personaLabel,
          aiMove.to.toUpperCase(),
          `${PIECE_THAI_NAMES[aiMove.piece]} บุกโจมตีช่อง ${aiMove.to.toUpperCase()} อย่างไร้ความปรานี!`,
          'fierce'
        );
      }

      await this.executeValidatedMove(aiMove.from, aiMove.to, aiMove.promotion);
    }, 220);
  }

  async runEngineBenchmark() {
    if (!this.btnBenchmark || this.btnBenchmark.disabled) return;
    if (this.chess.isGameOver()) return;

    this.btnBenchmark.disabled = true;
    if (this.engineTelemetryEl) {
      this.engineTelemetryEl.textContent = 'กำลัง Benchmark JS vs Rust Wasm...';
    }

    try {
      const diff = this.opponent === 'pvp' ? 'ron' : this.opponent;
      const res = await aiClient.runBenchmark(this.chess.fen(), diff);
      const jsMs = res?.js?.stats?.elapsedMs ?? 0;
      const wasmStats = res?.wasm?.stats;
      if (wasmStats) {
        const npsK = Math.round((wasmStats.nps || 0) / 1000);
        if (this.engineTelemetryEl) {
          this.engineTelemetryEl.textContent = `JS ${jsMs}ms (D${res.js.stats.depth}) | Wasm ${wasmStats.elapsedMs}ms (D${wasmStats.depth}, ${npsK}k n/s)`;
        }
        this.pushDialogue(
          'Benchmark เอนจิน',
          diff.toUpperCase(),
          `JS Classic: ${jsMs} ms (Depth ${res.js.stats.depth}) vs Rust Wasm: ${wasmStats.elapsedMs} ms (Depth ${wasmStats.depth}, ${wasmStats.nodes.toLocaleString()} nodes, ${npsK}k nodes/sec)`,
          'confident'
        );
      } else if (this.engineTelemetryEl) {
        this.engineTelemetryEl.textContent = `JS ${jsMs}ms · Wasm ไม่พร้อมใช้งาน`;
      }
    } catch (err) {
      if (this.engineTelemetryEl) {
        this.engineTelemetryEl.textContent = `Benchmark ผิดพลาด`;
      }
      console.error('Benchmark failed:', err);
    } finally {
      this.btnBenchmark.disabled = false;
    }
  }

  handleUndo() {
    if (this.chess.history().length === 0) return;
    this.gameSessionId++;
    clearTimeout(this._aiTimer);
    this._aiTimer = null;
    aiClient.cancelPending();
    this.scene3D.cancelAnimations();
    this.isBusy = false;
    this.clearProtest();

    // Undo 2 plies against AI so it returns to human's turn, or 1 ply in PvP
    const pliesToUndo = this.opponent === 'pvp' ? 1 : this.chess.turn() === this.humanColor ? 2 : 1;
    for (let i = 0; i < pliesToUndo; i++) {
      const undone = this.chess.undo();
      if (!undone) break;
      if (undone.captured) {
        const arr = undone.color === 'w' ? this.capturedByWhite : this.capturedByBlack;
        const idx = arr.lastIndexOf(undone.captured);
        if (idx !== -1) arr.splice(idx, 1);
      }
    }

    const hist = this.chess.history({ verbose: true });
    const prev = hist[hist.length - 1];
    this.lastMove = prev ? { from: prev.from, to: prev.to } : null;
    this.selectedSquare = null;
    this.legalMoves = [];

    this.scene3D.syncBoardFromChess(this.chess);
    soundEngine.playStoneSelect();
    this.pushDialogue('คาถาย้อนเวลา', '—', 'เสกประกอบเศษหินกลับคืนสู่ตำแหน่งเดิมแล้วครับท่าน', 'confident');
    this.refreshAllUI();
  }

  findKingSquare(color) {
    const board = this.chess.board();
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === color) {
          return `${files[c]}${8 - r}`;
        }
      }
    }
    return null;
  }

  showBoardBubbleOnly(square, text, mood) {
    this.scene3D.showFloatingSpeech(square, text, mood);
    this.board2D.showSpeechBubble(square, text, mood);
  }

  emitPieceSpeech(square, pieceType, text, mood = 'confident') {
    this.showBoardBubbleOnly(square, text, mood);
    this.pushDialogue(PIECE_THAI_NAMES[pieceType] || 'ตัวหมากศิลา', square.toUpperCase(), text, mood);
  }

  pushDialogue(speaker, squareText, body, mood = 'confident') {
    const item = document.createElement('div');
    item.className = `dialogue-item mood-${mood}`;
    item.innerHTML = `
      <div class="dialogue-speaker">
        <span>${speaker}</span>
        <span class="dialogue-sq">${squareText}</span>
      </div>
      <div class="dialogue-body">${body}</div>
    `;
    this.dialogueFeedEl.prepend(item);

    while (this.dialogueFeedEl.children.length > 18) {
      this.dialogueFeedEl.lastElementChild.remove();
    }
  }

  refreshBoardHighlights() {
    const state = {
      chess: this.chess,
      selectedSquare: this.selectedSquare,
      legalMoves: this.legalMoves,
      lastMove: this.lastMove,
      dangerSquare: this.dangerSquare,
      protestSquare: this.protestState?.protestSq || this.protestState?.from || null,
      roleplaySquare: this.roleplayPieceSquare,
    };
    this.scene3D.updateTileHighlights(state);
    this.board2D.renderState(state);
  }

  refreshAllUI() {
    this.refreshBoardHighlights();

    const turn = this.chess.turn();
    const fullMove = this.chess.moveNumber();
    this.moveCounterEl.textContent = `ตาที่ ${fullMove}`;

    if (this.chess.isCheckmate()) {
      this.turnDotEl.className = 'status-dot dot-check';
      this.turnTextEl.textContent = `รุกฆาต · ฝ่าย${turn === 'w' ? 'ดำ' : 'ขาว'}ชนะ`;
    } else if (this.chess.isDraw()) {
      this.turnDotEl.className = 'status-dot';
      this.turnTextEl.textContent = 'เสมอกัน (Draw)';
    } else if (this.chess.inCheck()) {
      this.turnDotEl.className = 'status-dot dot-check';
      this.turnTextEl.textContent = `รุกคิง! ตาเดินฝ่าย${turn === 'w' ? 'ขาว' : 'ดำ'}`;
    } else {
      this.turnDotEl.className = `status-dot ${turn === 'w' ? 'dot-white' : 'dot-black'}`;
      this.turnTextEl.textContent = `ตาเดินของฝ่าย${turn === 'w' ? 'ขาว' : 'ดำ'}`;
    }

    // Captured trays & material balance
    this.capturedWhiteEl.textContent =
      this.capturedByBlack.length > 0 ? this.capturedByBlack.map((t) => SHORT_NAMES[t]).join(', ') : 'ยังไม่มี';
    this.capturedBlackEl.textContent =
      this.capturedByWhite.length > 0 ? this.capturedByWhite.map((t) => SHORT_NAMES[t]).join(', ') : 'ยังไม่มี';

    const wGain = this.capturedByWhite.reduce((acc, t) => acc + (PIECE_VALUES[t] || 0), 0);
    const bGain = this.capturedByBlack.reduce((acc, t) => acc + (PIECE_VALUES[t] || 0), 0);
    const diffPawns = Math.round((wGain - bGain) / 100);
    this.materialScoreEl.textContent =
      diffPawns === 0 ? 'สมดุล' : diffPawns > 0 ? `ขาวนำ +${diffPawns}` : `ดำนำ +${Math.abs(diffPawns)}`;

    // Move history table
    const sanList = this.chess.history();
    this.moveHistoryEl.innerHTML = '';
    for (let i = 0; i < sanList.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'history-ply-row';
      row.innerHTML = `
        <span class="ply-num">${Math.floor(i / 2) + 1}.</span>
        <span>${sanList[i] || ''}</span>
        <span>${sanList[i + 1] || ''}</span>
      `;
      this.moveHistoryEl.appendChild(row);
    }
    this.moveHistoryEl.scrollTop = this.moveHistoryEl.scrollHeight;
  }

  presentGameOver() {
    if (this.chess.isCheckmate()) {
      const winner = this.chess.turn() === 'w' ? 'กองทัพศิลาดำ' : 'กองทัพศิลาขาว';
      this.gameoverTitleEl.textContent = 'รุกฆาต (Checkmate)';
      this.gameoverDescEl.textContent = `${winner}เป็นฝ่ายมีชัย องค์ราชาฝ่ายพ่ายแพ้ได้ทิ้งดาบใหญ่ลงบนพื้นศิลาตามธรรมเนียมหมากรุกพ่อมดเรียบร้อยแล้วครับท่าน`;
    } else if (this.chess.isStalemate()) {
      this.gameoverTitleEl.textContent = 'อับหมาก (Stalemate)';
      this.gameoverDescEl.textContent = 'ไม่มีตาเดินที่ถูกกติกาเหลืออยู่ และองค์ราชาไม่ได้ถูกรุก ผลการประลองจึงเสมอกันครับ';
    } else {
      this.gameoverTitleEl.textContent = 'ยุติการประลอง (Draw)';
      this.gameoverDescEl.textContent = 'กระดานจบลงด้วยผลเสมอตามกติกาสากลครับท่าน';
    }
    this.gameoverModalEl.classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new HogwartsWizardsChessGame();
});
