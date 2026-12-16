mod eval;
mod search;

use crate::eval::Personality;
use crate::search::Searcher;
use serde::Serialize;
use shakmaty::fen::Fen;
use shakmaty::{CastlingMode, Chess, Color, Move, Position, Role, Square};
use wasm_bindgen::prelude::*;

#[derive(Serialize)]
struct MoveResultJson {
    from: String,
    to: String,
    promotion: Option<String>,
    piece: String,
    captured: Option<String>,
    score: i32,
    depth: u32,
    nodes: u64,
    elapsed_ms: f64,
    nps: u64,
}

fn role_to_code(role: Role) -> &'static str {
    match role {
        Role::Pawn => "p",
        Role::Knight => "n",
        Role::Bishop => "b",
        Role::Rook => "r",
        Role::Queen => "q",
        Role::King => "k",
    }
}

fn move_to_chessjs_coords(m: &Move, turn: Color) -> (String, String, Option<String>) {
    match m {
        Move::Normal {
            from,
            to,
            promotion,
            ..
        } => (
            from.to_string(),
            to.to_string(),
            promotion.map(|r| role_to_code(r).to_string()),
        ),
        Move::EnPassant { from, to } => (from.to_string(), to.to_string(), None),
        Move::Castle { king, rook } => {
            let king_to = match (turn, rook.file() > king.file()) {
                (Color::White, true) => Square::G1,
                (Color::White, false) => Square::C1,
                (Color::Black, true) => Square::G8,
                (Color::Black, false) => Square::C8,
            };
            (king.to_string(), king_to.to_string(), None)
        }
        Move::Put { to, .. } => (to.to_string(), to.to_string(), None),
    }
}

pub fn search_fen_internal(
    fen_str: &str,
    difficulty: &str,
    time_limit_ms: f64,
    seed: u64,
) -> Result<String, String> {
    let parsed: Fen = fen_str.parse().map_err(|e| format!("Invalid FEN: {e}"))?;
    let pos: Chess = parsed
        .into_position(CastlingMode::Standard)
        .map_err(|e| format!("Invalid position: {e}"))?;

    let personality = Personality::from_str(difficulty);
    let (default_depth, default_ms) = match personality {
        Personality::Apprentice => (2, 80.0),
        Personality::Ron => (5, 350.0),
        Personality::McGonagall => (7, 850.0),
    };
    let budget_ms = if time_limit_ms > 0.0 {
        time_limit_ms
    } else {
        default_ms
    };

    let mut searcher = Searcher::new(personality);
    let stats = searcher.search(&pos, default_depth, budget_ms, seed);

    let Some(m) = stats.best_move else {
        return Ok("null".to_string());
    };

    let (from, to, promotion) = move_to_chessjs_coords(&m, pos.turn());
    let captured = if m.is_en_passant() {
        Some("p".to_string())
    } else {
        m.capture().map(|r| role_to_code(r).to_string())
    };
    let nps = if stats.elapsed_ms > 0.0 {
        ((stats.nodes as f64 / stats.elapsed_ms) * 1000.0) as u64
    } else {
        stats.nodes
    };

    let out = MoveResultJson {
        from,
        to,
        promotion,
        piece: role_to_code(m.role()).to_string(),
        captured,
        score: stats.score,
        depth: stats.depth,
        nodes: stats.nodes,
        elapsed_ms: (stats.elapsed_ms * 100.0).round() / 100.0,
        nps,
    };

    serde_json::to_string(&out).map_err(|e| format!("Serialize error: {e}"))
}

#[wasm_bindgen]
pub fn choose_wizard_move_wasm(
    fen: &str,
    difficulty: &str,
    time_limit_ms: f64,
    seed: u32,
) -> Result<String, JsValue> {
    search_fen_internal(fen, difficulty, time_limit_ms, seed as u64)
        .map_err(|e| JsValue::from_str(&e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_mate_in_one() {
        // White Queen on h5 + Bishop on c4 -> Qxf7#
        let fen = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";
        let res = search_fen_internal(fen, "mcgonagall", 500.0, 1).unwrap();
        assert!(res.contains("\"from\":\"h5\"") && res.contains("\"to\":\"f7\""), "got {res}");
    }

    #[test]
    fn handles_castling_coordinates() {
        // White can castle kingside cleanly
        let fen = "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
        let pos: Chess = fen.parse::<Fen>().unwrap().into_position(CastlingMode::Standard).unwrap();
        let castle = pos
            .legal_moves()
            .into_iter()
            .find(|m| m.is_castle())
            .expect("castling should be legal");
        let (from, to, _) = move_to_chessjs_coords(&castle, Color::White);
        assert_eq!(from, "e1");
        assert_eq!(to, "g1");
    }

    #[test]
    fn all_three_personalities_return_legal_opening_moves() {
        let fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
        for diff in ["apprentice", "ron", "mcgonagall"] {
            let res = search_fen_internal(fen, diff, 120.0, 42).unwrap();
            assert!(res.contains("\"from\"") && res.contains("\"to\""), "{diff} failed: {res}");
        }
    }
}
