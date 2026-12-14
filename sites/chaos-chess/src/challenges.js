(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./engine.js"));
  } else {
    root.Challenges = factory(root.ChessPlus);
  }
}(globalThis, function (chess) {
  "use strict";

  // Bit order, date anchor and puzzle order are part of the link format.
  const keys = ["friendlyFire", "kamikaze", "wrapAround", "doubleDirectionPawns", "jumpPawns"];
  const launch = Date.UTC(2026, 11, 13);
  const dayMs = 86400000;

  function rulesFor(mask) {
    return Object.fromEntries(keys.map((key, i) => [key, Boolean(mask & (1 << i))]));
  }

  function maskFor(rules) {
    return keys.reduce((n, key, i) => n + (rules[key] ? 1 << i : 0), 0);
  }

  function randomRules(current, random = Math.random) {
    const choices = Array.from({length: 31}, (_, i) => i + 1).filter(n => n !== maskFor(current));
    return rulesFor(choices[Math.floor(random() * choices.length)]);
  }

  function today(now = new Date()) {
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
  }

  function shiftDate(day, offset) {
    return new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0, 10);
  }

  function daily(puzzles, day) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) || shiftDate(day, 0) !== day) {
      throw new Error("That puzzle date doesn’t exist.");
    }
    const n = (Date.parse(day) - launch) / dayMs;
    const [rule, pieces, answer] = puzzles[((n % puzzles.length) + puzzles.length) % puzzles.length];
    const state = chess.createStateFromPieces(pieces.split(" ").map(code => ({
      color: code[0], type: code[1], square: code.slice(2)
    })), {rules: {[rule]: true}, castlingRights: {w: {}, b: {}}});
    const game = new chess.ChessGame(state.rules);
    game.state = state;
    game.analysis = chess.analyzeState(state);
    return {day, game, answer, rule};
  }

  function playMove(game, uci) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new Error("Invalid move in this link.");
    const from = chess.algebraicToCoord(uci.slice(0, 2));
    const to = chess.algebraicToCoord(uci.slice(2, 4));
    const result = game.move(from.x, from.y, to.x, to.y, uci[4]);
    if (!result.ok || result.uci !== uci) throw new Error("Illegal move in this link.");
    return result;
  }

  function encodeGame(game) {
    return [maskFor(game.state.rules), ...game.getUciMoves()].join(".");
  }

  // Replaying legal moves preserves castling, promotion and en passant. Never
  // deserialize board objects or display move labels supplied by a URL.
  function decodeGame(value) {
    if (value.length > 3074) throw new Error("This game link is too long.");
    const [mask, ...moves] = value.split(".");
    if (!/^(?:[0-9]|[12][0-9]|3[01])$/.test(mask) || moves.length > 512) {
      throw new Error("Invalid game link.");
    }
    const game = new chess.ChessGame(rulesFor(Number(mask)));
    for (const move of moves) playMove(game, move);
    return game;
  }

  return {keys, rulesFor, maskFor, randomRules, today, shiftDate, daily, playMove, encodeGame, decodeGame};
}));
