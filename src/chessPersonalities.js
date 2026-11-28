import { Chess } from 'chess.js';

export const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

export const PIECE_THAI_NAMES = {
  p: 'เบี้ยทหารศิลา',
  n: 'อัศวินม้าศึก',
  b: 'บิชอปนักบวช',
  r: 'เรือป้อมปราการ',
  q: 'ราชินีเพชฌฆาต',
  k: 'องค์ราชาศิลา',
};

const DIALOGUE_BANK = {
  p: {
    selected: [
      'เบี้ยแถวหน้าพร้อมเดินทัพครับเจ้านาย... แต่อย่าส่งไปตายฟรีก็พอ',
      'ดาบคู่ของข้าลับไว้คมกริบ สั่งการมาได้เลย!',
      'ก้าวทีละช่องอย่างมั่นคง นี่แหละวิถีทหารราบฮอกวอตส์',
    ],
    blunder: [
      'เดี๋ยวก่อนท่าน! เดินไปช่อง {to} ข้าก็โดน {enemy} ฟันร่างหินแหลกฟรีสิครับ!',
      'ใจคอจะส่งเบี้ยตัวน้อยไปสังเวยคมดาบ {enemy} ที่ช่อง {to} จริงๆ รึ!?',
      'ข้าเห็นเงาอาวุธของ {enemy} เล็งช่อง {to} อยู่ชัดๆ คิดใหม่อีกทีเถิดเจ้านาย!',
    ],
    sacrifice_forced: [
      'ก็ได้... เพื่อชัยชนะของกระดานนี้ ข้าขอสละชีพดั่งหมากของรอน วีสลีย์!',
      'เดินก็เดิน! หากหินของข้าต้องแตกกระจาย จงรุกฆาตแทนข้าด้วย!',
    ],
    capture: [
      'ดาบคู่ทะลวงเกราะ! แหลกเป็นผุยผงไปซะ!',
      'อย่าดูถูกเบี้ยทหารราบ! กวาดออกจากกระดานเรียบร้อย!',
    ],
    safe_move: [
      'รุกคืบยึดพื้นที่ตามคำบัญชา!',
      'ช่องนี้ปลอดภัย ข้าตั้งโล่คุมเชิงไว้แล้ว',
    ],
  },
  n: {
    selected: [
      'ม้าศึกหุ้มเกราะพร้อมควบกระโดดข้ามแนวรบแล้วเจ้านาย!',
      'ชี้เป้ามาเลย! ข้าชอบนักเวลากระโจนเข้าตลบหลังศัตรู',
    ],
    blunder: [
      'ช้าก่อน! ขืนควบม้าลงช่อง {to} {enemy} ได้ทุบม้าข้าพังยับเหมือนตอนรอนโดนควีนฟาดแน่!',
      'อัศวินไม่กลัวตาย แต่ไปให้ {enemy} ทุบฟรีที่ {to} นี่มันเสียเชิงยุทธศาสตร์ชัดๆ!',
    ],
    sacrifice_forced: [
      'ยอมสละม้าศึกเพื่อเปิดทางรุกฆาต... เกาะอานแน่นๆ ล่ะ!',
      'ควบฝ่าวงล้อม! ถึงร่างศิลาจะแตกสลายก็ไม่ถอย!',
    ],
    capture: [
      'ควบม้าฟาดทวนเต็มแรง! แตกกระจายไปซะ!',
      'จู่โจมรูปตัว L สำเร็จ! เศษหินกระเด็นพ้นกระดาน!',
    ],
    safe_move: [
      'ควบข้ามหัวพวกมันลงจอดอย่างสง่างาม!',
      'ยึดจุดยุทธศาสตร์เรียบร้อย พร้อมกระโจนตาถัดไป',
    ],
  },
  b: {
    selected: [
      'แนวทะแยงคือเส้นทางแห่งคำพิพากษา สั่งมาได้ตามประสงค์',
      'คฑาศึกของข้ามองทะลุทุกช่องทะแยงมุมแล้ว',
    ],
    blunder: [
      'ช้าก่อนท่าน... ช่อง {to} อยู่ในรัศมีสังหารของ {enemy} เดินไปคือหายนะโดยแท้',
      'ตำราหมากรุกพ่อมดบทใดสอนให้ส่งบิชอปไปให้ {enemy} ทุบเล่นที่ช่อง {to} กันเล่า!?',
    ],
    sacrifice_forced: [
      'หากนี่คือแผนซ้อนกล... ข้าขอน้อมรับชะตากรรมที่ช่องนั้น',
      'ก้าวสู่กับดักตามบัญชา ขอให้การเสียสละนี้ไม่สูญเปล่า',
    ],
    capture: [
      'พิพากษาด้วยคฑาศิลา! จงแตกร้าวเป็นเศษธุลี!',
      'แนวทะแยงนี้เป็นของข้า! กวาดศัตรูพ้นกระดาน!',
    ],
    safe_move: [
      'เคลื่อนพลตามแนวทะแยงอย่างเงียบเชียบ',
      'คุมเส้นทะแยงมุมไว้ในกำมือแล้วครับท่าน',
    ],
  },
  r: {
    selected: [
      'ป้อมปราการศิลาตื่นจากการหลับใหล! เส้นตรงทุกสายข้าจะบดขยี้ให้ราบ!',
      'ค้อนศึกและโล่หินพร้อมทะลวงแนวหน้าแล้ว!',
    ],
    blunder: [
      'หยุดคิดสักนิดเจ้านาย! ส่งเรือป้อมปราการไปให้ {enemy} ตีพังฟรีๆ ที่ช่อง {to} มันคุ้มที่ไหน!',
      'กำแพงหินของข้าแข็งแกร่งก็จริง แต่ไปยืนให้ {enemy} ฟันฟรีที่ {to} ข้าขอประท้วง!',
    ],
    sacrifice_forced: [
      'เดินหน้าชนเต็มกำลัง! ต่อให้ป้อมศิลาพังทลายก็ไม่หวั่น!',
      'รับคำสั่ง! ข้าจะถล่มทางให้แม้ต้องแลกด้วยร่างหินนี้!',
    ],
    capture: [
      'ค้อนศิลาทุบเต็มแรง!! แหลกละเอียดไม่เหลือซาก!',
      'ไม่มีสิ่งใดต้านแรงปะทะของเรือป้อมปราการได้!',
    ],
    safe_move: [
      'เคลื่อนป้อมศิลาสะเทือนเลือนลั่น ยึดแนวเส้นตรง!',
      'ตั้งป้อมสกัดกั้นสมบูรณ์แบบ',
    ],
  },
  q: {
    selected: [
      'ราชินีศิลาพร้อมออกศึก... บอกมาว่าตัวใดจะต้องแหลกสลายรายต่อไป',
      'ทั้งแนวตรงและแนวทะแยง ล้วนอยู่ใต้อำนาจคฑาเหล็กของข้า',
    ],
    blunder: [
      'ท่านเสียสติไปแล้วรึ!? จะส่งราชินีผู้ทรงพลังที่สุดไปให้ {enemy} สังหารที่ช่อง {to} เนี่ยนะ!?',
      'บังอาจนัก! ช่อง {to} มี {enemy} ดักซุ่มอยู่ ข้าไม่ยอมไปพังทลายอย่างไร้ค่าเด็ดขาด!',
    ],
    sacrifice_forced: [
      'สละราชินีรึ... หวังว่าท่านจะมองเห็นรุกฆาตที่เหนือชั้นจริงๆ นะเจ้านาย!',
      'ก็ได้... ข้าจะเดินเข้าสู่เปลวเพลิงตามคำสั่งของท่าน!',
    ],
    capture: [
      'จงแหลกสลายไปต่อหน้าองค์ราชินี!!',
      'กวาดคฑาศึกครั้งเดียว เศษหินปลิวว่อนทั้งห้องโถง!',
    ],
    safe_move: [
      'องค์ราชินีเคลื่อนประทับคุมกระดานแล้ว',
      'แรงกดดันแผ่ซ่านไปทั่วทุกทิศทาง',
    ],
  },
  k: {
    selected: [
      'เดินองค์ราชาอย่างระมัดระวังด้วยเจ้านาย มงกุฎนี้คือชีวิตของทั้งกองทัพ',
      'ก้าวเดียวแต่เดิมพันทั้งกระดาน ดูทางหนีทีไล่ให้ดีล่ะ',
    ],
    blunder: [
      'ไม่ได้เด็ดขาด! ช่องนั้นอยู่ในระยะคมดาบศัตรู กฎหมากรุกไม่อนุญาตให้ราชาเดินไปตาย!',
    ],
    sacrifice_forced: [
      'องค์ราชาก้าวเดินด้วยความระแวดระวังสูงสุด',
    ],
    capture: [
      'ลงดาบใหญ่ด้วยพระหัตถ์องค์ราชาเอง! พินาศไปซะ!',
      'แม้แต่ราชาก็ฟันศัตรูแตกเป็นเสี่ยงๆ ได้เหมือนกัน!',
    ],
    safe_move: [
      'องค์ราชาแปรพระราชฐานสู่จุดปลอดภัย',
      'หลบฉากอย่างสุขุม รักษาแนวป้องกันไว้',
    ],
  },
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getProfitableEnemyTargets(enemyTurnChess, excludeSquare = null) {
  const profitable = new Map();
  const enemyMoves = enemyTurnChess.moves({ verbose: true });

  for (const m of enemyMoves) {
    if (!m.captured || m.to === excludeSquare) continue;
    if (m.captured !== 'q' && m.captured !== 'r') continue;

    const vicVal = PIECE_VALUES[m.captured] || 0;
    const attVal = PIECE_VALUES[m.piece] || 100;

    let isDefended = false;
    try {
      const afterCap = new Chess(enemyTurnChess.fen());
      afterCap.move(m);
      isDefended = afterCap.moves({ verbose: true }).some((rec) => rec.to === m.to);
    } catch {
      isDefended = false;
    }

    if (!isDefended || attVal < vicVal - 50) {
      const existing = profitable.get(m.to);
      if (!existing || attVal < (PIECE_VALUES[existing.piece] || 999)) {
        profitable.set(m.to, m);
      }
    }
  }
  return profitable;
}

/**
 * Evaluates whether moving `from -> to` leaves the moved piece hanging or exposes
 * a friendly Queen/Rook to a discovered attack, generating living-piece emotions.
 */
export function analyzeMoveEmotion(chessInstance, from, to) {
  const movingPiece = chessInstance.get(from);
  const targetPiece = chessInstance.get(to);
  if (!movingPiece) return null;

  // Snapshot pre-existing hanging Q/R squares before this move
  let preHanging = new Map();
  try {
    const parts = chessInstance.fen().split(' ');
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-'; // clear en-passant target when flipping side to inspect threats
    const preThreatSim = new Chess(parts.join(' '));
    preHanging = getProfitableEnemyTargets(preThreatSim, from);
  } catch {
    preHanging = new Map();
  }

  const sim = new Chess(chessInstance.fen());
  let moveResult = null;
  try {
    moveResult = sim.move({ from, to, promotion: 'q' });
  } catch {
    return null;
  }
  if (!moveResult) return null;

  if (sim.isCheckmate()) {
    return {
      riskLevel: 'checkmate',
      mood: 'triumphant',
      isBlunder: false,
      attackerSquare: null,
      message: `${PIECE_THAI_NAMES[movingPiece.type]} (${to.toUpperCase()}): "รุกฆาต!! วางดาบลงเสียเถิดองค์ราชาฝ่ายตรงข้าม!"`,
    };
  }

  // 1. Check enemy replies targeting destination square `to`
  const enemyReplies = sim.moves({ verbose: true }).filter((m) => m.to === to);
  const myVal = PIECE_VALUES[movingPiece.type] || 100;
  const capturedVal = moveResult.captured ? PIECE_VALUES[moveResult.captured] || 100 : 0;

  if (enemyReplies.length > 0) {
    enemyReplies.sort((a, b) => (PIECE_VALUES[a.piece] || 100) - (PIECE_VALUES[b.piece] || 100));
    const cheapestAttacker = enemyReplies[0];
    const attackerVal = PIECE_VALUES[cheapestAttacker.piece] || 100;
    const attackerName = PIECE_THAI_NAMES[cheapestAttacker.piece] || 'ศัตรู';

    // If enemy King captures, chess.js guarantees `to` is undefended
    let isDefended = false;
    if (cheapestAttacker.piece !== 'k') {
      const simAfterCapture = new Chess(sim.fen());
      simAfterCapture.move(cheapestAttacker);
      const recaptures = simAfterCapture.moves({ verbose: true }).filter((m) => m.to === to);
      isDefended = recaptures.length > 0;
    }

    // If our piece is defended AND only attacked by a strictly higher-value enemy piece,
    // it's safe (enemy Queen/Rook will not sacrifice itself for our defended Knight/Pawn)
    const enemyWouldProfit = !isDefended || attackerVal <= myVal + 50;

    if (enemyWouldProfit) {
      const netLossIfCaptured = myVal - capturedVal - (isDefended ? attackerVal * 0.85 : 0);

      if ((!isDefended && myVal > capturedVal) || netLossIfCaptured >= 150) {
        const template = pick(DIALOGUE_BANK[movingPiece.type].blunder);
        const text = template.replace('{to}', to.toUpperCase()).replace('{enemy}', attackerName);
        return {
          riskLevel: 'blunder',
          mood: 'panicked',
          isBlunder: true,
          attackerSquare: cheapestAttacker.from,
          enemyType: cheapestAttacker.piece,
          message: text,
        };
      }

      return {
        riskLevel: 'trade',
        mood: 'tense',
        isBlunder: false,
        attackerSquare: cheapestAttacker.from,
        message: `${PIECE_THAI_NAMES[movingPiece.type]}: "ช่อง ${to.toUpperCase()} เป็นสมรภูมิแลกหมากดุเดือด ข้าพร้อมปะทะกับ${attackerName}!"`,
      };
    }
  }

  // 2. Discovered hanging friendly Queen/Rook check (unless move gives Check!)
  if (!sim.inCheck()) {
    const postHanging = getProfitableEnemyTargets(sim, to);
    for (const [sq, threatMove] of postHanging.entries()) {
      if (!preHanging.has(sq)) {
        const vicType = threatMove.captured;
        const attName = PIECE_THAI_NAMES[threatMove.piece] || 'ศัตรู';
        return {
          riskLevel: 'blunder',
          mood: 'panicked',
          isBlunder: true,
          protestSquareOverride: sq,
          protestPieceType: vicType,
          attackerSquare: threatMove.from,
          message: `${PIECE_THAI_NAMES[vicType]} (${sq.toUpperCase()}): "เดี๋ยวก่อนเจ้านาย! ขยับตัวนั้นออก ${attName}ก็พุ่งมาทุบข้าพังฟรีสิ!"`,
        };
      }
    }
  }

  if (sim.inCheck()) {
    return {
      riskLevel: 'check',
      mood: 'fierce',
      isBlunder: false,
      attackerSquare: null,
      message: `${PIECE_THAI_NAMES[movingPiece.type]}: "รุกองค์ราชา! บีบให้พวกมันจนมุม!"`,
    };
  }

  if (targetPiece || moveResult.captured) {
    return {
      riskLevel: 'lethal_capture',
      mood: 'fierce',
      isBlunder: false,
      attackerSquare: null,
      message: pick(DIALOGUE_BANK[movingPiece.type].capture),
    };
  }

  return {
    riskLevel: 'safe',
    mood: 'confident',
    isBlunder: false,
    attackerSquare: null,
    message: pick(DIALOGUE_BANK[movingPiece.type].safe_move),
  };
}

export function getSelectionLine(pieceType) {
  const bank = DIALOGUE_BANK[pieceType];
  return bank ? pick(bank.selected) : 'พร้อมรับคำบัญชาครับท่าน';
}

export function getForcedSacrificeLine(pieceType) {
  const bank = DIALOGUE_BANK[pieceType];
  return bank ? pick(bank.sacrifice_forced) : 'ข้าจะยอมสละร่างหินเพื่อชัยชนะของท่าน!';
}
