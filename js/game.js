"use strict";

/*
 * Game owns the rules. It knows whose turn it is, which moves are actually
 * legal (as opposed to merely following the movement pattern), and when the
 * game is over. It also keeps the move history and the captured pieces.
 */

class Game {
    constructor() {
        this.reset();
    }

    reset() {
        this.board = new Board();
        this.turn = "white";
        this.history = [];          // move objects, in order
        this.captured = { white: [], black: [] };   // pieces each side has taken
        this.status = "playing";    // playing | check | checkmate | stalemate
        this.winner = null;
    }

    get opponent() {
        return this.turn === "white" ? "black" : "white";
    }

    // --- legal move generation --------------------------------------------

    /*
     * All legal moves for the piece on a square. Starts from the piece's own
     * movement rules, adds castling for a king, then throws away anything that
     * would leave that player's king in check.
     */
    getLegalMoves(row, col) {
        const piece = this.board.get(row, col);
        if (piece === null || piece.color !== this.turn) return [];

        const candidates = piece.getMoves(this.board, row, col);

        if (piece.type === "king") {
            candidates.push(...this.getCastlingMoves(piece, row, col));
        }

        const legal = [];
        for (const candidate of candidates) {
            const move = {
                from: { row: row, col: col },
                to: { row: candidate.row, col: candidate.col },
                enPassant: candidate.enPassant || false,
                doubleStep: candidate.doubleStep || false,
                castle: candidate.castle || null,
            };

            // Promotion is decided by the player, so default to queen here and
            // let the caller override it before the move is actually made.
            if (piece.type === "pawn" && candidate.row === piece.promotionRow) {
                move.promotion = "queen";
            }

            if (!this.leavesKingInCheck(move)) {
                legal.push(move);
            }
        }
        return legal;
    }

    /*
     * Castling is legal when: neither king nor rook has moved, the squares
     * between them are empty, the king is not currently in check, and the king
     * does not pass through or land on an attacked square.
     */
    getCastlingMoves(king, row, col) {
        const moves = [];
        if (king.hasMoved) return moves;
        if (this.board.isInCheck(king.color)) return moves;

        const enemy = king.color === "white" ? "black" : "white";

        // Kingside: rook on h-file (col 7), king travels e -> g.
        const kingsideRook = this.board.get(row, 7);
        if (kingsideRook !== null && kingsideRook.type === "rook" &&
            kingsideRook.color === king.color && !kingsideRook.hasMoved &&
            this.board.get(row, 5) === null && this.board.get(row, 6) === null &&
            !this.board.isSquareAttacked(row, 5, enemy) &&
            !this.board.isSquareAttacked(row, 6, enemy)) {
            moves.push({ row: row, col: 6, castle: "kingside" });
        }

        // Queenside: rook on a-file (col 0), king travels e -> c.
        // Square b (col 1) must be empty but may be attacked, since the king
        // never steps on it.
        const queensideRook = this.board.get(row, 0);
        if (queensideRook !== null && queensideRook.type === "rook" &&
            queensideRook.color === king.color && !queensideRook.hasMoved &&
            this.board.get(row, 1) === null && this.board.get(row, 2) === null &&
            this.board.get(row, 3) === null &&
            !this.board.isSquareAttacked(row, 3, enemy) &&
            !this.board.isSquareAttacked(row, 2, enemy)) {
            moves.push({ row: row, col: 2, castle: "queenside" });
        }

        return moves;
    }

    // Play the move on a copy and see whether our own king ends up attacked.
    leavesKingInCheck(move) {
        const test = this.board.clone();
        test.applyMove(move);
        return test.isInCheck(this.turn);
    }

    // Every legal move for the side to move. Used for checkmate detection.
    getAllLegalMoves(color = this.turn) {
        const saved = this.turn;
        this.turn = color;
        const all = [];
        for (const { row, col } of this.board.piecesOf(color)) {
            all.push(...this.getLegalMoves(row, col));
        }
        this.turn = saved;
        return all;
    }

    // --- making a move ----------------------------------------------------

    /*
     * Play a move. Returns the move object that was played, or null if it was
     * not legal. `promotion` lets the caller pick something other than a queen.
     */
    makeMove(from, to, promotion = null) {
        if (this.status === "checkmate" || this.status === "stalemate") return null;

        const legal = this.getLegalMoves(from.row, from.col);
        const move = legal.find(m => m.to.row === to.row && m.to.col === to.col);
        if (!move) return null;

        if (move.promotion && promotion) {
            move.promotion = promotion;
        }

        const piece = this.board.get(from.row, from.col);
        move.piece = piece;
        move.pieceType = piece.type;
        move.color = piece.color;

        const captured = this.board.applyMove(move);
        if (captured !== null) {
            move.captured = captured;
            this.captured[piece.color].push(captured);
        }

        this.turn = this.opponent;
        this.updateStatus();

        move.notation = this.describeMove(move);
        this.history.push(move);
        return move;
    }

    /*
     * Work out where the game stands after a move: check, checkmate,
     * stalemate, or nothing special.
     */
    updateStatus() {
        const inCheck = this.board.isInCheck(this.turn);
        const hasMoves = this.getAllLegalMoves(this.turn).length > 0;

        if (inCheck && !hasMoves) {
            this.status = "checkmate";
            this.winner = this.turn === "white" ? "black" : "white";
        } else if (!inCheck && !hasMoves) {
            this.status = "stalemate";
            this.winner = null;
        } else if (inCheck) {
            this.status = "check";
            this.winner = null;
        } else {
            this.status = "playing";
            this.winner = null;
        }
    }

    // --- notation ---------------------------------------------------------

    static squareName(row, col) {
        return "abcdefgh"[col] + (8 - row);
    }

    /*
     * Short algebraic notation, close enough for a move list. Castling is
     * O-O / O-O-O, captures use x, check adds + and checkmate adds #.
     */
    describeMove(move) {
        if (move.castle === "kingside") return this.withCheckMark("O-O");
        if (move.castle === "queenside") return this.withCheckMark("O-O-O");

        const to = Game.squareName(move.to.row, move.to.col);
        const isCapture = move.captured !== undefined || move.enPassant;
        let text;

        if (move.pieceType === "pawn") {
            const fromFile = "abcdefgh"[move.from.col];
            text = isCapture ? fromFile + "x" + to : to;
            if (move.promotion) {
                const letters = { queen: "Q", rook: "R", bishop: "B", knight: "N" };
                text += "=" + letters[move.promotion];
            }
        } else {
            text = move.piece.letter + (isCapture ? "x" : "") + to;
        }

        return this.withCheckMark(text);
    }

    withCheckMark(text) {
        if (this.status === "checkmate") return text + "#";
        if (this.status === "check") return text + "+";
        return text;
    }

    // --- readable state for the UI ----------------------------------------

    get statusText() {
        const side = this.turn === "white" ? "White" : "Black";
        switch (this.status) {
            case "checkmate":
                return "Checkmate. " + (this.winner === "white" ? "White" : "Black") + " wins.";
            case "stalemate":
                return "Stalemate. The game is a draw.";
            case "check":
                return side + " to move, in check.";
            default:
                return side + " to move.";
        }
    }

    get isOver() {
        return this.status === "checkmate" || this.status === "stalemate";
    }
}
