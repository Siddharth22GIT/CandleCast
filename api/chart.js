const axios = require("axios");
const { resolveCoinId } = require("./_lib/coins");

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return res.status(204).end();

  try {
    const rawCoin = req.params?.coin || req.query?.coin;
    if (!rawCoin) {
      return res.status(400).json({ error: "Missing coin parameter" });
    }

    const coinId = resolveCoinId(rawCoin);
    const days = Math.min(365, Math.max(1, parseInt(req.query?.days || "60", 10) || 60));

    const { data } = await axios.get(
      `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart`,
      {
        params: { vs_currency: "usd", days },
        timeout: 12000
      }
    );

    return res.status(200).json(data);
  } catch (err) {
    console.error("Chart API Error:", err.message);
    return res.status(502).json({ error: "Failed to fetch chart data" });
  }
};
