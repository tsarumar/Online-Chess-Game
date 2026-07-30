"use strict";

/*
 * Online Chess Game
 * Author: Omar Zid
 * Entry point. Builds a Game and hands it to the UI.
 */

document.addEventListener("DOMContentLoaded", () => {
    const game = new Game();
    new ChessUI(game);
});
