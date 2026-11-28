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
    const { data } = await axios.get("https://api.coingecko.com/api/v3/simple/price", {
      params: {
        ids: coinId,
        vs_currencies: "usd",
        include_24hr_change: "true",
        include_market_cap: "true",
        include_24hr_vol: "true"
      },
      timeout: 10000
    });

    if (!data || !data[coinId]) {
      return res.status(404).json({ error: "Coin not found" });
    }

    const entry = data[coinId];
    return res.status(200).json({
      coin: coinId,
      price: entry.usd,
      change_24h: entry.usd_24h_change ?? null,
      market_cap: entry.usd_market_cap ?? null,
      volume_24h: entry.usd_24h_vol ?? null
    });
  } catch (err) {
    console.error("CoinGecko Price Error:", err.message);
    return res.status(502).json({ error: "Failed to fetch live price" });
  }
};
