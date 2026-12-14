"use strict";

importScripts("engine.js", "position-encoder.js", "move-encoder.js", "computer-engines.js");

let model;

self.onmessage = async ({data: {state, engine, moveTime}}) => {
  try {
    const options = {moveTime};
    let fallback = false;
    if (engine === "variant-ml-hybrid") {
      try {
        if (!model) {
          const response = await fetch("../assets/models/variant-ml-hybrid-v1.json");
          if (!response.ok) throw new Error("Model unavailable");
          model = await response.json();
        }
        options.valueModel = model;
        options.modelBlendWeight = 0.10;
      } catch {
        fallback = true;
      }
    }
    const move = engine === "prototype-heuristic"
      ? ChessPlusComputer.chooseHeuristicMove(state, options)
      : ChessPlusComputer.chooseSearchMove(state, options);
    self.postMessage({move, fallback});
  } catch (error) {
    self.postMessage({error: error.message});
  }
};
