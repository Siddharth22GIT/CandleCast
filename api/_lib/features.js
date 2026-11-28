const axios = require("axios");
const { resolveCoinId } = require("./coins");

function rollingMean(arr, window, idx) {
  if (idx + 1 < window) return null;
  let sum = 0;
  for (let i = idx - window + 1; i <= idx; i++) sum += arr[i];
  return sum / window;
}

function rollingStdSample(arr, window, idx) {
  if (idx + 1 < window) return null;
  let sum = 0;
  for (let i = idx - window + 1; i <= idx; i++) {
    if (arr[i] === null || Number.isNaN(arr[i])) return null;
    sum += arr[i];
  }
  const mean = sum / window;
  let sq = 0;
  for (let i = idx - window + 1; i <= idx; i++) {
    const d = arr[i] - mean;
    sq += d * d;
  }
  return Math.sqrt(sq / (window - 1));
}

function computeEMA(arr, span) {
  const alpha = 2 / (span + 1);
  const ema = new Array(arr.length);
  ema[0] = arr[0];
  for (let i = 1; i < arr.length; i++) {
    ema[i] = alpha * arr[i] + (1 - alpha) * ema[i - 1];
  }
  return ema;
}

async function getLatestFeatures(coinInput) {
  const coinId = resolveCoinId(coinInput);
  const url = `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart`;
  const { data } = await axios.get(url, {
    params: { vs_currency: "usd", days: 60, interval: "daily" },
    timeout: 12000
  });

  if (!data || !Array.isArray(data.prices) || data.prices.length < 31) {
    throw new Error(`Insufficient market history for ${coinId}`);
  }

  const prices = data.prices.map((p) => Number(p[1]));
  const volumes = (data.total_volumes || []).map((v) => Number(v[1]));
  const n = prices.length;
  const last = n - 1;

  const returns = prices.map((p, i) => (i === 0 ? null : (p - prices[i - 1]) / prices[i - 1]));
  const ma7 = rollingMean(prices, 7, last);
  const ma30 = rollingMean(prices, 30, last);
  const volatility = rollingStdSample(returns, 7, last) ?? 0.02;

  // RSI (14)
  let gainSum = 0;
  let lossSum = 0;
  for (let i = last - 13; i <= last; i++) {
    const diff = prices[i] - prices[i - 1];
    if (diff > 0) gainSum += diff;
    else lossSum += -diff;
  }
  const avgGain = gainSum / 14;
  const avgLoss = lossSum / 14;
  const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  // MACD
  const ema12 = computeEMA(prices, 12);
  const ema26 = computeEMA(prices, 26);
  const macd = ema12[last] - ema26[last];

  // Volume ratio
  const volMa7 = volumes.length >= n ? rollingMean(volumes, 7, last) : null;
  const volRatio = volMa7 && volMa7 > 0 ? volumes[last] / volMa7 : 1.0;

  // Momentum
  const momentum3 = prices[last] / prices[last - 3] - 1;
  const momentum7 = prices[last] / prices[last - 7] - 1;

  return {
    coinId,
    price: prices[last],
    features: {
      return: Number((returns[last] ?? 0).toFixed(8)),
      ma7: Number(ma7.toFixed(8)),
      ma30: Number(ma30.toFixed(8)),
      volatility: Number(volatility.toFixed(8)),
      rsi: Number(rsi.toFixed(4)),
      macd: Number(macd.toFixed(8)),
      vol_ratio: Number(volRatio.toFixed(6)),
      momentum_3: Number(momentum3.toFixed(8)),
      momentum_7: Number(momentum7.toFixed(8))
    }
  };
}

module.exports = { getLatestFeatures };
