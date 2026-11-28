const fs = require("fs");
const path = require("path");

let cachedModel = null;

function loadModel() {
  if (cachedModel) return cachedModel;
  const modelPath = path.join(__dirname, "..", "_model", "crypto_xgb.json");
  const raw = JSON.parse(fs.readFileSync(modelPath, "utf8"));
  const learner = raw.learner;
  const baseScoreRaw = learner.learner_model_param.base_score;
  const baseScoreStr = Array.isArray(baseScoreRaw) ? baseScoreRaw[0] : baseScoreRaw;
  const baseScore = parseFloat(String(baseScoreStr).replace(/[\[\]]/g, ""));
  // XGBoost binary:logistic uses logit(base_score) as initial margin
  const baseMargin = Math.log(baseScore / (1 - baseScore));
  const featureNames = learner.feature_names || [
    "return",
    "ma7",
    "ma30",
    "volatility",
    "rsi",
    "macd",
    "vol_ratio",
    "momentum_3",
    "momentum_7"
  ];
  const trees = learner.gradient_booster.model.trees;
  cachedModel = { baseMargin, featureNames, trees };
  return cachedModel;
}

function evalTree(tree, featureVec) {
  let node = 0;
  const left = tree.left_children;
  const right = tree.right_children;
  const splitIdx = tree.split_indices;
  const splitCond = tree.split_conditions;
  const defaultLeft = tree.default_left;
  const baseWeights = tree.base_weights;

  while (left[node] !== -1) {
    const fIdx = splitIdx[node];
    const val = featureVec[fIdx];
    if (val === null || val === undefined || Number.isNaN(val)) {
      node = defaultLeft[node] ? left[node] : right[node];
    } else if (val < splitCond[node]) {
      node = left[node];
    } else {
      node = right[node];
    }
  }
  return baseWeights[node];
}

function predictProbability(featuresDict) {
  const { baseMargin, featureNames, trees } = loadModel();
  const vec = featureNames.map((name) => {
    const v = Number(featuresDict[name]);
    return Number.isFinite(v) ? v : 0;
  });

  let margin = baseMargin;
  for (let i = 0; i < trees.length; i++) {
    margin += evalTree(trees[i], vec);
  }
  return 1 / (1 + Math.exp(-margin));
}

function predictSignal(featuresDict) {
  const prob = predictProbability(featuresDict);
  let signal = "SELL";
  if (prob > 0.75) signal = "STRONG BUY";
  else if (prob > 0.6) signal = "BUY";
  else if (prob > 0.5) signal = "WEAK BUY";

  const buyPct = Number((prob * 100).toFixed(1));
  const sellPct = Number(((1 - prob) * 75).toFixed(1));
  const holdPct = Number(Math.max(0, 100 - buyPct - sellPct).toFixed(1));

  return {
    signal,
    confidence: Number(prob.toFixed(6)),
    probas: {
      buy: buyPct,
      sell: sellPct,
      hold: holdPct
    }
  };
}

module.exports = { predictProbability, predictSignal };
