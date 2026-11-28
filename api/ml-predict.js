const { predictSignal } = require("./_lib/xgb");
const { getLatestFeatures } = require("./_lib/features");

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = req.body || {};

    // If caller passed a coin name/symbol, fetch live 60d market features from CoinGecko
    if (body.coin && !body.features) {
      const { coinId, price, features } = await getLatestFeatures(body.coin);
      const prediction = predictSignal(features);
      return res.status(200).json({
        coin: coinId,
        price,
        features,
        prediction
      });
    }

    // Direct feature-vector prediction (supports either { features: {...} } or flat feature dict)
    const features = body.features || body;
    const prediction = predictSignal(features);
    return res.status(200).json({
      coin: body.coin || null,
      features,
      prediction
    });
  } catch (err) {
    console.error("ML Predict Error:", err.message);
    return res.status(500).json({ error: err.message || "ML prediction failed" });
  }
};
