"use strict";

/*
 * Everything the player sees and touches. UI never decides whether a move is
 * allowed; it asks Game and draws the answer.
 */

class ChessUI {
    constructor(game) {
        this.game = game;
        this.flipped = false;
        this.selected = null;        // {row, col} of the piece being moved
        this.legalTargets = [];      // legal moves for the selected piece
        this.pendingPromotion = null;

        this.boardEl = document.getElementById("board");
        this.ranksEl = document.getElementById("ranks");
        this.filesEl = document.getElementById("files");
        this.historyEl = document.getElementById("history");
        this.statusEl = document.getElementById("status");
        this.statusTextEl = document.getElementById("status-text");
        this.turnDotEl = document.getElementById("turn-dot");
        this.capturedByWhiteEl = document.getElementById("captured-by-white");
        this.capturedByBlackEl = document.getElementById("captured-by-black");
        this.overlayEl = document.getElementById("promotion-overlay");
        this.choicesEl = document.getElementById("promotion-choices");

        document.getElementById("restart").addEventListener("click", () => this.restart());
        document.getElementById("flip").addEventListener("click", () => this.flip());

        this.buildBoard();
        this.render();
    }

    // --- building the grid once -------------------------------------------

    buildBoard() {
        this.boardEl.innerHTML = "";
        this.squares = [];

        for (let r = 0; r < 8; r++) {
            this.squares.push([]);
            for (let c = 0; c < 8; c++) {
                const square = document.createElement("div");
                square.className = "square " + ((r + c) % 2 === 0 ? "light" : "dark");
                square.dataset.row = r;
                square.dataset.col = c;

                square.addEventListener("click", () => this.onSquareClick(r, c));
                square.addEventListener("dragover", (e) => this.onDragOver(e, r, c));
                square.addEventListener("drop", (e) => this.onDrop(e, r, c));

                this.squares[r].push(square);
                this.boardEl.appendChild(square);
            }
        }
        this.drawCoordinates();
    }

    drawCoordinates() {
        const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
        const ranks = ["8", "7", "6", "5", "4", "3", "2", "1"];

        this.ranksEl.innerHTML = "";
        (this.flipped ? [...ranks].reverse() : ranks).forEach(label => {
            const el = document.createElement("div");
            el.textContent = label;
            this.ranksEl.appendChild(el);
        });

        this.filesEl.innerHTML = "";
        (this.flipped ? [...files].reverse() : files).forEach(label => {
            const el = document.createElement("div");
            el.textContent = label;
            this.filesEl.appendChild(el);
        });
    }

    /*
     * The board is always stored the same way. Flipping only changes where
     * each square is drawn, by reversing its position in the CSS grid.
     */
    displayIndex(row, col) {
        return this.flipped
            ? { row: 7 - row, col: 7 - col }
            : { row: row, col: col };
    }

    // --- drawing ----------------------------------------------------------

    render() {
        this.renderSquares();
        this.renderStatus();
        this.renderHistory();
        this.renderCaptured();
    }

    renderSquares() {
        const lastMove = this.game.history[this.game.history.length - 1] || null;
        const checkedKing = (this.game.status === "check" || this.game.status === "checkmate")
            ? this.game.board.findKing(this.game.turn)
            : null;

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const square = this.squares[r][c];
                const pos = this.displayIndex(r, c);
                square.style.gridRow = pos.row + 1;
                square.style.gridColumn = pos.col + 1;

                square.classList.remove("selected", "legal", "occupied", "last-move", "in-check");
                square.innerHTML = "";

                if (lastMove &&
                    ((lastMove.from.row === r && lastMove.from.col === c) ||
                     (lastMove.to.row === r && lastMove.to.col === c))) {
                    square.classList.add("last-move");
                }

                if (this.selected && this.selected.row === r && this.selected.col === c) {
                    square.classList.add("selected");
                }

                if (checkedKing && checkedKing.row === r && checkedKing.col === c) {
                    square.classList.add("in-check");
                }

                const piece = this.game.board.get(r, c);
                if (piece !== null) {
                    const el = document.createElement("span");
                    el.className = "piece " + piece.color;
                    el.textContent = piece.symbol;
                    el.draggable = piece.color === this.game.turn && !this.game.isOver;
                    el.addEventListener("dragstart", (e) => this.onDragStart(e, r, c, el));
                    el.addEventListener("dragend", () => el.classList.remove("dragging"));
                    square.appendChild(el);
                }

                if (this.legalTargets.some(m => m.to.row === r && m.to.col === c)) {
                    square.classList.add("legal");
                    if (piece !== null) square.classList.add("occupied");
                }
            }
        }
    }

    renderStatus() {
        this.statusTextEl.textContent = this.game.statusText;
        this.turnDotEl.classList.toggle("black", this.game.turn === "black");
        this.statusEl.classList.toggle("game-over", this.game.isOver);
    }

    renderHistory() {
        this.historyEl.innerHTML = "";

        if (this.game.history.length === 0) {
            const empty = document.createElement("li");
            empty.className = "empty";
            empty.textContent = "No moves yet.";
            this.historyEl.appendChild(empty);
            return;
        }

        // Chess numbers a white move and the reply to it as one turn.
        for (let i = 0; i < this.game.history.length; i += 2) {
            const li = document.createElement("li");

            const num = document.createElement("span");
            num.className = "num";
            num.textContent = (i / 2 + 1) + ".";
            li.appendChild(num);

            const white = document.createElement("span");
            white.className = "move";
            white.textContent = this.game.history[i].notation;
            li.appendChild(white);

            if (this.game.history[i + 1]) {
                const black = document.createElement("span");
                black.className = "move";
                black.textContent = this.game.history[i + 1].notation;
                li.appendChild(black);
            }

            this.historyEl.appendChild(li);
        }
        this.historyEl.scrollTop = this.historyEl.scrollHeight;
    }

    renderCaptured() {
        const draw = (container, pieces) => {
            container.innerHTML = "";
            for (const piece of pieces) {
                const el = document.createElement("span");
                el.className = "piece " + piece.color;
                el.textContent = piece.symbol;
                container.appendChild(el);
            }
        };
        // Pieces white has taken are black pieces, shown on white's side.
        draw(this.capturedByWhiteEl, this.game.captured.white);
        draw(this.capturedByBlackEl, this.game.captured.black);
    }

    // --- interaction ------------------------------------------------------

    onSquareClick(row, col) {
        if (this.game.isOver || this.pendingPromotion) return;

        // Second click: if this square is a legal destination, move there.
        if (this.selected) {
            const target = this.legalTargets.find(m => m.to.row === row && m.to.col === col);
            if (target) {
                this.attemptMove(this.selected, { row: row, col: col });
                return;
            }
        }

        const piece = this.game.board.get(row, col);
        if (piece !== null && piece.color === this.game.turn) {
            this.select(row, col);
        } else {
            this.clearSelection();
        }
    }

    select(row, col) {
        this.selected = { row: row, col: col };
        this.legalTargets = this.game.getLegalMoves(row, col);
        this.renderSquares();
    }

    clearSelection() {
        this.selected = null;
        this.legalTargets = [];
        this.renderSquares();
    }

    onDragStart(event, row, col, el) {
        if (this.game.isOver) { event.preventDefault(); return; }
        const piece = this.game.board.get(row, col);
        if (piece === null || piece.color !== this.game.turn) {
            event.preventDefault();
            return;
        }
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", row + "," + col);
        el.classList.add("dragging");
        this.select(row, col);
    }

    onDragOver(event, row, col) {
        // Allowing the drop is what makes a square a valid target.
        if (this.legalTargets.some(m => m.to.row === row && m.to.col === col)) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
        }
    }

    onDrop(event, row, col) {
        event.preventDefault();
        const data = event.dataTransfer.getData("text/plain");
        if (!data) return;
        const [fromRow, fromCol] = data.split(",").map(Number);
        this.attemptMove({ row: fromRow, col: fromCol }, { row: row, col: col });
    }

    /*
     * Try to play a move. A pawn reaching the last rank pauses here while the
     * player picks a piece, then finishes in finishPromotion.
     */
    attemptMove(from, to) {
        const move = this.legalTargets.find(m => m.to.row === to.row && m.to.col === to.col);
        if (!move) { this.clearSelection(); return; }

        if (move.promotion) {
            this.pendingPromotion = { from: from, to: to };
            this.showPromotionDialog(this.game.turn);
            return;
        }

        this.game.makeMove(from, to);
        this.clearSelection();
        this.render();
    }

    showPromotionDialog(color) {
        const options = [
            { type: "queen", Piece: Queen },
            { type: "rook", Piece: Rook },
            { type: "bishop", Piece: Bishop },
            { type: "knight", Piece: Knight },
        ];

        this.choicesEl.innerHTML = "";
        for (const option of options) {
            const button = document.createElement("button");
            button.className = "promotion-choice piece " + color;
            button.textContent = new option.Piece(color).symbol;
            button.title = option.type;
            button.addEventListener("click", () => this.finishPromotion(option.type));
            this.choicesEl.appendChild(button);
        }
        this.overlayEl.classList.remove("hidden");
    }

    finishPromotion(type) {
        const { from, to } = this.pendingPromotion;
        this.pendingPromotion = null;
        this.overlayEl.classList.add("hidden");
        this.game.makeMove(from, to, type);
        this.clearSelection();
        this.render();
    }

    // --- controls ---------------------------------------------------------

    restart() {
        this.game.reset();
        this.selected = null;
        this.legalTargets = [];
        this.pendingPromotion = null;
        this.overlayEl.classList.add("hidden");
        this.render();
    }

    flip() {
        this.flipped = !this.flipped;
        this.drawCoordinates();
        this.renderSquares();
    }
}
