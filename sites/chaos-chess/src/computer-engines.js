(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(
      require("./engine.js"),
      require("./position-encoder.js"),
      require("./move-encoder.js")
    );
  } else {
    root.ChessPlusComputer = factory(root.ChessPlus, root.ChessPlusFeatures, root.ChessPlusMoveFeatures);
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function (engine, features, moveFeatures) {
  "use strict";

  var PIECE_VALUES = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 0
  };
  var PROMOTION_CHOICES = ["q", "r", "b", "n"];
  var WIN_SCORE = 1000000;
  var SEARCH_TIMEOUT_CODE = "SEARCH_TIMEOUT";
  var DEFAULT_MODEL_SEARCH_SCALE = 600;
  var DEFAULT_MODEL_BLEND = 1;

  function oppositeColor(color) {
    return color === "w" ? "b" : "w";
  }

  function nowMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
      return performance.now();
    }

    return Date.now();
  }

  function stateForTurn(state, color) {
    return {
      board: state.board,
      turn: color,
      rules: state.rules,
      castlingRights: state.castlingRights,
      enPassant: state.enPassant,
      fullmoveNumber: state.fullmoveNumber
    };
  }

  function parseUciMove(uci) {
    var from;
    var to;

    if (!uci || uci === "(none)" || uci.length < 4) {
      return null;
    }

    from = engine.algebraicToCoord(uci.slice(0, 2));
    to = engine.algebraicToCoord(uci.slice(2, 4));

    if (!from || !to) {
      return null;
    }

    return {
      from: from,
      to: to,
      promotion: uci.length > 4 ? uci.slice(4, 5).toLowerCase() : null
    };
  }

  function expandMoveCandidates(state) {
    var legalMoves = engine.getAllLegalMoves(state);
    var candidates = [];
    var moveIndex;
    var promotionIndex;

    for (moveIndex = 0; moveIndex < legalMoves.length; moveIndex += 1) {
      if (legalMoves[moveIndex].promotion) {
        for (promotionIndex = 0; promotionIndex < PROMOTION_CHOICES.length; promotionIndex += 1) {
          candidates.push({
            move: legalMoves[moveIndex],
            promotion: PROMOTION_CHOICES[promotionIndex]
          });
        }

        continue;
      }

      candidates.push({
        move: legalMoves[moveIndex],
        promotion: null
      });
    }

    return candidates;
  }

  function centralityBonus(x, y) {
    var dx = Math.abs(3.5 - x);
    var dy = Math.abs(3.5 - y);
    return Math.round((7 - (dx + dy)) * 4);
  }

  function pawnProgressBonus(piece, y) {
    var progress = piece.color === "w" ? 6 - y : y - 1;

    if (progress < 0) {
      return 0;
    }

    return progress * 9;
  }

  function getPieceValue(type, rules) {
    var value = PIECE_VALUES[type];

    if (!rules) {
      return value;
    }

    if (rules.kamikaze) {
      switch (type) {
        case "q":
          value = 760;
          break;
        case "r":
          value = 430;
          break;
        case "b":
        case "n":
          value = 300;
          break;
        case "p":
          value = 92;
          break;
        default:
          break;
      }
    }

    if (type === "p" && (rules.doubleDirectionPawns || rules.jumpPawns)) {
      value += 14;
    }

    if (type === "n" && rules.wrapAround) {
      value += 10;
    }

    return value;
  }

  function pieceSquareBonus(piece, x, y) {
    switch (piece.type) {
      case "p":
        return pawnProgressBonus(piece, y);
      case "n":
      case "b":
        return centralityBonus(x, y);
      case "q":
        return Math.round(centralityBonus(x, y) * 0.6);
      case "r":
        return Math.round((7 - Math.abs(3.5 - x)) * 3);
      default:
        return 0;
    }
  }

  function scoreBoard(board, perspectiveColor) {
    var score = 0;
    var index;
    var piece;
    var sign;
    var x;
    var y;
    var rules = null;

    for (index = 0; index < board.length; index += 1) {
      piece = board[index];

      if (!piece) {
        continue;
      }

      sign = piece.color === perspectiveColor ? 1 : -1;
      x = index % 8;
      y = Math.floor(index / 8);

      score += sign * getPieceValue(piece.type, rules);
      score += sign * pieceSquareBonus(piece, x, y);
    }

    return score;
  }

  function scoreBoardWithRules(state, perspectiveColor) {
    var score = 0;
    var index;
    var piece;
    var sign;
    var x;
    var y;
    var rules = state.rules;

    for (index = 0; index < state.board.length; index += 1) {
      piece = state.board[index];

      if (!piece) {
        continue;
      }

      sign = piece.color === perspectiveColor ? 1 : -1;
      x = index % 8;
      y = Math.floor(index / 8);

      score += sign * getPieceValue(piece.type, rules);
      score += sign * pieceSquareBonus(piece, x, y);
    }

    return score;
  }

  function scoreCastlingRights(state, perspectiveColor) {
    var ownRights = state.castlingRights[perspectiveColor];
    var enemyRights = state.castlingRights[oppositeColor(perspectiveColor)];

    return (
      (ownRights.k ? 12 : 0) +
      (ownRights.q ? 8 : 0) -
      (enemyRights.k ? 12 : 0) -
      (enemyRights.q ? 8 : 0)
    );
  }

  function evaluateTerminalState(state, perspectiveColor, analysis) {
    var nextAnalysis = analysis || engine.analyzeState(state);

    if (nextAnalysis.status === "checkmate") {
      return nextAnalysis.winner === perspectiveColor ? WIN_SCORE : -WIN_SCORE;
    }

    if (nextAnalysis.status === "stalemate") {
      return 0;
    }

    if (nextAnalysis.status === "invalid") {
      return state.turn === perspectiveColor ? -WIN_SCORE : WIN_SCORE;
    }

    return null;
  }

  function scoreHeuristicState(state, perspectiveColor, analysis) {
    var nextAnalysis = analysis || engine.analyzeState(state);
    var score;

    score = scoreBoardWithRules(state, perspectiveColor);
    score += scoreCastlingRights(state, perspectiveColor);
    score += (nextAnalysis.legalMoves ? nextAnalysis.legalMoves.length : 0) *
      (nextAnalysis.turn === perspectiveColor ? 2 : -2);

    if (nextAnalysis.inCheck) {
      score += nextAnalysis.turn === perspectiveColor ? -55 : 55;
    }

    return score;
  }

  function evaluateState(state, perspectiveColor, analysis) {
    var terminalScore = evaluateTerminalState(state, perspectiveColor, analysis);

    if (terminalScore !== null) {
      return terminalScore;
    }

    return scoreHeuristicState(state, perspectiveColor, analysis);
  }

  function clampPrediction(value) {
    if (value > 0.995) {
      return 0.995;
    }

    if (value < -0.995) {
      return -0.995;
    }

    return value;
  }

  function atanh(value) {
    return 0.5 * Math.log((1 + value) / (1 - value));
  }

  function normalizeModelSpec(modelSpec) {
    if (!modelSpec) {
      return null;
    }

    if (modelSpec.model) {
      return modelSpec.model;
    }

    return modelSpec;
  }

  function resolveModelFeatureEncoding(modelSpec, fallbackEncoding) {
    return fallbackEncoding ||
      (modelSpec && modelSpec.trainingConfig && modelSpec.trainingConfig.featureEncoding) ||
      (modelSpec && modelSpec.featureEncoding) ||
      "absolute";
  }

  function evaluateLinearModel(modelSpec, vector) {
    var total = Number(modelSpec.bias) || 0;
    var weights = modelSpec.weights || [];
    var index;

    for (index = 0; index < vector.length && index < weights.length; index += 1) {
      total += Number(weights[index]) * vector[index];
    }

    return total;
  }

  function evaluateMlpModel(modelSpec, vector) {
    var hiddenWeights = modelSpec.hiddenWeights || [];
    var hiddenBiases = modelSpec.hiddenBiases || [];
    var outputWeights = modelSpec.outputWeights || [];
    var outputBias = Number(modelSpec.outputBias) || 0;
    var hiddenValues = [];
    var hiddenIndex;
    var inputIndex;
    var total;

    for (hiddenIndex = 0; hiddenIndex < hiddenWeights.length; hiddenIndex += 1) {
      total = Number(hiddenBiases[hiddenIndex]) || 0;

      for (inputIndex = 0; inputIndex < vector.length && inputIndex < hiddenWeights[hiddenIndex].length; inputIndex += 1) {
        total += Number(hiddenWeights[hiddenIndex][inputIndex]) * vector[inputIndex];
      }

      hiddenValues.push(Math.tanh(total));
    }

    total = outputBias;

    for (hiddenIndex = 0; hiddenIndex < hiddenValues.length && hiddenIndex < outputWeights.length; hiddenIndex += 1) {
      total += Number(outputWeights[hiddenIndex]) * hiddenValues[hiddenIndex];
    }

    return total;
  }

  function evaluateDenseModel(modelSpec, vector) {
    var layerWeights = modelSpec.layerWeights || [];
    var layerBiases = modelSpec.layerBiases || [];
    var outputWeights = modelSpec.outputWeights || [];
    var outputBias = Number(modelSpec.outputBias) || 0;
    var activations = vector.slice();
    var layerIndex;
    var neuronIndex;
    var inputIndex;
    var nextActivations;
    var total;

    for (layerIndex = 0; layerIndex < layerWeights.length; layerIndex += 1) {
      nextActivations = [];

      for (neuronIndex = 0; neuronIndex < layerWeights[layerIndex].length; neuronIndex += 1) {
        total = Number((layerBiases[layerIndex] || [])[neuronIndex]) || 0;

        for (
          inputIndex = 0;
          inputIndex < activations.length && inputIndex < layerWeights[layerIndex][neuronIndex].length;
          inputIndex += 1
        ) {
          total += Number(layerWeights[layerIndex][neuronIndex][inputIndex]) * activations[inputIndex];
        }

        nextActivations.push(Math.tanh(total));
      }

      activations = nextActivations;
    }

    total = outputBias;

    for (inputIndex = 0; inputIndex < activations.length && inputIndex < outputWeights.length; inputIndex += 1) {
      total += Number(outputWeights[inputIndex]) * activations[inputIndex];
    }

    return total;
  }

  function evaluateModelVector(modelSpec, vector) {
    if (modelSpec.modelType === "linear") {
      return evaluateLinearModel(modelSpec, vector);
    }

    if (modelSpec.modelType === "mlp") {
      return evaluateMlpModel(modelSpec, vector);
    }

    if (modelSpec.modelType === "dense") {
      return evaluateDenseModel(modelSpec, vector);
    }

    throw new Error("Unsupported model type: " + modelSpec.modelType);
  }

  function createValueModelEvaluator(modelSpec, options) {
    var normalizedModel = normalizeModelSpec(modelSpec);
    var config = options || {};
    var scoreScale = Number(config.scoreScale) || DEFAULT_MODEL_SEARCH_SCALE;
    var featureEncoding = resolveModelFeatureEncoding(modelSpec, config.featureEncoding);
    var encoder = null;

    if (!normalizedModel) {
      return null;
    }

    if (features) {
      if (featureEncoding === "canonical" &&
        typeof features.encodeCanonicalStateVector === "function") {
        encoder = features.encodeCanonicalStateVector;
      } else if (typeof features.encodeStateVector === "function") {
        encoder = features.encodeStateVector;
      }
    }

    if (!encoder) {
      throw new Error("Position encoder is unavailable for value-model evaluation.");
    }

    return function evaluateValueModel(state, perspectiveColor) {
      var vector = encoder(state);
      var prediction;
      var engineScore;

      prediction = evaluateModelVector(normalizedModel, vector);

      engineScore = atanh(clampPrediction(prediction)) * scoreScale;

      if (state.turn !== perspectiveColor) {
        engineScore *= -1;
      }

      return engineScore;
    };
  }

  function createPolicyModelEvaluator(modelSpec, options) {
    var normalizedModel = normalizeModelSpec(modelSpec);
    var config = options || {};
    var featureEncoding = resolveModelFeatureEncoding(modelSpec, config.featureEncoding || "canonical");
    var stateVectorEncoder;

    if (!normalizedModel) {
      return null;
    }

    if (!moveFeatures || typeof moveFeatures.encodeCandidateVector !== "function") {
      throw new Error("Move encoder is unavailable for policy-model evaluation.");
    }

    if (featureEncoding === "canonical" &&
      features &&
      typeof features.encodeCanonicalStateVector === "function") {
      stateVectorEncoder = features.encodeCanonicalStateVector;
    } else if (features && typeof features.encodeStateVector === "function") {
      stateVectorEncoder = function encodeStateVectorForPolicy(state) {
        return features.encodeStateVector(state, { encoding: featureEncoding });
      };
    }

    if (!stateVectorEncoder) {
      throw new Error("Position encoder is unavailable for policy-model evaluation.");
    }

    function evaluatePolicyModel(state, candidate, policyOptions) {
      var vector = moveFeatures.encodeCandidateVector(state, candidate, {
        encoding: featureEncoding,
        legalMoveCount: policyOptions && policyOptions.legalMoveCount,
        stateVector: policyOptions && policyOptions.stateVector
      });

      return evaluateModelVector(normalizedModel, vector);
    }

    evaluatePolicyModel.prepareStateVector = function prepareStateVector(state) {
      return stateVectorEncoder(state);
    };
    evaluatePolicyModel.featureEncoding = featureEncoding;
    return evaluatePolicyModel;
  }

  function resolveLeafEvaluator(options) {
    if (options && typeof options.leafEvaluator === "function") {
      return options.leafEvaluator;
    }

    if (options && options.valueModel) {
      return createValueModelEvaluator(options.valueModel, options);
    }

    return null;
  }

  function resolveOrderingEvaluator(options) {
    if (options && typeof options.orderingEvaluator === "function") {
      return options.orderingEvaluator;
    }

    if (options && options.orderingValueModel) {
      return createValueModelEvaluator(options.orderingValueModel, options);
    }

    return null;
  }

  function resolvePolicyEvaluator(options) {
    if (options && typeof options.policyEvaluator === "function") {
      return options.policyEvaluator;
    }

    if (options && options.policyModel) {
      return createPolicyModelEvaluator(options.policyModel, options);
    }

    return null;
  }

  function moveBonus(move, promotionChoice, nextAnalysis, rules) {
    var bonus = 0;
    var moverValue = getPieceValue(move.piece.type, rules);

    if (move.capture) {
      bonus += Math.round(getPieceValue(move.capture.piece.type, rules) * 0.18);

      if (move.isFriendlyCapture) {
        bonus -= Math.round(getPieceValue(move.capture.piece.type, rules) * 0.22);
      } else if (rules && rules.kamikaze) {
        bonus += Math.round((getPieceValue(move.capture.piece.type, rules) - moverValue) * 0.12);
      }
    }

    if (move.isCastle) {
      bonus += 35;
    }

    if (move.crossesWrap) {
      bonus += 8;
    }

    if (promotionChoice) {
      bonus += Math.round(getPieceValue(promotionChoice, rules) * 0.14);
    }

    if (nextAnalysis.inCheck) {
      bonus += 18;
    }

    return bonus;
  }

  function compareCandidateMoves(left, right) {
    var leftText = engine.moveDescriptor(left.move, left.rules, left.promotion);
    var rightText = engine.moveDescriptor(right.move, right.rules, right.promotion);

    if (leftText < rightText) {
      return -1;
    }

    if (leftText > rightText) {
      return 1;
    }

    return 0;
  }

  function serializeCandidateEntry(candidate, score, rules) {
    return {
      move: {
        from: { x: candidate.move.from.x, y: candidate.move.from.y },
        to: { x: candidate.move.to.x, y: candidate.move.to.y },
        promotion: candidate.promotion
      },
      uci: engine.coordToAlgebraic(candidate.move.from.x, candidate.move.from.y) +
        engine.coordToAlgebraic(candidate.move.to.x, candidate.move.to.y) +
        (candidate.promotion ? String(candidate.promotion).toLowerCase() : ""),
      score: score,
      descriptor: engine.moveDescriptor(candidate.move, rules, candidate.promotion)
    };
  }

  function chooseHeuristicMove(state, options) {
    var candidates = expandMoveCandidates(state);
    var perspectiveColor = state.turn;
    var bestCandidate = null;
    var bestScore = -Infinity;
    var index;
    var nextState;
    var nextAnalysis;
    var score;

    if (candidates.length === 0) {
      return null;
    }

    for (index = 0; index < candidates.length; index += 1) {
      nextState = engine.applyMove(state, candidates[index].move, candidates[index].promotion);
      nextAnalysis = engine.analyzeState(nextState);
      score = evaluateState(nextState, perspectiveColor, nextAnalysis, 1);
      score += moveBonus(candidates[index].move, candidates[index].promotion, nextAnalysis, state.rules);

      if (!bestCandidate || score > bestScore) {
        bestCandidate = candidates[index];
        bestScore = score;
        continue;
      }

      if (score === bestScore &&
        compareCandidateMoves(
          { move: candidates[index].move, promotion: candidates[index].promotion, rules: state.rules },
          { move: bestCandidate.move, promotion: bestCandidate.promotion, rules: state.rules }
        ) < 0) {
        bestCandidate = candidates[index];
      }
    }

    return {
      from: { x: bestCandidate.move.from.x, y: bestCandidate.move.from.y },
      to: { x: bestCandidate.move.to.x, y: bestCandidate.move.to.y },
      promotion: bestCandidate.promotion
    };
  }

  function candidateEquals(left, right) {
    return Boolean(
      left &&
      right &&
      left.move.from.x === right.move.from.x &&
      left.move.from.y === right.move.from.y &&
      left.move.to.x === right.move.to.x &&
      left.move.to.y === right.move.to.y &&
      left.promotion === right.promotion
    );
  }

  function pieceKey(piece) {
    if (!piece) {
      return ".";
    }

    return piece.color === "w" ? piece.type.toUpperCase() : piece.type;
  }

  function stateKey(state) {
    var boardKey = "";
    var index;
    var rules = state.rules;

    for (index = 0; index < state.board.length; index += 1) {
      boardKey += pieceKey(state.board[index]);
    }

    return [
      state.turn,
      state.castlingRights.w.k ? "1" : "0",
      state.castlingRights.w.q ? "1" : "0",
      state.castlingRights.b.k ? "1" : "0",
      state.castlingRights.b.q ? "1" : "0",
      state.enPassant ? engine.coordToAlgebraic(state.enPassant.x, state.enPassant.y) : "-",
      rules.friendlyFire ? "1" : "0",
      rules.kamikaze ? "1" : "0",
      rules.wrapAround ? "1" : "0",
      rules.doubleDirectionPawns ? "1" : "0",
      rules.jumpPawns ? "1" : "0",
      boardKey
    ].join("|");
  }

  function createSearchTimeoutError() {
    var error = new Error("Search timed out.");

    error.code = SEARCH_TIMEOUT_CODE;
    return error;
  }

  function isSearchTimeout(error) {
    return Boolean(error && error.code === SEARCH_TIMEOUT_CODE);
  }

  function softmax(values) {
    var maxValue;
    var exponentials;
    var total;

    if (!Array.isArray(values) || values.length === 0) {
      return [];
    }

    maxValue = values.reduce(function selectMax(currentMax, value) {
      return value > currentMax ? value : currentMax;
    }, -Infinity);
    exponentials = values.map(function mapExponential(value) {
      return Math.exp(value - maxValue);
    });
    total = exponentials.reduce(function sumExponentials(sum, value) {
      return sum + value;
    }, 0);

    if (!Number.isFinite(total) || total <= 0) {
      return values.map(function uniformProbability() {
        return 1 / values.length;
      });
    }

    return exponentials.map(function normalize(value) {
      return value / total;
    });
  }

  function checkSearchBudget(context) {
    context.nodes += 1;

    if (context.deadlineMs &&
      (context.nodes & 127) === 0 &&
      nowMs() >= context.deadlineMs) {
      throw createSearchTimeoutError();
    }
  }

  function orderingScore(candidate, rules, preferredCandidate) {
    var score = 0;
    var moverValue = getPieceValue(candidate.move.piece.type, rules);

    if (preferredCandidate && candidateEquals(candidate, preferredCandidate)) {
      score += 500000;
    }

    if (candidate.move.capture) {
      score += 2500 + (getPieceValue(candidate.move.capture.piece.type, rules) * 12) - moverValue;

      if (candidate.move.isFriendlyCapture) {
        score -= 3200 + (getPieceValue(candidate.move.capture.piece.type, rules) * 6);
      } else if (rules.kamikaze) {
        score += getPieceValue(candidate.move.capture.piece.type, rules) - moverValue;
      }
    }

    if (candidate.promotion) {
      score += 1800 + getPieceValue(candidate.promotion, rules);
    }

    if (candidate.move.isCastle) {
      score += 420;
    }

    if (candidate.move.crossesWrap) {
      score += 45;
    }

    return score;
  }

  function scoreCandidatesForOrdering(state, candidates, preferredCandidate) {
    var rules = state.rules;
    var scoredCandidates = candidates.map(function scoreCandidate(candidate) {
      return {
        candidate: candidate,
        score: orderingScore(candidate, rules, preferredCandidate)
      };
    });

    scoredCandidates.sort(function compareScoredCandidates(left, right) {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return compareCandidateMoves(
        { move: left.candidate.move, promotion: left.candidate.promotion, rules: rules },
        { move: right.candidate.move, promotion: right.candidate.promotion, rules: rules }
      );
    });

    return scoredCandidates;
  }

  function applyPolicyAdjustments(state, scoredCandidates, legalMoveCount, context) {
    var rules = state.rules;
    var shortlistSize;
    var policyLegalMoveCount;
    var preparedPolicyVector = null;
    var scoredShortlist = [];
    var policyProbabilities;
    var sortedProbabilities;
    var confidenceGap;
    var uniformProbability;

    if (!context ||
      !context.policyEvaluator ||
      context.policyWeight === 0 ||
      scoredCandidates.length === 0) {
      return scoredCandidates;
    }

    shortlistSize = Math.min(scoredCandidates.length, context.policyTopK);

    if (shortlistSize <= 0) {
      return scoredCandidates;
    }

    if (typeof context.policyEvaluator.prepareStateVector === "function") {
      preparedPolicyVector = context.policyEvaluator.prepareStateVector(state);
    }

    policyLegalMoveCount = context.policyUseShortlistCount ? shortlistSize : legalMoveCount;

    scoredCandidates.slice(0, shortlistSize).forEach(function scorePolicyCandidate(entry) {
      var policyScore = context.policyEvaluator(state, entry.candidate, {
        legalMoveCount: policyLegalMoveCount,
        stateVector: preparedPolicyVector
      });

      if (Number.isFinite(policyScore)) {
        scoredShortlist.push({
          entry: entry,
          policyScore: policyScore
        });
      }
    });

    if (scoredShortlist.length === 0) {
      return scoredCandidates;
    }

    if (context.policyUseSoftmax) {
      policyProbabilities = softmax(scoredShortlist.map(function selectPolicyScore(item) {
        return item.policyScore;
      }));
      sortedProbabilities = policyProbabilities.slice().sort(function compareProbabilities(left, right) {
        return right - left;
      });
      confidenceGap = (sortedProbabilities[0] || 0) - (sortedProbabilities[1] || 0);

      if (confidenceGap < context.policyConfidenceThreshold) {
        return scoredCandidates;
      }

      uniformProbability = 1 / scoredShortlist.length;
      scoredShortlist.forEach(function applyPolicyProbability(item, index) {
        item.entry.score += (policyProbabilities[index] - uniformProbability) * context.policyWeight;
      });
    } else {
      scoredShortlist.forEach(function applyRawPolicyScore(item) {
        item.entry.score += item.policyScore * context.policyWeight;
      });
    }

    scoredCandidates.sort(function comparePolicyAdjustedCandidates(left, right) {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return compareCandidateMoves(
        { move: left.candidate.move, promotion: left.candidate.promotion, rules: rules },
        { move: right.candidate.move, promotion: right.candidate.promotion, rules: rules }
      );
    });

    return scoredCandidates;
  }

  function orderCandidates(state, candidates, preferredCandidate, context, ply) {
    var rules = state.rules;
    var maximizing = !context || state.turn === context.rootColor;
    var orderingWeight = context ? context.orderingWeight : 0;
    var policyWeight = context ? context.policyWeight : 0;
    var policyMaxPly = context ? context.policyMaxPly : Infinity;
    var scoredCandidates = scoreCandidatesForOrdering(state, candidates, preferredCandidate).map(function cloneEntry(entry) {
      var score = entry.score;
      var nextState;
      var modelScore;

      if (context && context.orderingEvaluator && orderingWeight !== 0) {
        nextState = engine.applyMove(state, entry.candidate.move, entry.candidate.promotion);
        modelScore = context.orderingEvaluator(nextState, context.rootColor);

        if (Number.isFinite(modelScore)) {
          score += (maximizing ? 1 : -1) * modelScore * orderingWeight;
        }
      }

      return {
        candidate: entry.candidate,
        score: score
      };
    });

    scoredCandidates.sort(function compareCandidates(left, right) {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return compareCandidateMoves(
        { move: left.candidate.move, promotion: left.candidate.promotion, rules: rules },
        { move: right.candidate.move, promotion: right.candidate.promotion, rules: rules }
      );
    });

    if (context &&
      context.policyEvaluator &&
      policyWeight !== 0 &&
      ply <= policyMaxPly) {
      applyPolicyAdjustments(state, scoredCandidates, candidates.length, context);
    }

    return scoredCandidates.map(function unwrapCandidate(entry) {
      return entry.candidate;
    });
  }

  function resolveMaxDepth(candidateCount, options) {
    var explicitDepth = Number(options && (options.maxDepth || options.depth));
    var moveTime = Number(options && options.moveTime) || 0;

    if (explicitDepth > 0) {
      return explicitDepth;
    }

    if (candidateCount <= 8 && moveTime >= 900) {
      return 5;
    }

    if (candidateCount <= 16 && moveTime >= 500) {
      return 4;
    }

    return 3;
  }

  function createSearchContext(state, candidateCount, options, leafEvaluator, orderingEvaluator, policyEvaluator) {
    var moveTime = Number(options && options.moveTime) || 0;
    var blendWeight = Number(options && options.modelBlendWeight);
    var orderingWeight = Number(options && options.orderingWeight);
    var policyWeight = Number(options && options.policyWeight);
    var policyMaxPly = Number(options && options.policyMaxPly);
    var policyTopK = Number(options && options.policyTopK);
    var policyUseSoftmax = Boolean(options && options.policyUseSoftmax);
    var policyConfidenceThreshold = Number(options && options.policyConfidenceThreshold);
    var policyUseShortlistCount = Boolean(options && options.policyUseShortlistCount);

    if (!Number.isFinite(blendWeight)) {
      blendWeight = DEFAULT_MODEL_BLEND;
    }

    if (!Number.isFinite(orderingWeight)) {
      orderingWeight = 0.0025;
    }

    if (!Number.isFinite(policyWeight)) {
      policyWeight = 140;
    }

    if (!Number.isFinite(policyMaxPly)) {
      policyMaxPly = Infinity;
    }

    if (!Number.isFinite(policyTopK)) {
      policyTopK = Infinity;
    }

    if (!Number.isFinite(policyConfidenceThreshold)) {
      policyConfidenceThreshold = 0;
    }

    return {
      rootColor: state.turn,
      deadlineMs: moveTime > 0 ? nowMs() + Math.max(40, moveTime - 5) : null,
      maxDepth: resolveMaxDepth(candidateCount, options),
      nodes: 0,
      transposition: new Map(),
      leafEvaluator: leafEvaluator,
      modelBlendWeight: Math.max(0, Math.min(1, blendWeight)),
      orderingEvaluator: orderingEvaluator,
      orderingWeight: orderingWeight,
      policyEvaluator: policyEvaluator,
      policyWeight: policyWeight,
      policyMaxPly: policyMaxPly,
      policyTopK: policyTopK,
      policyUseSoftmax: policyUseSoftmax,
      policyConfidenceThreshold: Math.max(0, policyConfidenceThreshold),
      policyUseShortlistCount: policyUseShortlistCount
    };
  }

  function evaluateLeafState(state, context, analysis) {
    var terminalScore = evaluateTerminalState(state, context.rootColor, analysis);
    var modelScore;
    var heuristicScore;

    if (terminalScore !== null) {
      return terminalScore;
    }

    heuristicScore = scoreHeuristicState(state, context.rootColor, analysis);

    if (!context.leafEvaluator) {
      return heuristicScore;
    }

    modelScore = context.leafEvaluator(state, context.rootColor, analysis);

    if (!Number.isFinite(modelScore)) {
      return heuristicScore;
    }

    if (context.modelBlendWeight >= 1) {
      return modelScore;
    }

    if (context.modelBlendWeight <= 0) {
      return heuristicScore;
    }

    return (modelScore * context.modelBlendWeight) + (heuristicScore * (1 - context.modelBlendWeight));
  }

  function alphaBeta(state, depth, alpha, beta, context, ply) {
    var key;
    var cached;
    var analysis;
    var candidates;
    var index;
    var nextState;
    var bestScore;
    var childScore;
    var maximizing = state.turn === context.rootColor;

    checkSearchBudget(context);
    key = stateKey(state);
    cached = context.transposition.get(key);

    if (cached && cached.depth >= depth) {
      return cached.score;
    }

    analysis = engine.analyzeState(state);

    if (depth <= 0 || analysis.status !== "active") {
      bestScore = evaluateLeafState(state, context, analysis);
      context.transposition.set(key, {
        depth: depth,
        score: bestScore
      });
      return bestScore;
    }

    candidates = orderCandidates(state, expandMoveCandidates(state), null, context, ply);

    if (candidates.length === 0) {
      bestScore = evaluateLeafState(state, context, analysis);
      context.transposition.set(key, {
        depth: depth,
        score: bestScore
      });
      return bestScore;
    }

    bestScore = maximizing ? -Infinity : Infinity;

    for (index = 0; index < candidates.length; index += 1) {
      nextState = engine.applyMove(state, candidates[index].move, candidates[index].promotion);
      childScore = alphaBeta(nextState, depth - 1, alpha, beta, context, ply + 1);

      if (maximizing) {
        if (childScore > bestScore) {
          bestScore = childScore;
        }

        if (bestScore > alpha) {
          alpha = bestScore;
        }
      } else {
        if (childScore < bestScore) {
          bestScore = childScore;
        }

        if (bestScore < beta) {
          beta = bestScore;
        }
      }

      if (beta <= alpha) {
        break;
      }
    }

    context.transposition.set(key, {
      depth: depth,
      score: bestScore
    });
    return bestScore;
  }

  function selectBestCandidate(state, scoredCandidates, fallbackCandidate) {
    var bestCandidate = null;
    var bestScore = -Infinity;
    var index;
    var candidateScore;

    for (index = 0; index < scoredCandidates.length; index += 1) {
      candidateScore = scoredCandidates[index].score;

      if (!bestCandidate || candidateScore > bestScore) {
        bestCandidate = scoredCandidates[index].candidate;
        bestScore = candidateScore;
        continue;
      }

      if (candidateScore === bestScore &&
        compareCandidateMoves(
          { move: scoredCandidates[index].candidate.move, promotion: scoredCandidates[index].candidate.promotion, rules: state.rules },
          { move: bestCandidate.move, promotion: bestCandidate.promotion, rules: state.rules }
        ) < 0) {
        bestCandidate = scoredCandidates[index].candidate;
      }
    }

    return {
      candidate: bestCandidate || fallbackCandidate || null,
      score: bestCandidate ? bestScore : null
    };
  }

  function searchPosition(state, options) {
    var candidates = expandMoveCandidates(state);
    var heuristicChoice;
    var heuristicCandidate = null;
    var context;
    var completedBestCandidate = null;
    var completedBestScore = null;
    var completedDepth = 0;
    var depth;
    var orderedCandidates;
    var scoredCandidates;
    var candidateIndex;
    var nextState;
    var nextAnalysis;
    var score;
    var bestSelection;
    var leafEvaluator;
    var orderingEvaluator;
    var policyEvaluator;
    var completedRootScores = null;

    if (candidates.length === 0) {
      return null;
    }

    heuristicChoice = chooseHeuristicMove(state, options);

    if (heuristicChoice) {
      for (candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += 1) {
        if (candidates[candidateIndex].move.from.x === heuristicChoice.from.x &&
          candidates[candidateIndex].move.from.y === heuristicChoice.from.y &&
          candidates[candidateIndex].move.to.x === heuristicChoice.to.x &&
          candidates[candidateIndex].move.to.y === heuristicChoice.to.y &&
          candidates[candidateIndex].promotion === heuristicChoice.promotion) {
          heuristicCandidate = candidates[candidateIndex];
          break;
        }
      }
    }

    leafEvaluator = resolveLeafEvaluator(options);
    orderingEvaluator = resolveOrderingEvaluator(options);
    policyEvaluator = resolvePolicyEvaluator(options);
    context = createSearchContext(state, candidates.length, options, leafEvaluator, orderingEvaluator, policyEvaluator);

    for (depth = 1; depth <= context.maxDepth; depth += 1) {
      try {
        orderedCandidates = orderCandidates(state, candidates, completedBestCandidate || heuristicCandidate, context, 0);
        scoredCandidates = [];

        for (candidateIndex = 0; candidateIndex < orderedCandidates.length; candidateIndex += 1) {
          checkSearchBudget(context);
          nextState = engine.applyMove(state, orderedCandidates[candidateIndex].move, orderedCandidates[candidateIndex].promotion);
          nextAnalysis = engine.analyzeState(nextState);
          score = alphaBeta(nextState, depth - 1, -Infinity, Infinity, context, 1);
          score += moveBonus(
            orderedCandidates[candidateIndex].move,
            orderedCandidates[candidateIndex].promotion,
            nextAnalysis,
            state.rules
          );
          scoredCandidates.push({
            candidate: orderedCandidates[candidateIndex],
            score: score
          });
        }

        bestSelection = selectBestCandidate(state, scoredCandidates, heuristicCandidate);
        completedBestCandidate = bestSelection.candidate;
        completedBestScore = bestSelection.score;
        completedDepth = depth;
        completedRootScores = scoredCandidates.slice();
      } catch (error) {
        if (isSearchTimeout(error)) {
          break;
        }

        throw error;
      }
    }

    if (!completedBestCandidate) {
      return {
        move: heuristicChoice,
        score: null,
        depth: 0,
        nodes: context.nodes,
        fallback: "heuristic"
      };
    }

    return {
      move: {
        from: { x: completedBestCandidate.move.from.x, y: completedBestCandidate.move.from.y },
        to: { x: completedBestCandidate.move.to.x, y: completedBestCandidate.move.to.y },
        promotion: completedBestCandidate.promotion
      },
      score: completedBestScore,
      depth: completedDepth,
      nodes: context.nodes,
      fallback: null,
      rootCandidates: options && options.includeRootScores && completedRootScores
        ? completedRootScores.map(function mapRootCandidate(entry) {
          return serializeCandidateEntry(entry.candidate, entry.score, state.rules);
        })
        : null
    };
  }

  function chooseSearchMove(state, options) {
    var result = searchPosition(state, options);

    return result ? result.move : null;
  }

  function rankRootCandidates(state, options) {
    var topK = Number(options && options.topK);
    var candidates = expandMoveCandidates(state);
    var scored = scoreCandidatesForOrdering(state, candidates, null);
    var limit = Number.isFinite(topK) && topK > 0 ? Math.min(scored.length, topK) : scored.length;

    return scored.slice(0, limit).map(function mapScoredCandidate(entry) {
      return serializeCandidateEntry(entry.candidate, entry.score, state.rules);
    });
  }

  function StockfishAdapter(options) {
    var config = options || {};

    this.classicEngine = config.classicEngine;
  }

  StockfishAdapter.prototype.init = function init() {
    return this.classicEngine ? this.classicEngine.init() : Promise.resolve();
  };

  StockfishAdapter.prototype.requestMove = function requestMove(game, options) {
    var self = this;

    if (!self.classicEngine) {
      return Promise.resolve(null);
    }

    return self.classicEngine.requestBestMove(game.getUciMoves(), options).then(parseUciMove);
  };

  StockfishAdapter.prototype.reset = function reset() {
    if (this.classicEngine) {
      this.classicEngine.reset();
    }
  };

  StockfishAdapter.prototype.getInfo = function getInfo() {
    return {
      id: "classic-stockfish",
      label: "Stockfish",
      family: "classic-search",
      supportsRules: function supportsRules(rules) {
        return engine.isClassicRules(rules);
      }
    };
  };

  function HeuristicVariantEngine() {
    this.requestToken = 0;
  }

  HeuristicVariantEngine.prototype.init = function init() {
    return Promise.resolve();
  };

  HeuristicVariantEngine.prototype.requestMove = function requestMove(game, options) {
    var self = this;
    var token = self.requestToken + 1;

    self.requestToken = token;

    return Promise.resolve().then(function chooseMoveAsync() {
      if (token !== self.requestToken) {
        return null;
      }

      return chooseHeuristicMove(game.state, options);
    });
  };

  HeuristicVariantEngine.prototype.reset = function reset() {
    this.requestToken += 1;
  };

  HeuristicVariantEngine.prototype.getInfo = function getInfo() {
    return {
      id: "prototype-heuristic",
      label: "Heuristic Baseline",
      family: "variant-heuristic",
      supportsRules: function supportsRules() {
        return true;
      }
    };
  };

  function SearchVariantEngine() {
    this.requestToken = 0;
  }

  SearchVariantEngine.prototype.init = function init() {
    return Promise.resolve();
  };

  SearchVariantEngine.prototype.requestMove = function requestMove(game, options) {
    var self = this;
    var token = self.requestToken + 1;

    self.requestToken = token;

    return new Promise(function resolveSearchMove(resolve, reject) {
      setTimeout(function runSearch() {
        if (token !== self.requestToken) {
          resolve(null);
          return;
        }

        try {
          resolve(chooseSearchMove(game.state, options));
        } catch (error) {
          reject(error);
        }
      }, 0);
    });
  };

  SearchVariantEngine.prototype.reset = function reset() {
    this.requestToken += 1;
  };

  SearchVariantEngine.prototype.getInfo = function getInfo() {
    return {
      id: "variant-search-prototype",
      label: "Variant Search",
      family: "variant-search",
      supportsRules: function supportsRules() {
        return true;
      }
    };
  };

  function ModelVariantEngine(options) {
    var config = options || {};

    this.requestToken = 0;
    this.valueModel = config.valueModel || null;
    this.orderingValueModel = config.orderingValueModel || null;
    this.policyModel = config.policyModel || null;
    this.modelBlendWeight = Number(config.modelBlendWeight);
    this.orderingWeight = Number(config.orderingWeight);
    this.policyWeight = Number(config.policyWeight);
    this.policyMaxPly = Number(config.policyMaxPly);
    this.policyTopK = Number(config.policyTopK);
    this.policyUseSoftmax = Boolean(config.policyUseSoftmax);
    this.policyConfidenceThreshold = Number(config.policyConfidenceThreshold);
    this.policyUseShortlistCount = Boolean(config.policyUseShortlistCount);
    this.label = config.label || "Model Search";
    this.id = config.id || "variant-model-search";
    this.supportsRulesFn = typeof config.supportsRules === "function" ? config.supportsRules : null;
  }

  ModelVariantEngine.prototype.init = function init() {
    return Promise.resolve();
  };

  ModelVariantEngine.prototype.requestMove = function requestMove(game, options) {
    var self = this;
    var token = self.requestToken + 1;
    var mergedOptions = options || {};

    self.requestToken = token;

    return new Promise(function resolveModelSearchMove(resolve, reject) {
      setTimeout(function runModelSearch() {
        if (token !== self.requestToken) {
          resolve(null);
          return;
        }

        try {
          resolve(chooseSearchMove(game.state, {
            moveTime: mergedOptions.moveTime,
            maxDepth: mergedOptions.maxDepth,
            valueModel: self.valueModel,
            modelBlendWeight: self.modelBlendWeight,
            orderingValueModel: self.orderingValueModel,
            orderingWeight: self.orderingWeight,
            policyModel: self.policyModel,
            policyWeight: self.policyWeight,
            policyMaxPly: self.policyMaxPly,
            policyTopK: self.policyTopK,
            policyUseSoftmax: self.policyUseSoftmax,
            policyConfidenceThreshold: self.policyConfidenceThreshold,
            policyUseShortlistCount: self.policyUseShortlistCount
          }));
        } catch (error) {
          reject(error);
        }
      }, 0);
    });
  };

  ModelVariantEngine.prototype.reset = function reset() {
    this.requestToken += 1;
  };

  ModelVariantEngine.prototype.getInfo = function getInfo() {
    var self = this;

    return {
      id: self.id,
      label: self.label,
      family: "variant-hybrid",
      supportsRules: function supportsRules(rules) {
        if (self.supportsRulesFn) {
          return self.supportsRulesFn(rules);
        }

        return true;
      }
    };
  };

  return {
    PIECE_VALUES: PIECE_VALUES,
    StockfishAdapter: StockfishAdapter,
    HeuristicVariantEngine: HeuristicVariantEngine,
    SearchVariantEngine: SearchVariantEngine,
    ModelVariantEngine: ModelVariantEngine,
    parseUciMove: parseUciMove,
    expandMoveCandidates: expandMoveCandidates,
    evaluateState: evaluateState,
    createPolicyModelEvaluator: createPolicyModelEvaluator,
    scoreHeuristicState: scoreHeuristicState,
    createValueModelEvaluator: createValueModelEvaluator,
    chooseHeuristicMove: chooseHeuristicMove,
    chooseSearchMove: chooseSearchMove,
    softmax: softmax,
    applyPolicyAdjustments: applyPolicyAdjustments,
    rankRootCandidates: rankRootCandidates,
    searchPosition: searchPosition
  };
}));
