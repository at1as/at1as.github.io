(function () {
  "use strict";
  const chess = window.ChessPlus;
  const board = document.getElementById("board");
  const cells = new Map();
  let selected, drag, previous, options;
  const square = coord => chess.coordToAlgebraic(coord.x, coord.y);

  function pieceIcon(type, color) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS(svg.namespaceURI, "use");
    svg.setAttribute("class", "piece " + (color === "w" ? "white" : "black"));
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "./assets/pieces.svg#" + type);
    svg.append(use);
    return svg;
  }

  function focusCell(cell) {
    board.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
    cell.tabIndex = 0;
  }

  function select(key) {
    if (options.locked) return;
    const legal = options.game.analysis.legalMoves;
    const move = legal.find(m => square(m.from) === selected && square(m.to) === key);
    if (move) {
      selected = null;
      options.onMove(move);
      return;
    }
    selected = selected !== key && legal.some(m => square(m.from) === key) ? key : null;
    paint();
  }

  function paint() {
    const {game, flipped, locked, highlight} = options;
    const uci = game.uciHistory.at(-1) || "";
    const moves = new Map();
    for (const m of game.analysis.legalMoves) {
      if (selected === square(m.from)) moves.set(square(m.to), m);
    }
    for (const [key, cell] of cells) {
      const {x, y} = chess.algebraicToCoord(key);
      const piece = game.getPieceAt(x, y);
      const index = y * 8 + x;
      const order = flipped ? 63 - index : index;
      const target = moves.get(key);
      const code = piece ? piece.color + piece.type : "";
      if (cell.dataset.piece !== code) {
        cell.replaceChildren();
        if (piece) cell.append(pieceIcon(piece.type, piece.color));
        cell.dataset.piece = code;
      }
      cell.style.order = order;
      cell.dataset.rank = order % 8 === 0 ? key[1] : "";
      cell.dataset.file = order >= 56 ? key[0] : "";
      const classes = ["square", (x + y) % 2 ? "dark" : "light"];
      if (key === selected) classes.push("selected");
      if (target) classes.push(target.capture ? "capture" : "legal");
      if (key === uci.slice(0, 2) || key === uci.slice(2, 4)) classes.push("last");
      if (key === highlight) classes.push("hinted");
      if (piece?.type === "k" && piece.color === game.state.turn && game.analysis.inCheck) classes.push("check");
      cell.className = classes.join(" ");
      const name = piece ? (piece.color === "w" ? "white " : "black ") + chess.PIECE_NAMES[piece.type] : "empty";
      const action = target ? (target.capture ? ", capture" : ", legal move") : "";
      cell.setAttribute("aria-label", key + ", " + name + action + (key === highlight ? ", hint" : ""));
      cell.setAttribute("aria-pressed", key === selected);
      cell.disabled = locked;
    }
  }

  function update(next) {
    selected = null;
    drag = null;
    options = next;
    paint();
    const {game,flipped} = next;
    const uci = game.uciHistory.at(-1);
    if (uci && previous?.game === game && game.history.length === previous.length + 1 &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const from = cells.get(uci.slice(0,2)).getBoundingClientRect();
      const to = cells.get(uci.slice(2,4));
      const end = to.getBoundingClientRect();
      to.firstElementChild?.animate?.([
        { transform: "translate(" + (from.x - end.x) + "px," + (from.y - end.y) + "px)" },
        { transform: "translate(0,0)" }
      ], { duration: 150, easing: "ease-out" });
    }
    if (!previous || previous.game !== game || previous.flipped !== flipped) {
      focusCell(cells.get(flipped ? "e7" : "e2"));
    }
    previous = {game, length: game.history.length, flipped};
  }

  for (let i = 0; i < 64; i++) {
    const key = chess.coordToAlgebraic(i % 8, Math.floor(i / 8));
    const cell = document.createElement("button");
    cell.type = "button";
    cell.tabIndex = -1;
    cell.dataset.square = key;
    cell.addEventListener("focus", () => focusCell(cell));
    cell.addEventListener("click", () => select(key));
    cell.addEventListener("keydown", event => {
      const change = {ArrowUp:[0,-1], ArrowDown:[0,1], ArrowRight:[1,0], ArrowLeft:[-1,0]}[event.key];
      if (event.key === "Escape") { selected = null; paint(); }
      if (!change) return;
      event.preventDefault();
      const sign = options.flipped ? -1 : 1;
      const x = i % 8 + change[0] * sign;
      const y = Math.floor(i / 8) + change[1] * sign;
      cells.get(chess.coordToAlgebraic(x, y))?.focus();
    });
    cell.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" && event.button === 0 && cell.dataset.piece[0] === options.game.state.turn) {
        drag = {key, x:event.clientX, y:event.clientY};
      }
    });
    cells.set(key, cell);
    board.append(cell);
  }
  window.addEventListener("pointerup", event => {
    const start = drag;
    drag = null;
    const end = event.target.closest?.(".square")?.dataset.square;
    if (!start || !end || start.key === end || Math.hypot(event.clientX-start.x, event.clientY-start.y) < 5) return;
    selected = start.key;
    select(end);
  });
  window.addEventListener("pointercancel", () => { drag = null; });
  window.ChessBoard = {update, pieceIcon};
}());
