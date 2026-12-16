use shakmaty::{Bitboard, Chess, Color, Position, Role, Square};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Personality {
    Apprentice,
    Ron,
    McGonagall,
}

impl Personality {
    pub fn from_str(s: &str) -> Self {
        match s {
            "apprentice" => Personality::Apprentice,
            "mcgonagall" => Personality::McGonagall,
            _ => Personality::Ron,
        }
    }
}

pub const PIECE_VALUES: [i32; 6] = [
    100,   // Pawn
    320,   // Knight
    330,   // Bishop
    500,   // Rook
    900,   // Queen
    20000, // King
];

#[inline]
pub fn role_value(role: Role) -> i32 {
    match role {
        Role::Pawn => PIECE_VALUES[0],
        Role::Knight => PIECE_VALUES[1],
        Role::Bishop => PIECE_VALUES[2],
        Role::Rook => PIECE_VALUES[3],
        Role::Queen => PIECE_VALUES[4],
        Role::King => PIECE_VALUES[5],
    }
}

// Piece-Square Tables (index 0 = a8, index 63 = h1 from White's perspective)
const PAWN_PST: [i32; 64] = [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    12, 12, 22, 32, 32, 22, 12, 12,
     6,  6, 12, 26, 26, 12,  6,  6,
     0,  0,  4, 22, 22,  4,  0,  0,
     5, -4, -8,  0,  0, -8, -4,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
];

const KNIGHT_PST: [i32; 64] = [
   -50,-40,-30,-30,-30,-30,-40,-50,
   -40,-20,  0,  0,  0,  0,-20,-40,
   -30,  0, 12, 16, 16, 12,  0,-30,
   -30,  6, 16, 22, 22, 16,  6,-30,
   -30,  0, 16, 22, 22, 16,  0,-30,
   -30,  6, 12, 16, 16, 12,  6,-30,
   -40,-20,  0,  5,  5,  0,-20,-40,
   -50,-40,-30,-30,-30,-30,-40,-50,
];

const BISHOP_PST: [i32; 64] = [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  8, 12, 12,  8,  0,-10,
   -10,  6,  6, 12, 12,  6,  6,-10,
   -10,  0, 12, 12, 12, 12,  0,-10,
   -10, 10, 10, 10, 10, 10, 10,-10,
   -10,  6,  0,  0,  0,  0,  6,-10,
   -20,-10,-10,-10,-10,-10,-10,-20,
];

const ROOK_PST: [i32; 64] = [
     0,  0,  0,  0,  0,  0,  0,  0,
     6, 12, 12, 12, 12, 12, 12,  6,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  6,  6,  0,  0,  0,
];

const QUEEN_PST: [i32; 64] = [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  6,  6,  6,  6,  0,-10,
    -5,  0,  6,  6,  6,  6,  0, -5,
     0,  0,  6,  6,  6,  6,  0, -5,
   -10,  6,  6,  6,  6,  6,  0,-10,
   -10,  0,  5,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20,
];

const KING_MG_PST: [i32; 64] = [
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -20,-30,-30,-40,-40,-30,-30,-20,
   -10,-20,-20,-20,-20,-20,-20,-10,
    20, 20,  0,  0,  0,  0, 20, 20,
    20, 30, 10,  0,  0, 10, 30, 20,
];

const KING_EG_PST: [i32; 64] = [
   -50,-40,-30,-20,-20,-30,-40,-50,
   -30,-20,-10,  0,  0,-10,-20,-30,
   -30,-10, 20, 30, 30, 20,-10,-30,
   -30,-10, 30, 40, 40, 30,-10,-30,
   -30,-10, 30, 40, 40, 30,-10,-30,
   -30,-10, 20, 30, 30, 20,-10,-30,
   -30,-30,  0,  0,  0,  0,-30,-30,
   -50,-30,-30,-30,-30,-30,-30,-50,
];

#[inline]
fn pst_index(sq: Square, color: Color) -> usize {
    let file = usize::from(sq.file());
    let rank = usize::from(sq.rank());
    match color {
        Color::White => (7 - rank) * 8 + file,
        Color::Black => rank * 8 + file,
    }
}

#[inline]
fn eval_role_bb(bb: Bitboard, role: Role, color: Color, is_endgame: bool, pst_scale_pct: i32) -> i32 {
    let mut sum = 0;
    let base = role_value(role);
    let table = match role {
        Role::Pawn => &PAWN_PST,
        Role::Knight => &KNIGHT_PST,
        Role::Bishop => &BISHOP_PST,
        Role::Rook => &ROOK_PST,
        Role::Queen => &QUEEN_PST,
        Role::King => {
            if is_endgame {
                &KING_EG_PST
            } else {
                &KING_MG_PST
            }
        }
    };
    for sq in bb {
        let pos_val = (table[pst_index(sq, color)] * pst_scale_pct) / 100;
        sum += base + pos_val;
    }
    sum
}

/// Evaluates board from the perspective of `pos.turn()` (positive = good for side to move).
pub fn evaluate(pos: &Chess, personality: Personality) -> i32 {
    let board = pos.board();

    let non_king_material =
        (board.queens().count() as i32) * 900
        + (board.rooks().count() as i32) * 500
        + (board.bishops().count() as i32) * 330
        + (board.knights().count() as i32) * 320;
    let is_endgame = board.queens().is_empty() || non_king_material <= 2600;

    let pst_scale = match personality {
        Personality::Apprentice => 65,
        Personality::Ron => 112,
        Personality::McGonagall => 100,
    };

    let mut white_score = 0;
    let mut black_score = 0;

    let white_occ = board.white();
    let black_occ = board.black();

    for role in [Role::Pawn, Role::Knight, Role::Bishop, Role::Rook, Role::Queen, Role::King] {
        let role_bb = board.by_role(role);
        white_score += eval_role_bb(role_bb & white_occ, role, Color::White, is_endgame, pst_scale);
        black_score += eval_role_bb(role_bb & black_occ, role, Color::Black, is_endgame, pst_scale);
    }

    // Personality-specific positional traits
    match personality {
        Personality::Apprentice => {}
        Personality::Ron => {
            // Ron favors knights and active forward momentum
            white_score += (board.knights() & white_occ).count() as i32 * 16;
            black_score += (board.knights() & black_occ).count() as i32 * 16;
        }
        Personality::McGonagall => {
            // Bishop pair bonus
            if (board.bishops() & white_occ).count() >= 2 {
                white_score += 35;
            }
            if (board.bishops() & black_occ).count() >= 2 {
                black_score += 35;
            }
            // Doubled pawn penalty & middlegame king safety pawn shield
            let w_pawns = board.pawns() & white_occ;
            let b_pawns = board.pawns() & black_occ;
            for file_idx in 0..8 {
                let file_mask = Bitboard::from_file(shakmaty::File::new(file_idx));
                let wc = (w_pawns & file_mask).count() as i32;
                let bc = (b_pawns & file_mask).count() as i32;
                if wc > 1 {
                    white_score -= (wc - 1) * 14;
                }
                if bc > 1 {
                    black_score -= (bc - 1) * 14;
                }
            }
            if !is_endgame {
                if let Some(wk) = board.king_of(Color::White) {
                    if usize::from(wk.rank()) == 0 && (usize::from(wk.file()) <= 2 || usize::from(wk.file()) >= 5) {
                        let shield_rank = Bitboard::from_rank(shakmaty::Rank::Second);
                        let shield = (w_pawns & shield_rank).count() as i32;
                        white_score += shield.min(3) * 10;
                    }
                }
                if let Some(bk) = board.king_of(Color::Black) {
                    if usize::from(bk.rank()) == 7 && (usize::from(bk.file()) <= 2 || usize::from(bk.file()) >= 5) {
                        let shield_rank = Bitboard::from_rank(shakmaty::Rank::Seventh);
                        let shield = (b_pawns & shield_rank).count() as i32;
                        black_score += shield.min(3) * 10;
                    }
                }
            }
        }
    }

    let raw = white_score - black_score;
    match pos.turn() {
        Color::White => raw,
        Color::Black => -raw,
    }
}
