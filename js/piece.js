"use strict";

/*
 * One class per piece type. Every piece knows how it moves and nothing else.
 * The moves returned here are "pseudo-legal": they follow the movement rules
 * but ignore whether they would leave the player's own king in check. Game
 * filters those out later.
 */

class Piece {
    constructor(color) {
        this.color = color;          // "white" or "black"
        this.hasMoved = false;
    }

    get isWhite() {
        return this.color === "white";
    }

    // Every subclass sets these.
    get type() {
        return "piece";
    }

    get symbol() {
        return "?";
    }

    // Letter used in move notation. Pawns have none.
    get letter() {
        return "";
    }

    getMoves(board, row, col) {
        return [];
    }

    /*
     * Squares this piece attacks. For most pieces this is the same as where it
     * can move, but pawns are the exception: they move forward and capture
     * diagonally, so their forward square is not an attack. Used for check
     * detection and for castling through squares.
     */
    getAttacks(board, row, col) {
        return this.getMoves(board, row, col);
    }

    // Shared helper for the pieces that slide along a line until blocked.
    slide(board, row, col, directions) {
        const moves = [];
        for (const [dr, dc] of directions) {
            let r = row + dr;
            let c = col + dc;
            while (board.inBounds(r, c)) {
                const target = board.get(r, c);
                if (target === null) {
                    moves.push({ row: r, col: c });
                } else {
                    if (target.color !== this.color) {
                        moves.push({ row: r, col: c });
                    }
                    break;               // blocked either way
                }
                r += dr;
                c += dc;
            }
        }
        return moves;
    }

    // Shared helper for pieces that jump to a fixed set of squares.
    step(board, row, col, offsets) {
        const moves = [];
        for (const [dr, dc] of offsets) {
            const r = row + dr;
            const c = col + dc;
            if (!board.inBounds(r, c)) continue;
            const target = board.get(r, c);
            if (target === null || target.color !== this.color) {
                moves.push({ row: r, col: c });
            }
        }
        return moves;
    }

    clone() {
        const copy = new this.constructor(this.color);
        copy.hasMoved = this.hasMoved;
        return copy;
    }
}


class Pawn extends Piece {
    get type() { return "pawn"; }
    get symbol() { return this.isWhite ? "♙" : "♟"; }

    // Direction of travel. White moves up the board, which is a lower row index.
    get forward() {
        return this.isWhite ? -1 : 1;
    }

    get startRow() {
        return this.isWhite ? 6 : 1;
    }

    get promotionRow() {
        return this.isWhite ? 0 : 7;
    }

    getMoves(board, row, col) {
        const moves = [];
        const dir = this.forward;

        // One square forward, only onto an empty square.
        const oneAhead = row + dir;
        if (board.inBounds(oneAhead, col) && board.get(oneAhead, col) === null) {
            moves.push({ row: oneAhead, col: col });

            // Two squares, only from the starting rank and only if both are empty.
            const twoAhead = row + 2 * dir;
            if (row === this.startRow && board.get(twoAhead, col) === null) {
                moves.push({ row: twoAhead, col: col, doubleStep: true });
            }
        }

        // Diagonal captures, including en passant.
        for (const dc of [-1, 1]) {
            const r = row + dir;
            const c = col + dc;
            if (!board.inBounds(r, c)) continue;

            const target = board.get(r, c);
            if (target !== null && target.color !== this.color) {
                moves.push({ row: r, col: c });
            } else if (target === null && board.enPassantTarget &&
                       board.enPassantTarget.row === r &&
                       board.enPassantTarget.col === c) {
                moves.push({ row: r, col: c, enPassant: true });
            }
        }

        return moves;
    }

    getAttacks(board, row, col) {
        // Only the diagonals. A pawn does not attack the square in front of it.
        const attacks = [];
        for (const dc of [-1, 1]) {
            const r = row + this.forward;
            const c = col + dc;
            if (board.inBounds(r, c)) {
                attacks.push({ row: r, col: c });
            }
        }
        return attacks;
    }
}


class Knight extends Piece {
    get type() { return "knight"; }
    get symbol() { return this.isWhite ? "♘" : "♞"; }
    get letter() { return "N"; }

    getMoves(board, row, col) {
        return this.step(board, row, col, [
            [-2, -1], [-2, 1], [-1, -2], [-1, 2],
            [1, -2], [1, 2], [2, -1], [2, 1],
        ]);
    }
}


class Bishop extends Piece {
    get type() { return "bishop"; }
    get symbol() { return this.isWhite ? "♗" : "♝"; }
    get letter() { return "B"; }

    getMoves(board, row, col) {
        return this.slide(board, row, col, [[-1, -1], [-1, 1], [1, -1], [1, 1]]);
    }
}


class Rook extends Piece {
    get type() { return "rook"; }
    get symbol() { return this.isWhite ? "♖" : "♜"; }
    get letter() { return "R"; }

    getMoves(board, row, col) {
        return this.slide(board, row, col, [[-1, 0], [1, 0], [0, -1], [0, 1]]);
    }
}


class Queen extends Piece {
    get type() { return "queen"; }
    get symbol() { return this.isWhite ? "♕" : "♛"; }
    get letter() { return "Q"; }

    getMoves(board, row, col) {
        return this.slide(board, row, col, [
            [-1, -1], [-1, 0], [-1, 1],
            [0, -1], [0, 1],
            [1, -1], [1, 0], [1, 1],
        ]);
    }
}


class King extends Piece {
    get type() { return "king"; }
    get symbol() { return this.isWhite ? "♔" : "♚"; }
    get letter() { return "K"; }

    getMoves(board, row, col) {
        // Castling is not here on purpose. It depends on whether squares are
        // attacked, and asking that question from inside move generation would
        // recurse forever. Game adds castling moves separately.
        return this.step(board, row, col, [
            [-1, -1], [-1, 0], [-1, 1],
            [0, -1], [0, 1],
            [1, -1], [1, 0], [1, 1],
        ]);
    }
}
