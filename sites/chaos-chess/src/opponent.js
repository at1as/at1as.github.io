(function () {
  "use strict";

  const classic = new ChessPlusAI.ClassicEngine({workerUrl: "./vendor/stockfish/stockfish-18-lite-single.js"});
  const stockfish = new ChessPlusComputer.StockfishAdapter({classicEngine: classic});
  let worker;
  let cancel;
  let generation = 0;

  function stop() {
    generation++;
    if (cancel) cancel();
    cancel = null;
    if (worker) worker.terminate();
    worker = null;
    classic.reset();
  }

  function variant(state, engine, moveTime) {
    return new Promise((resolve, reject) => {
      if (!worker) worker = new Worker("./src/variant-worker.js");
      cancel = () => resolve(null);
      worker.onerror = () => reject(new Error("The chess engine couldn’t start."));
      worker.onmessage = ({data}) => {
        cancel = null;
        if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.postMessage({state, engine, moveTime});
    });
  }

  async function request(game, engine, moveTime) {
    const token = generation;
    try {
      const result = engine === "classic-stockfish"
        ? {move: await stockfish.requestMove(game, {moveTime})}
        : await variant(game.state, engine, moveTime);
      if (token !== generation) return null;
      if (!result?.move) throw new Error("No move returned.");
      return result;
    } catch (error) {
      if (token !== generation) return null;
      stop();
      throw error;
    }
  }

  window.Opponent = {stop, request};
}());
