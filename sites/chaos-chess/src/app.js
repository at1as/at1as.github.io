(function () {
  "use strict";
  const chess = window.ChessPlus;
  const links = window.Challenges;
  const $ = id => document.getElementById(id);
  const names = {
    friendlyFire: ["Friendly fire", "You can take your own pieces (except the king)."],
    wrapAround: ["Wrap around", "Move off the left side of the board and you’ll come back on the right. Checks don’t wrap."],
    kamikaze: ["Kamikaze", "Take a piece and you lose yours as well. Kings can’t capture."],
    doubleDirectionPawns: ["Two-way pawns", "Pawns can move and capture backwards. They still have to cross the board to get promoted."],
    jumpPawns: ["Jump pawns", "Pawns can move two squares at a time, even after their first move. Both squares have to be clear."]
  };
  const engineName = {
    "variant-ml-hybrid": "ML Hybrid", "variant-search-prototype": "Variant Search",
    "classic-stockfish": "Stockfish", "prototype-heuristic": "Heuristic"
  };
  const color = side => side === "w" ? "White" : "Black";
  const square = coord => chess.coordToAlgebraic(coord.x,coord.y);
  const rulesKey = "chaos-chess.variant-settings";
  let puzzles, puzzle, match, mode, pending, shared;
  const params = new URLSearchParams(location.search);
  const main = document.querySelector("main");
  const defaults = () => read(rulesKey) || {friendlyFire:true};
  const summaries = {
    friendlyFire: "Take your own pieces, except the king.",
    kamikaze: "Both pieces disappear in a capture.",
    wrapAround: "The left and right edges meet.",
    doubleDirectionPawns: "Move and capture backwards, too.",
    jumpPawns: "Move two squares if the path is clear."
  };
  let previewTimer, exampleRule;
  let savedSetup;

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing */ }
  }

  function url(key, value) {
    const result = new URL(location.href);
    result.search = result.hash = "";
    if (key) result.searchParams.set(key, value);
    return result.href;
  }

  function setLocation(key, value) {
    const next = url(key, value);
    if (next !== location.href && location.protocol !== "file:") history.replaceState(null, "", next);
  }

  function ruleText(key) {
    const p = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = names[key][0];
    p.append(strong, " " + names[key][1]);
    return p;
  }

  function showRules(rules) {
    const active = links.keys.filter(k => rules[k]);
    $("rules").replaceChildren();
    if (!active.length) $("rules").textContent = "Ordinary chess. The pawns only go forwards.";
    if (active.length === 1) $("rules").append(ruleText(active[0]));
    if (active.length > 1) {
      for (const key of active) {
        const tag = document.createElement("button");
        tag.textContent = names[key][0];
        tag.onclick = () => $("how").showModal();
        $("rules").append(tag);
      }
    }
  }

  function status(title, description, style = "") {
    $("status-text").textContent = title;
    $("status-text").className = style;
    $("detail").textContent = description;
  }

  function render() {
    const setup = mode === "setup";
    const daily = mode === "daily";
    const replay = mode === "replay";
    clearTimeout(previewTimer);
    const changed = main.dataset.mode !== mode;
    main.dataset.mode = mode;
    $("picker").hidden = daily || replay;
    $("new-game").hidden = $("opening").hidden = !setup;
    $("intro").hidden = document.querySelector(".controls").hidden = setup;
    $("daily").setAttribute("aria-pressed", daily);
    $("play").setAttribute("aria-pressed", !daily);
    $("play").textContent = daily && savedSetup ? "Game setup" :
      daily && match ? (match.moves ? "Resume replay" : "Resume game") : "Play a game";
    $("calendar").hidden = $("puzzle-actions").hidden = !daily;
    $("match").hidden = $("game-options").hidden = daily;
    $("game-actions").hidden = daily || replay;
    $("replay-actions").hidden = !replay;
    $("secondary").hidden = !daily;
    if (setup) updateDraft();
    else if (daily) renderPuzzle();
    else renderGame();
    if (changed && main.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
  }

  function openPuzzle(day, fromLink = false) {
    const next = links.daily(puzzles, day);
    const key = "chaos-chess.puzzle." + day;
    const stats = read(key) || {attempts:0, hint:false, revealed:false, solved:false};
    puzzle = {...next, stats, key};
    if (!fromLink && (stats.solved || stats.revealed)) links.playMove(puzzle.game, puzzle.answer);
    mode = "daily";
    setLocation("puzzle", day === links.today() ? "today" : day);
    render();
  }

  function attempt(move, reveal = false) {
    const {game, answer, stats, key} = puzzle;
    if (game.history.length) game.undo();
    const uci = reveal ? answer : chess.moveToUci(move);
    const result = links.playMove(game, uci);
    if (!stats.solved && !stats.revealed) {
      if (reveal) stats.revealed = true;
      else {
        stats.attempts++;
        stats.solved = result.analysis.status === "checkmate";
      }
      save(key, stats);
    }
    puzzle.shown = reveal;
    render();
  }

  function explanation(move) {
    const piece = chess.PIECE_NAMES[move.piece.type].toLowerCase();
    const dest = square(move.to);
    switch (puzzle.rule) {
      case "friendlyFire": return "Your " + piece + " takes your own " + chess.PIECE_NAMES[move.capture.piece.type].toLowerCase() + " on " + dest + ". Black has no way out.";
      case "wrapAround": return "The " + piece + " crosses the edge to reach " + dest + ". The check itself stays on the board.";
      case "kamikaze": return "The " + piece + " and the piece on " + dest + " both disappear, opening a line to the king.";
      case "doubleDirectionPawns": return "The pawn backs up to " + dest + " and puts the king in check.";
      case "jumpPawns": return "The pawn moves two squares to " + dest + " in a single turn.";
    }
  }

  function renderPuzzle() {
    const {game, day, stats, answer} = puzzle;
    const played = game.uciHistory[0];
    const won = game.analysis.status === "checkmate";
    const date = new Date(day).toLocaleDateString("en-US", {month:"short",day:"numeric",timeZone:"UTC"});
    const prefix = document.createElement("span");
    prefix.className = "today";
    prefix.textContent = day === links.today() ? "Today · " : "";
    const year = document.createElement("span");
    if (day.slice(0,4) === links.today().slice(0,4)) year.className = "year";
    year.textContent = ", " + day.slice(0,4);
    $("date").replaceChildren(prefix, date, year);
    $("headline").textContent = "Mate in one";
    showRules(game.state.rules);
    if (won) {
      const move = chess.getAllLegalMoves(game.history[0].state).find(m => chess.moveToUci(m) === answer);
      const title = stats.revealed || puzzle.shown ? "Solution" : "Checkmate";
      status(title + " · " + answer.slice(0,2) + (move.capture ? " × " : " → ") + answer.slice(2), explanation(move), "success");
    } else if (played) {
      const reply = game.analysis.legalMoves[0];
      if (!reply) status("Stalemate", "Black can’t move, but the king isn’t in check.");
      else status("Black can still move", "For instance, " + square(reply.from) + " to " + square(reply.to) + ".");
    } else if (puzzle.hint) {
      status("White to move", "Try the " + chess.PIECE_NAMES[game.getPieceAt(...coordPair(answer)).type].toLowerCase() + " on " + answer.slice(0,2) + ".", "w");
    } else status("White to move", "Which move puts Black in checkmate?", "w");
    $("hint").querySelector("span").textContent = won ? "Next puzzle" : played ? "Try again" : puzzle.hint ? "Hide hint" : "Hint";
    $("hint").querySelector("svg").toggleAttribute("hidden", !!played);
    $("solution").textContent = won ? "Reset" : "Show solution";
    $("share-puzzle").setAttribute("aria-label", stats.solved ? "Share result" : "Share puzzle");
    $("action").disabled = false;
    $("action").querySelector("span").textContent = "Play with this rule";
    $("secondary").textContent = day === links.today() ? "Choose your own rules" : "Back to today’s puzzle";
    ChessBoard.update({game, locked:!!played, highlight:puzzle.hint && !played ? answer.slice(0,2) : "", onMove:attempt});
  }

  function coordPair(uci) {
    const {x,y} = chess.algebraicToCoord(uci.slice(0,2));
    return [x,y];
  }

  $("hint").onclick = () => {
    if (puzzle.game.analysis.status === "checkmate") return changeDay(1);
    if (puzzle.game.undo()) puzzle.hint = false;
    else {
      puzzle.hint = !puzzle.hint;
      if (!puzzle.stats.solved && !puzzle.stats.revealed) {
        puzzle.stats.hint = true;
        save(puzzle.key, puzzle.stats);
      }
    }
    render();
  };
  $("solution").onclick = () => {
    if (puzzle.game.analysis.status !== "checkmate") return attempt(null, true);
    puzzle.game.undo();
    puzzle.hint = false;
    render();
  };
  function changeDay(delta) { openPuzzle(links.shiftDate(puzzle.day,delta)); }
  $("previous").onclick = () => changeDay(-1);
  $("next").onclick = () => changeDay(1);
  $("daily").onclick = () => loadPuzzle(links.today());

  function defaultEngine(rules) {
    return chess.isClassicRules(rules) ? "classic-stockfish" : "variant-ml-hybrid";
  }

  function start(game, settings = {}, replay = false) {
    Opponent.stop();
    savedSetup = null;
    const {rules} = game.state;
    const side = settings.side || game.state.turn;
    const engine = settings.engine || "auto";
    match = {
      game, side, flipped:side === "b", engine, time:settings.time || 600,
      computer:settings.opponent !== "human",
      backend:engine === "auto" ? defaultEngine(rules) : engine,
      moves: replay ? game.getUciMoves() : null
    };
    if (replay) {
      match.game = new chess.ChessGame(rules);
      match.side = "w";
      match.flipped = false;
    }
    enterGame();
  }

  function enterGame() {
    mode = match.moves ? "replay" : "play";
    const encoded = match.moves ? [links.maskFor(match.game.state.rules), ...match.moves].join(".") : links.encodeGame(match.game);
    setLocation(mode, encoded);
    render();
    computerTurn();
  }

  function computerToMove() {
    return match.computer && !match.moves && match.game.analysis.status === "active" && match.game.state.turn !== match.side;
  }

  async function computerTurn() {
    if (!computerToMove() || match.busy || match.failure) return;
    match.busy = true;
    render();
    try {
      const result = await Opponent.request(match.game, match.backend, match.time);
      if (!result) return;
      match.busy = false;
      if (result.fallback) {
        match.backend = "variant-search-prototype";
        match.fallback = true;
      }
      const {from,to,promotion} = result.move;
      if (!match.game.move(from.x,from.y,to.x,to.y,promotion).ok) throw new Error("Illegal reply");
    } catch {
      match.busy = false;
      match.failure = true;
    }
    if (mode === "play") render();
  }

  function humanMove(move, promotion) {
    if (move.promotion && !promotion) {
      pending = move;
      for (const button of $("promotion-options").children) {
        button.replaceChildren(ChessBoard.pieceIcon(button.dataset.piece,move.piece.color),chess.PIECE_NAMES[button.dataset.piece]);
      }
      $("promotion-panel").showModal();
      return;
    }
    const result = match.game.move(move.from.x,move.from.y,move.to.x,move.to.y,promotion);
    if (!result.ok) return;
    render();
    computerTurn();
  }

  function renderGame() {
    const {game, backend, moves, flipped, failure, computer, side} = match;
    const {turn, rules} = game.state;
    const {status:state, winner, inCheck} = game.analysis;
    const count = game.history.length;
    const last = game.moveHistory.at(-1);
    const finished = state !== "active";
    if (!moves && !computerToMove() && count <= 512) {
      setLocation("play", links.encodeGame(game));
    }
    $("match").textContent = moves ? "Game replay" : computer ? engineName[backend] + " · You play " + color(side) : "Two players · Same board";
    $("headline").textContent = moves ? "Move " + count + " of " + moves.length : chess.isClassicRules(rules) ? "Classic chess" : "Your game";
    showRules(rules);
    $("recovery").hidden = !failure;
    $("undo-button").disabled = count === 0 || (computer && side === "b" && count === 1);
    if (failure) status("The computer couldn’t move", "Try again or finish the game with a friend.");
    else if (finished) status(winner ? color(winner) + " wins" : "Stalemate", winner ? "Checkmate. " + last : "No legal moves left.", "success");
    else {
      const title = match.busy ? color(turn) + " is thinking…" : color(turn) + " to move" + (inCheck ? " · Check" : "");
      status(title, match.fallback ? "Model unavailable. Using Variant Search." : last ? "Last move · " + last : "Pick a piece, then a square.",turn);
    }
    $("move-log").replaceChildren();
    for (const text of game.moveHistory) {
      const item = document.createElement("li");
      item.textContent = text;
      $("move-log").append(item);
    }
    $("move-log").parentElement.hidden = !count;
    $("move-log").scrollTop = $("move-log").scrollHeight;
    $("action").querySelector("span").textContent = moves ? "Play from here" : "New game";
    $("action").disabled = !!moves && finished;
    if (!moves) {
      checkRules(rules);
      $("variant-note").textContent = "Change a rule to set up a new game.";
    }
    if (moves) {
      $("timeline").max = moves.length;
      $("timeline").value = count;
      $("back").disabled = !count;
      $("forward").disabled = count === moves.length;
    }
    ChessBoard.update({game, flipped, locked:!!moves || finished || computerToMove(), onMove:humanMove});
  }

  function seek(position) {
    const {game, moves} = match;
    while (game.history.length > position) game.undo();
    while (game.history.length < position) links.playMove(game,moves[game.history.length]);
    render();
  }
  $("timeline").oninput = event => seek(Number(event.target.value));
  $("back").onclick = () => seek(match.game.history.length-1);
  $("forward").onclick = () => seek(match.game.history.length+1);
  $("undo-button").onclick = () => {
    Opponent.stop();
    match.failure = match.busy = false;
    match.game.undo();
    if (computerToMove()) match.game.undo();
    render();
    computerTurn();
  };
  $("retry").onclick = () => { match.failure = false; computerTurn(); };
  $("local").onclick = () => { match.failure = match.computer = false; render(); };
  $("flip").onclick = () => { match.flipped = !match.flipped; render(); };
  $("play").onclick = () => {
    if (mode === "setup") return;
    if (mode === "daily" && savedSetup) return openSettings(savedSetup.rules, savedSetup);
    if (mode === "daily" && match) return enterGame();
    openSettings(match?.game.state.rules || defaults());
  };

  function draftRules() {
    return Object.fromEntries(links.keys.map(k => [k, $(k).checked]));
  }

  function checkRules(rules) {
    for (const key of links.keys) $(key).checked = !!rules[key];
    $("classic").setAttribute("aria-pressed", chess.isClassicRules(rules));
    $("all-rules").setAttribute("aria-pressed", links.keys.every(key => rules[key]));
  }

  // Demonstrate the last rule switched on, using the actual combination selected.
  function exampleFor(rules) {
    if (!rules[exampleRule]) exampleRule = links.keys.find(key => rules[key]);
    switch (exampleRule) {
      case "friendlyFire": return rules.kamikaze
        ? ["Watch White lose two pieces in one move", "White lost a bishop and a pawn. Black hasn’t moved yet.", "f1e2"]
        : ["Watch the king take his own queen", "Black is up a queen without having made a move.", "e1d1"];
      case "kamikaze": return ["Watch both pawns disappear", "White took the pawn on d5. Both pawns disappeared.", "e2e4", "d7d5", "e4d5"];
      case "wrapAround": return ["Watch a knight go from a3 to h5", "The knight went off the left edge and landed on h5.", "b1a3", "g8f6", "a3h5"];
      case "doubleDirectionPawns": return ["Watch a pawn back up", "White had second thoughts about e4.", "e2e4", "d7d5", "e4e3"];
      case "jumpPawns": return ["Watch a pawn move four squares in two turns", "Two moves in and White’s pawn is already on b6.", "b2b4", "d7d5", "b4b6"];
    }
  }

  function showOpening(rules, black) {
    clearTimeout(previewTimer);
    $("continue-example").hidden = true;
    const preview = new chess.ChessGame(rules);
    const moves = preview.analysis.legalMoves;
    const own = moves.filter(m => m.isFriendlyCapture).length;
    $("opening-count").textContent = moves.length + " possible opening moves." +
      (own ? " " + own + " of them take your own pieces." : "");
    const example = exampleFor(rules);
    $("example").hidden = !example;
    // Starting from a preview move is safe only when there's no match to replace.
    ChessBoard.update({game:preview, flipped:black, locked:black || !!match, onMove:move => {
      applySettings(preview);
      humanMove(move);
    }});
    if (!example) return;
    const [title, explanation, ...sequence] = example;
    $("example").querySelector("span").textContent = title;
    $("example").querySelector("use").setAttribute("href", "./assets/icons.svg#play");
    $("example").onclick = () => {
      $("example").onclick = () => showOpening(rules, black);
      $("example").querySelector("span").textContent = "Reset board";
      $("example").querySelector("use").setAttribute("href", "./assets/icons.svg#undo");
      const step = () => {
        links.playMove(preview, sequence.shift());
        ChessBoard.update({game:preview, flipped:black, locked:true});
        if (sequence.length) {
          $("opening-count").textContent = preview.moveHistory.join(" · ");
          previewTimer = setTimeout(step, 750);
        } else {
          $("opening-count").textContent = explanation;
          $("continue-example").hidden = !!match;
          $("continue-example").onclick = () => applySettings(preview);
        }
      };
      step();
    };
  }

  function updateDraft() {
    const rules = draftRules();
    const human = $("opponent").value === "human";
    const black = !human && $("side").value === "b";
    const classic = chess.isClassicRules(rules);
    $("side-field").hidden = $("engines").hidden = human;
    for (const option of $("engine").options) {
      option.disabled = (option.value === "classic-stockfish" && !classic) ||
        (option.value === "variant-ml-hybrid" && classic);
    }
    if ($("engine").selectedOptions[0]?.disabled) $("engine").value = "auto";
    $("engine").options[0].textContent = "Auto · " + engineName[defaultEngine(rules)];
    $("time").disabled = $("engine").value === "prototype-heuristic";
    $("apply").hidden = !match || !!match.moves || match.game.analysis.status !== "active" ||
      !match.game.history.length || links.maskFor(match.game.state.rules) !== links.maskFor(rules);
    $("cancel-setup").hidden = !match;
    $("cancel-setup").textContent = match?.moves ? "Back to replay" : "Back to game";
    const engine = $("engine").value === "auto" ? defaultEngine(rules) : $("engine").value;
    const hybrid = !human && engine === "variant-ml-hybrid";
    $("edit-match").querySelector("span").textContent = human ? "Two players · Same board" :
      "Play " + color($("side").value) + " vs. " + engineName[engine];
    $("engine-note").textContent = human ? "Take turns on this board." :
      hybrid ? "The same neural network helps my engine play all 31 variants." :
      engine === "classic-stockfish" ? "Stockfish plays ordinary chess." :
      engine === "prototype-heuristic" ? "Looks one move ahead." : "My search engine, with the neural network turned off.";
    $("ai-note").hidden = !hybrid;
    $("variant-note").textContent = classic ? "All five off. Ordinary chess." : "Combine any of the five rules.";
    showOpening(rules, black);
  }

  function openSettings(rules, settings = match) {
    if (mode !== "setup") {
      $("side").value = settings?.side || "w";
      $("opponent").value = settings?.computer === false ? "human" : "computer";
      $("engine").value = settings?.engine || "auto";
      $("time").value = settings?.time || 600;
    }
    mode = "setup";
    savedSetup = null;
    checkRules(rules);
    if (!match) setLocation();
    render();
  }

  for (const key of links.keys) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = input.name = key;
    input.setAttribute("aria-label", names[key][0]);
    input.setAttribute("aria-describedby", key + "-summary");
    const summary = document.createElement("span");
    summary.id = key + "-summary";
    summary.textContent = summaries[key];
    const title = document.createElement("strong");
    title.textContent = names[key][0];
    label.append(title, summary, input);
    $("variants").append(label);
    $("rule-guide").append(ruleText(key));
  }
  for (const type of ["q","r","b","n"]) {
    const button = document.createElement("button");
    button.dataset.piece = type;
    button.onclick = () => {
      $("promotion-panel").close();
      humanMove(pending,type);
    };
    $("promotion-options").append(button);
  }
  $("promotion-panel").onclose = () => { pending = null; };
  $("new-game").onchange = updateDraft;
  $("edit-match").onclick = () => {
    const expand = $("edit-match").getAttribute("aria-expanded") !== "true";
    $("edit-match").setAttribute("aria-expanded", expand);
    $("edit-match").querySelector("strong").textContent = expand ? "Done" : "Edit";
  };
  $("variants").onchange = event => {
    if (event.target.checked) exampleRule = event.target.id;
    openSettings(draftRules());
  };
  $("random").onclick = () => openSettings(links.randomRules(draftRules()));
  $("classic").onclick = () => openSettings(chess.DEFAULT_RULES);
  $("all-rules").onclick = () => openSettings(links.rulesFor(31));
  $("cancel-setup").onclick = () => {
    savedSetup = null;
    enterGame();
  };
  $("apply").onclick = () => applySettings(match.game);
  $("new-game").onsubmit = event => {
    event.preventDefault();
    applySettings(new chess.ChessGame(draftRules()));
  };
  function applySettings(game) {
    save(rulesKey,game.state.rules);
    start(game, {opponent:$("opponent").value,side:$("side").value,
      time:Number($("time").value),engine:$("engine").value});
  }
  $("action").onclick = () => {
    if (mode === "daily" && match?.game.history.length && match.game.analysis.status === "active") openSettings(puzzle.game.state.rules);
    else if (mode === "daily") start(new chess.ChessGame(puzzle.game.state.rules));
    else if (mode === "replay") start(match.game);
    else openSettings(match.game.state.rules);
  };
  $("secondary").onclick = () => {
    if (mode === "daily" && puzzle.day !== links.today()) return openPuzzle(links.today());
    openSettings(puzzle.game.state.rules);
  };
  $("help").onclick = () => $("how").showModal();
  $("ai-note").onclick = $("about").onclick = () => $("info").showModal();
  $("custom").onclick = () => {
    $("how").close();
    if (mode !== "setup") openSettings(mode === "daily" ? puzzle.game.state.rules : match.game.state.rules);
  };
  for (const button of document.querySelectorAll(".close")) {
    button.onclick = () => button.closest("dialog").close();
  }
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const area = dialog.getBoundingClientRect();
      if (event.clientX < area.left || event.clientX > area.right || event.clientY < area.top || event.clientY > area.bottom) dialog.close();
    });
  }

  function share(title, choices) {
    $("share-title").textContent = title;
    $("share-options").replaceChildren();
    $("share-options").hidden = choices.length === 1;
    $("send").hidden = !navigator.share;
    for (const item of choices) {
      const button = document.createElement("button");
      button.textContent = item.name;
      button.onclick = () => {
        shared = item;
        for (const other of $("share-options").children) other.setAttribute("aria-pressed", other === button);
        $("share-description").textContent = item.description;
        $("share-link").value = [item.text, item.url].filter(Boolean).join("\n");
        $("copy").querySelector("span").textContent = item.text ? "Copy result" : "Copy link";
        $("copy-status").textContent = "";
      };
      $("share-options").append(button);
    }
    $("share-options").firstChild.click();
    $("sharing").showModal();
  }
  $("share-puzzle").onclick = () => {
    const {day, stats, rule} = puzzle;
    const link = url("puzzle",day);
    const choices = [{name:"Puzzle", description:"The link opens the original position, without the solution.",url:link}];
    if (stats.solved) {
      const tries = stats.attempts === 1 ? "on my first try" : "in " + stats.attempts + " tries";
      choices.unshift({name:"Result",description:"Your friend gets the same puzzle, without the answer.",url:link,
        text:"Chaos Chess · " + day + " · " + names[rule][0] + "\nMate in one, " + tries + (stats.hint ? " (with a hint)." : ".")});
    }
    share("Share puzzle",choices);
  };
  $("share-game").onclick = () => {
    const {game} = match;
    if (game.history.length > 512) {
      $("notice-title").textContent = "Game too long to share";
      $("error").textContent = "Links support up to 256 moves per player.";
      $("notice").showModal();
      return;
    }
    const encoded = links.encodeGame(game);
    const choices = [];
    if (game.analysis.status === "active") choices.push({name:"Challenge",description:"Your friend plays " + color(game.state.turn) + " against the computer from this position.",url:url("play",encoded)});
    if (game.history.length) choices.push({name:"Replay",description:"Step through the game from the first move.",url:url("replay",encoded)});
    share("Share game",choices);
  };
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("share-link").value);
      $("copy-status").textContent = "Copied.";
    } catch {
      $("share-link").focus();
      $("share-link").select();
      $("copy-status").textContent = "Select and copy the text above.";
    }
  };
  $("send").onclick = async () => {
    try { await navigator.share({title:"Chaos Chess",text:shared.text,url:shared.url}); }
    catch (error) { if (error.name !== "AbortError") $("copy-status").textContent = "Try copying the link instead."; }
  };

  function linkError(message) {
    if (!mode) openSettings(defaults());
    $("error").textContent = message;
    $("notice").showModal();
  }

  async function loadPuzzle(day, fromLink = false) {
    if (!puzzles) {
      $("daily").disabled = true;
      main.inert = $("play").disabled = $("help").disabled = true;
      try {
        const response = await fetch("./assets/puzzles.json");
        if (!response.ok) throw new Error();
        puzzles = await response.json();
      } catch {
        return linkError("Couldn’t load the puzzles. You can still play a game.");
      } finally {
        $("daily").disabled = false;
        main.inert = $("play").disabled = $("help").disabled = false;
      }
    }
    if (mode === "setup") {
      savedSetup = {rules:draftRules(), side:$("side").value, computer:$("opponent").value === "computer",
        engine:$("engine").value, time:$("time").value};
    }
    try {
      openPuzzle(day, fromLink);
    } catch (error) {
      linkError(error.message);
    }
  }

  if (params.has("replay") || params.has("play")) {
    try {
      const replay = params.has("replay");
      const game = links.decodeGame(params.get(replay ? "replay" : "play"));
      start(game,{},replay);
    } catch (error) {
      linkError(error.message);
    }
  } else if (params.has("puzzle")) {
    const day = params.get("puzzle");
    loadPuzzle(day === "today" ? links.today() : day, day !== "today");
  } else {
    openSettings(defaults());
  }
}());
