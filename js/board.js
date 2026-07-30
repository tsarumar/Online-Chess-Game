"use strict";

/*
 * The board holds the 8x8 grid and answers questions about it. It knows how to
 * apply a move to itself, but it does not know whose turn it is or whether a
 * move is legal. That is Game's job.
 *
 * Coordinates are row 0-7 top to bottom, col 0-7 left to right.
 * Row 0 is rank 8 (black's back rank), row 7 is rank 1 (white's back rank).
 */

class Board {
    constructor(empty = false) {
        this.grid = [];
        for (let r = 0; r < 8; r++) {
            this.grid.push(new Array(8).fill(null));
        }
        // Square a pawn may capture onto by en passant, or null.
        this.enPassantTarget = null;

        if (!empty) {
            this.setUpStartingPosition();
        }
    }

    setUpStartingPosition() {
        const backRank = [Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook];

        for (let c = 0; c < 8; c++) {
            this.grid[0][c] = new backRank[c]("black");
            this.grid[1][c] = new Pawn("black");
            this.grid[6][c] = new Pawn("white");
            this.grid[7][c] = new backRank[c]("white");
        }
    }

    // --- basic access -----------------------------------------------------

    inBounds(row, col) {
        return row >= 0 && row < 8 && col >= 0 && col < 8;
    }

    get(row, col) {
        if (!this.inBounds(row, col)) return null;
        return this.grid[row][col];
    }

    set(row, col, piece) {
        this.grid[row][col] = piece;
    }

    // Every piece of one colour, with its position.
    piecesOf(color) {
        const found = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = this.grid[r][c];
                if (piece !== null && piece.color === color) {
                    found.push({ piece: piece, row: r, col: c });
                }
            }
        }
        return found;
    }

    findKing(color) {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = this.grid[r][c];
                if (piece !== null && piece.color === color && piece.type === "king") {
                    return { row: r, col: c };
                }
            }
        }
        return null;    // only happens in test positions with no king
    }

    // --- attacks and check ------------------------------------------------

    /*
     * Is the given square attacked by any piece of the given colour?
     * Uses getAttacks rather than getMoves so pawns are handled correctly.
     */
    isSquareAttacked(row, col, byColor) {
        for (const { piece, row: r, col: c } of this.piecesOf(byColor)) {
            for (const attack of piece.getAttacks(this, r, c)) {
                if (attack.row === row && attack.col === col) {
                    return true;
                }
            }
        }
        return false;
    }

    isInCheck(color) {
        const king = this.findKing(color);
        if (king === null) return false;
        const enemy = color === "white" ? "black" : "white";
        return this.isSquareAttacked(king.row, king.col, enemy);
    }

    // --- applying moves ---------------------------------------------------

    /*
     * Apply a move object to this board. Assumes the move is legal.
     * Returns the captured piece, or null. Also updates the en passant target.
     */
    applyMove(move) {
        const piece = this.get(move.from.row, move.from.col);
        let captured = this.get(move.to.row, move.to.col);

        // En passant removes a pawn that is not on the destination square.
        if (move.enPassant) {
            const capturedRow = move.from.row;      // same rank the moving pawn was on
            captured = this.get(capturedRow, move.to.col);
            this.set(capturedRow, move.to.col, null);
        }

        this.set(move.from.row, move.from.col, null);
        this.set(move.to.row, move.to.col, piece);
        piece.hasMoved = true;

        // Castling moves the rook too. The king has already been placed above.
        if (move.castle) {
            const row = move.from.row;
            if (move.castle === "kingside") {
                const rook = this.get(row, 7);
                this.set(row, 7, null);
                this.set(row, 5, rook);
                if (rook) rook.hasMoved = true;
            } else {
                const rook = this.get(row, 0);
                this.set(row, 0, null);
                this.set(row, 3, rook);
                if (rook) rook.hasMoved = true;
            }
        }

        // Promotion swaps the pawn for the chosen piece.
        if (move.promotion) {
            const classes = { queen: Queen, rook: Rook, bishop: Bishop, knight: Knight };
            const PieceClass = classes[move.promotion] || Queen;
            const promoted = new PieceClass(piece.color);
            promoted.hasMoved = true;
            this.set(move.to.row, move.to.col, promoted);
        }

        // A double pawn step opens an en passant square for one move only.
        if (move.doubleStep) {
            this.enPassantTarget = {
                row: (move.from.row + move.to.row) / 2,
                col: move.from.col,
            };
        } else {
            this.enPassantTarget = null;
        }

        return captured;
    }

    /*
     * A deep copy. Used to test "what would happen if I played this move"
     * without touching the real board.
     */
    clone() {
        const copy = new Board(true);
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = this.grid[r][c];
                copy.grid[r][c] = piece === null ? null : piece.clone();
            }
        }
        copy.enPassantTarget = this.enPassantTarget
            ? { row: this.enPassantTarget.row, col: this.enPassantTarget.col }
            : null;
        return copy;
    }
}
