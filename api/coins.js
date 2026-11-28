const axios = require("axios");

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return res.status(204).end();

  try {
    const { data } = await axios.get("https://api.coingecko.com/api/v3/coins/list", {
      timeout: 12000
    });
    return res.status(200).json(data);
  } catch (err) {
    console.error("Coin list error:", err.message);
    return res.status(502).json({ error: "Failed to fetch coins" });
  }
};
