const OpenAI = require("openai");

function buildFallbackReport(meta = {}) {
  const coin = (meta.coin || "ASSET").toUpperCase();
  const price = Number(meta.price) || 0;
  const signal = (meta.signal || "HOLD").toUpperCase();
  const confidence = meta.confidence || "N/A";
  const amount = Number(meta.amount) || 0;
  const position = meta.position || "not_bought";
  const rsi = meta.rsi !== undefined && meta.rsi !== null ? Number(meta.rsi) : null;

  const verdict = signal.includes("BUY") ? "BUY" : signal.includes("SELL") ? "SELL" : "HOLD";
  const opt = price ? (price * (verdict === "SELL" ? 1.06 : 1.18)).toFixed(price >= 1 ? 2 : 6) : "";
  const base = price ? (price * (verdict === "SELL" ? 0.96 : 1.05)).toFixed(price >= 1 ? 2 : 6) : "";
  const bear = price ? (price * (verdict === "SELL" ? 0.85 : 0.91)).toFixed(price >= 1 ? 2 : 6) : "";

  const posText =
    position === "already_bought"
      ? "existing position management"
      : position === "partial"
      ? "scaling an existing allocation"
      : "evaluating a fresh entry";

  return JSON.stringify({
    headline: `${coin} registers a ${signal} signal (${confidence}) at $${price.toLocaleString()} for ${posText}.`,
    summary: `CandleCast's XGBoost classifier evaluated ${coin}'s latest 60-day momentum, moving average spread, volatility, and RSI profile and returned a ${signal} signal with ${confidence} confidence. ${amount > 0 ? `For an allocation of $${amount.toLocaleString()}, disciplined position sizing and stop-loss placement remain essential.` : "Consider sizing any position according to your risk tolerance."}`,
    market_context: `${coin} is currently trading at $${price.toLocaleString()}. ${rsi !== null ? `14-day RSI sits at ${rsi.toFixed(1)} (${rsi < 30 ? "oversold territory" : rsi > 70 ? "overbought territory" : "neutral momentum zone"}).` : "Short-term momentum and volume ratios are factored into the model output."}`,
    technical_analysis: `The 9-feature XGBoost ensemble weighs 7-day vs 30-day moving averages, MACD divergence, 3-day/7-day price momentum, and volume ratio. Current readings support a ${verdict} stance.`,
    risk_assessment: `Digital assets exhibit elevated intraday volatility. Sudden macro shifts, liquidity sweeps, or BTC correlation spikes can invalidate short-term technical setups.`,
    action_plan:
      verdict === "BUY"
        ? `Consider staggered entries near support rather than a single market order, and define a clear invalidation level below recent swing lows.`
        : verdict === "SELL"
        ? `Consider trimming exposure or tightening trailing stops to protect capital until momentum and MA7/MA30 alignment recover.`
        : `Maintain current exposure or stay on the sidelines while waiting for a higher-conviction breakout with volume confirmation.`,
    verdict,
    conclusions: [
      `XGBoost signal is ${signal} (${confidence} confidence) at $${price.toLocaleString()}.`,
      `Strategy tailored for ${posText}${amount > 0 ? ` with $${amount.toLocaleString()} capital` : ""}.`,
      `Configure GROQ_API_KEY in Vercel Environment Variables to enable Llama 3.3 70B narrative synthesis.`
    ],
    optimistic_target: opt,
    base_target: base,
    bearish_target: bear
  });
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { prompt, meta } = req.body || {};

  if (!process.env.GROQ_API_KEY) {
    return res.status(200).json({
      text: buildFallbackReport(meta),
      provider: "local-fallback"
    });
  }

  try {
    const client = new OpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1"
    });

    const completion = await client.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7
    });

    return res.status(200).json({
      text: completion.choices[0].message.content,
      provider: "groq"
    });
  } catch (err) {
    console.error("Groq API Error:", err.message);
    return res.status(200).json({
      text: buildFallbackReport(meta),
      provider: "local-fallback"
    });
  }
};
