use crate::eval::{evaluate, role_value, Personality};
use shakmaty::zobrist::{Zobrist64, ZobristHash};
use shakmaty::{Chess, EnPassantMode, Move, Outcome, Position, Role};

const INF: i32 = 1_000_000;
const MATE_SCORE: i32 = 900_000;
const TT_SIZE: usize = 1 << 16; // 65,536 entries (~1.5 MB)
const MAX_PLY: usize = 64;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Bound {
    Exact,
    Lower,
    Upper,
}

#[derive(Clone, Copy)]
struct TTEntry {
    key: u64,
    depth: i8,
    score: i32,
    bound: Bound,
    best_move_packed: u16,
}

impl Default for TTEntry {
    fn default() -> Self {
        Self {
            key: 0,
            depth: -1,
            score: 0,
            bound: Bound::Exact,
            best_move_packed: 0,
        }
    }
}

#[inline]
fn pack_move(m: &Move) -> u16 {
    let from = m.from().map(u16::from).unwrap_or(0) & 0x3F;
    let to = u16::from(m.to()) & 0x3F;
    let promo = match m.promotion() {
        Some(Role::Queen) => 1,
        Some(Role::Rook) => 2,
        Some(Role::Bishop) => 3,
        Some(Role::Knight) => 4,
        _ => 0,
    };
    from | (to << 6) | (promo << 12)
}

#[inline]
fn now_ms() -> f64 {
    #[cfg(target_arch = "wasm32")]
    {
        js_sys::Date::now()
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        use std::time::{SystemTime, UNIX_EPOCH};
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs_f64() * 1000.0)
            .unwrap_or(0.0)
    }
}

pub struct SearchStats {
    pub best_move: Option<Move>,
    pub score: i32,
    pub depth: u32,
    pub nodes: u64,
    pub elapsed_ms: f64,
}

pub struct Searcher {
    tt: Vec<TTEntry>,
    killers: [[u16; 2]; MAX_PLY],
    history: [[i32; 64]; 64],
    nodes: u64,
    start_ms: f64,
    deadline_ms: f64,
    stopped: bool,
    personality: Personality,
}

impl Searcher {
    pub fn new(personality: Personality) -> Self {
        Self {
            tt: vec![TTEntry::default(); TT_SIZE],
            killers: [[0; 2]; MAX_PLY],
            history: [[0; 64]; 64],
            nodes: 0,
            start_ms: 0.0,
            deadline_ms: 0.0,
            stopped: false,
            personality,
        }
    }

    #[inline]
    fn check_time(&mut self) {
        if (self.nodes & 2047) == 0 && now_ms() >= self.deadline_ms {
            self.stopped = true;
        }
    }

    #[inline]
    fn score_to_tt(score: i32, ply: usize) -> i32 {
        if score > MATE_SCORE - 1000 {
            score + ply as i32
        } else if score < -MATE_SCORE + 1000 {
            score - ply as i32
        } else {
            score
        }
    }

    #[inline]
    fn score_from_tt(score: i32, ply: usize) -> i32 {
        if score > MATE_SCORE - 1000 {
            score - ply as i32
        } else if score < -MATE_SCORE + 1000 {
            score + ply as i32
        } else {
            score
        }
    }

    fn order_moves(&self, moves: &mut Vec<Move>, tt_packed: u16, ply: usize) {
        let k1 = if ply < MAX_PLY { self.killers[ply][0] } else { 0 };
        let k2 = if ply < MAX_PLY { self.killers[ply][1] } else { 0 };

        moves.sort_by_cached_key(|m| {
            let packed = pack_move(m);
            if packed == tt_packed && tt_packed != 0 {
                return i32::MIN;
            }
            let mut key = 0;
            if let Some(cap) = m.capture() {
                key -= 1_000_000 + role_value(cap) * 16 - role_value(m.role());
            } else if m.is_en_passant() {
                key -= 1_000_000 + 100 * 16 - 100;
            } else if packed == k1 && k1 != 0 {
                key -= 800_000;
            } else if packed == k2 && k2 != 0 {
                key -= 700_000;
            } else if let Some(from) = m.from() {
                key -= self.history[usize::from(from)][usize::from(m.to())].min(500_000);
            }
            if let Some(promo) = m.promotion() {
                key -= 900_000 + role_value(promo);
            }
            key
        });
    }

    fn quiescence(&mut self, pos: &Chess, mut alpha: i32, beta: i32, ply: usize) -> i32 {
        self.nodes += 1;
        self.check_time();
        if self.stopped {
            return 0;
        }

        if let Some(outcome) = pos.outcome() {
            return match outcome {
                Outcome::Decisive { .. } => -MATE_SCORE + ply as i32,
                Outcome::Draw => 0,
            };
        }

        let stand_pat = evaluate(pos, self.personality);
        if stand_pat >= beta {
            return beta;
        }
        if stand_pat > alpha {
            alpha = stand_pat;
        }
        if ply >= MAX_PLY - 1 {
            return stand_pat;
        }

        let mut captures: Vec<Move> = pos
            .legal_moves()
            .into_iter()
            .filter(|m| m.is_capture() || m.promotion().is_some())
            .collect();

        if captures.is_empty() {
            return alpha;
        }

        self.order_moves(&mut captures, 0, ply);

        for m in captures {
            let mut next = pos.clone();
            next.play_unchecked(&m);
            let score = -self.quiescence(&next, -beta, -alpha, ply + 1);
            if self.stopped {
                return 0;
            }
            if score >= beta {
                return beta;
            }
            if score > alpha {
                alpha = score;
            }
        }
        alpha
    }

    fn negamax(&mut self, pos: &Chess, mut depth: i32, mut alpha: i32, beta: i32, ply: usize) -> i32 {
        self.nodes += 1;
        self.check_time();
        if self.stopped {
            return 0;
        }

        if let Some(outcome) = pos.outcome() {
            return match outcome {
                Outcome::Decisive { .. } => -MATE_SCORE + ply as i32,
                Outcome::Draw => 0,
            };
        }

        if pos.is_check() && depth == 0 {
            depth = 1;
        }

        if depth <= 0 || ply >= MAX_PLY - 1 {
            return self.quiescence(pos, alpha, beta, ply);
        }

        let key = pos.zobrist_hash::<Zobrist64>(EnPassantMode::Legal).0;
        let tt_idx = (key as usize) & (TT_SIZE - 1);
        let tt_entry = self.tt[tt_idx];
        let mut tt_move = 0u16;

        if tt_entry.key == key && tt_entry.depth >= depth as i8 {
            tt_move = tt_entry.best_move_packed;
            let tt_score = Self::score_from_tt(tt_entry.score, ply);
            match tt_entry.bound {
                Bound::Exact => return tt_score,
                Bound::Lower if tt_score >= beta => return tt_score,
                Bound::Upper if tt_score <= alpha => return tt_score,
                _ => {}
            }
        } else if tt_entry.key == key {
            tt_move = tt_entry.best_move_packed;
        }

        let mut moves: Vec<Move> = pos.legal_moves().into_iter().collect();
        if moves.is_empty() {
            return if pos.is_check() { -MATE_SCORE + ply as i32 } else { 0 };
        }

        self.order_moves(&mut moves, tt_move, ply);

        let orig_alpha = alpha;
        let mut best_score = -INF;
        let mut best_packed = pack_move(&moves[0]);

        for m in moves {
            let mut next = pos.clone();
            next.play_unchecked(&m);
            let score = -self.negamax(&next, depth - 1, -beta, -alpha, ply + 1);
            if self.stopped {
                return 0;
            }

            if score > best_score {
                best_score = score;
                best_packed = pack_move(&m);
            }
            if score > alpha {
                alpha = score;
            }
            if alpha >= beta {
                if !m.is_capture() && ply < MAX_PLY {
                    let packed = pack_move(&m);
                    if self.killers[ply][0] != packed {
                        self.killers[ply][1] = self.killers[ply][0];
                        self.killers[ply][0] = packed;
                    }
                    if let Some(from) = m.from() {
                        let bonus = depth * depth;
                        let entry = &mut self.history[usize::from(from)][usize::from(m.to())];
                        *entry = (*entry + bonus).min(450_000);
                    }
                }
                break;
            }
        }

        let bound = if best_score <= orig_alpha {
            Bound::Upper
        } else if best_score >= beta {
            Bound::Lower
        } else {
            Bound::Exact
        };

        self.tt[tt_idx] = TTEntry {
            key,
            depth: depth as i8,
            score: Self::score_to_tt(best_score, ply),
            bound,
            best_move_packed: best_packed,
        };

        best_score
    }

    pub fn search(&mut self, pos: &Chess, max_depth: u32, time_limit_ms: f64, seed: u64) -> SearchStats {
        self.nodes = 0;
        self.stopped = false;
        self.start_ms = now_ms();
        self.deadline_ms = self.start_ms + time_limit_ms.max(15.0);

        let mut root_moves: Vec<Move> = pos.legal_moves().into_iter().collect();
        if root_moves.is_empty() {
            return SearchStats {
                best_move: None,
                score: 0,
                depth: 0,
                nodes: 0,
                elapsed_ms: 0.0,
            };
        }

        // Apprentice plays playfully with occasional suboptimal pick from top ordered moves
        if self.personality == Personality::Apprentice && root_moves.len() > 1 && (seed % 100) < 35 {
            self.order_moves(&mut root_moves, 0, 0);
            let pick_idx = ((seed >> 8) as usize) % root_moves.len().min(4);
            let chosen = root_moves[pick_idx].clone();
            return SearchStats {
                best_move: Some(chosen),
                score: evaluate(pos, self.personality),
                depth: 1,
                nodes: root_moves.len() as u64,
                elapsed_ms: (now_ms() - self.start_ms).max(0.1),
            };
        }

        let mut best_move = root_moves[0].clone();
        let mut best_score = 0;
        let mut completed_depth = 0;

        for depth in 1..=max_depth.max(1) {
            let tt_key = pos.zobrist_hash::<Zobrist64>(EnPassantMode::Legal).0;
            let tt_best = self.tt[(tt_key as usize) & (TT_SIZE - 1)].best_move_packed;
            self.order_moves(&mut root_moves, tt_best, 0);

            let mut iter_best_move = root_moves[0].clone();
            let mut iter_best_score = -INF;
            let mut alpha = -INF;
            let beta = INF;

            for (idx, m) in root_moves.iter().enumerate() {
                let mut next = pos.clone();
                next.play_unchecked(m);
                let mut score = -self.negamax(&next, depth as i32 - 1, -beta, -alpha, 1);

                if self.stopped && depth > 1 {
                    break;
                }

                // Subtle variety for Ron so openings aren't 100% deterministic
                if self.personality == Personality::Ron && depth <= 4 {
                    let jitter = (((seed.wrapping_add(idx as u64 * 131)) % 11) as i32) - 5;
                    score += jitter;
                }

                if score > iter_best_score {
                    iter_best_score = score;
                    iter_best_move = m.clone();
                }
                if score > alpha {
                    alpha = score;
                }
            }

            if self.stopped && depth > 1 {
                break;
            }

            best_move = iter_best_move;
            best_score = iter_best_score;
            completed_depth = depth;

            if best_score.abs() >= MATE_SCORE - 1000 {
                break;
            }
            if now_ms() - self.start_ms >= time_limit_ms * 0.55 {
                break;
            }
        }

        SearchStats {
            best_move: Some(best_move),
            score: best_score,
            depth: completed_depth.max(1),
            nodes: self.nodes.max(1),
            elapsed_ms: (now_ms() - self.start_ms).max(0.1),
        }
    }
}
