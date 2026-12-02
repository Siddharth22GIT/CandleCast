const PREDICTIONS = window.PREDICTIONS || {};

const COIN_COLORS = [
  '#0f6eff', '#38bdf8', '#00e5a0', '#f5a623', '#ff4d6d',
  '#818cf8', '#34d399', '#60a5fa', '#f472b6', '#fb923c'
];

function coinColor(sym) {
  const h = sym.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return COIN_COLORS[h % COIN_COLORS.length];
}

function fmtPrice(p) {
  if (p === 0 || p === null || p === undefined || Number.isNaN(Number(p))) return '$0.00';
  const n = Number(p);
  if (n >= 1000) return '$' + n.toLocaleString('en', { maximumFractionDigits: 2 });
  if (n >= 1) return '$' + n.toFixed(4);
  if (n >= 0.0001) return '$' + n.toFixed(6);
  return '$' + n.toExponential(2);
}

function fmtChange(c) {
  const n = Number(c) || 0;
  const s = n >= 0 ? '+' : '';
  return `<span class="${n >= 0 ? 'pos' : 'neg'}">${s}${n.toFixed(2)}%</span>`;
}

let currentFilter = 'ALL';
let currentCoin = null;
let currentDays = 60;
let priceChart = null;
let latestReportMeta = null;

function renderHeroStats() {
  const coins = Object.keys(PREDICTIONS);
  if (!coins.length) return;
  const buy = coins.filter((k) => PREDICTIONS[k].signal === 'BUY').length;
  const sell = coins.filter((k) => PREDICTIONS[k].signal === 'SELL').length;
  const hold = coins.filter((k) => PREDICTIONS[k].signal === 'HOLD').length;
  const avgConf = (coins.reduce((s, k) => s + PREDICTIONS[k].confidence, 0) / coins.length).toFixed(1);
  const highConf = coins.filter((k) => PREDICTIONS[k].confidence >= 65).length;

  document.getElementById('heroStats').innerHTML = `
    <div class="stat-card"><div class="stat-label">Total Coins</div><div class="stat-val white">${coins.length}</div></div>
    <div class="stat-card"><div class="stat-label">BUY Signals</div><div class="stat-val buy">${buy}</div></div>
    <div class="stat-card"><div class="stat-label">SELL Signals</div><div class="stat-val sell">${sell}</div></div>
    <div class="stat-card"><div class="stat-label">HOLD Signals</div><div class="stat-val hold">${hold}</div></div>
    <div class="stat-card"><div class="stat-label">Avg Confidence</div><div class="stat-val white">${avgConf}%</div></div>
    <div class="stat-card"><div class="stat-label">High Conf (65%+)</div><div class="stat-val white">${highConf}</div></div>
  `;
  const countEl = document.getElementById('coinCountLabel');
  if (countEl) countEl.textContent = `${coins.length} COINS`;
}

function renderList() {
  const q = (document.getElementById('searchBox')?.value || '').toLowerCase();
  const coins = Object.keys(PREDICTIONS)
    .filter((k) => {
      const d = PREDICTIONS[k];
      if (currentFilter !== 'ALL' && d.signal !== currentFilter) return false;
      if (q && !k.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => PREDICTIONS[b].confidence - PREDICTIONS[a].confidence);

  const listEl = document.getElementById('coinList');
  if (!coins.length) {
    listEl.innerHTML = '<div class="no-results">No matching coins found</div>';
    return;
  }

  listEl.innerHTML = coins
    .map((sym) => {
      const d = PREDICTIONS[sym];
      const col = coinColor(sym);
      const active = sym === currentCoin ? 'active' : '';
      return `
        <div class="coin-item ${active}" onclick="selectCoin('${sym}')">
          <div class="coin-avatar" style="background:${col}20;color:${col}">${sym.slice(0, 3)}</div>
          <div class="coin-info">
            <div class="coin-name">${sym}</div>
            <div class="coin-price">${fmtPrice(d.price)}</div>
          </div>
          <div class="coin-right">
            <div class="signal-badge ${d.signal}">${d.signal}</div>
            <div class="coin-change">${fmtChange(d.change_1d)}</div>
          </div>
        </div>`;
    })
    .join('');
}

function setFilter(f, btn) {
  currentFilter = f;
  document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  renderList();
}

document.getElementById('searchBox')?.addEventListener('input', renderList);

function scrollToMarkets() {
  document.getElementById('markets')?.scrollIntoView({ behavior: 'smooth' });
}

function handleHeroAnalyze(e) {
  e.preventDefault();
  const val = document.getElementById('heroCoinInput').value.trim().toUpperCase();
  openModal(val || 'BTC');
  if (val) generatePrediction();
}

async function fetchChartData(sym, days = 60) {
  try {
    const res = await fetch(`/api/chart/${encodeURIComponent(sym.toLowerCase())}?days=${days}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.prices) ? data.prices : [];
  } catch {
    return [];
  }
}

function selectCoin(sym) {
  currentCoin = sym;
  renderList();
  renderDetail(sym, currentDays);
  document.getElementById('rightPanel')?.classList.add('mobile-show');
}

function changeTimeframe(days) {
  currentDays = days;
  if (currentCoin) renderDetail(currentCoin, days);
}

async function refreshLiveCoin(sym) {
  const btn = document.getElementById('refreshLiveBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Syncing...';
  }
  try {
    const [priceRes, mlRes] = await Promise.all([
      fetch(`/api/price/${encodeURIComponent(sym.toLowerCase())}`).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/ml-predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coin: sym.toLowerCase() })
      }).then((r) => (r.ok ? r.json() : null))
    ]);

    if (priceRes && typeof priceRes.price === 'number') {
      PREDICTIONS[sym].price = priceRes.price;
      if (typeof priceRes.change_24h === 'number') {
        PREDICTIONS[sym].change_1d = priceRes.change_24h;
      }
    }
    if (mlRes && mlRes.prediction) {
      const p = mlRes.prediction;
      const rawSig = String(p.signal || 'HOLD').toUpperCase();
      PREDICTIONS[sym].signal = rawSig.includes('BUY') ? 'BUY' : rawSig.includes('SELL') ? 'SELL' : 'HOLD';
      PREDICTIONS[sym].confidence = Number((Number(p.confidence) * 100).toFixed(1));
      if (p.probas) PREDICTIONS[sym].probas = p.probas;
      if (mlRes.features && typeof mlRes.features.rsi === 'number') {
        PREDICTIONS[sym].rsi = mlRes.features.rsi;
      }
      PREDICTIONS[sym].last_date = new Date().toISOString().slice(0, 10);
    }
    renderHeroStats();
    renderList();
    renderDetail(sym, currentDays);
  } catch (err) {
    console.error('Live sync error:', err);
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Sync Live';
    }
  }
}

async function renderDetail(sym, days = 60) {
  const d = PREDICTIONS[sym];
  if (!d) return;
  const col = coinColor(sym);
  const sigColor = d.signal === 'BUY' ? 'var(--buy)' : d.signal === 'SELL' ? 'var(--sell)' : 'var(--hold)';
  const rsiColor = d.rsi < 30 ? 'var(--sell)' : d.rsi > 70 ? 'var(--buy)' : 'var(--hold)';
  const rsiPct = Math.min(100, Math.max(0, d.rsi));

  const rightPanel = document.getElementById('rightPanel');
  rightPanel.innerHTML = `
    <button class="btn-mini back-btn" onclick="document.getElementById('rightPanel').classList.remove('mobile-show')">
      ← Back to coins
    </button>

    <div class="detail-header">
      <div class="detail-coin-info">
        <div class="detail-avatar" style="background:${col}20;color:${col}">${sym}</div>
        <div>
          <div class="detail-name">${sym}</div>
          <div class="detail-price">${fmtPrice(d.price)} &nbsp; ${fmtChange(d.change_1d)} <span style="font-size:11px">24h</span></div>
          <div class="detail-meta">Updated: ${d.last_date}${d.has_volume ? ' · Vol + Mcap' : ''}</div>
        </div>
      </div>
      <div class="detail-signal">
        <div class="big-signal ${d.signal}">${d.signal}</div>
        <div class="conf-text">${d.confidence.toFixed(1)}% confidence</div>
        <div class="detail-actions">
          <button class="btn-mini" id="refreshLiveBtn" onclick="refreshLiveCoin('${sym}')">Sync Live</button>
          <button class="btn-mini" style="border-color:var(--blue);color:var(--cyan)" onclick="openModal('${sym}')">AI Report →</button>
        </div>
      </div>
    </div>

    <div class="chart-card">
      <div class="chart-title">
        <span>${days}-DAY PRICE CHART</span>
        <div class="tf-group">
          <button class="tf-btn ${days === 7 ? 'active' : ''}" onclick="changeTimeframe(7)">7D</button>
          <button class="tf-btn ${days === 30 ? 'active' : ''}" onclick="changeTimeframe(30)">30D</button>
          <button class="tf-btn ${days === 60 ? 'active' : ''}" onclick="changeTimeframe(60)">60D</button>
        </div>
      </div>
      <div class="chart-wrap">
        <canvas id="priceChart" aria-label="${days}-day price chart for ${sym}"></canvas>
      </div>
    </div>

    <div class="metrics-grid">
      <div class="metric-card">
        <div class="metric-label">1D CHANGE</div>
        <div class="metric-val" style="color:${d.change_1d >= 0 ? 'var(--buy)' : 'var(--sell)'}">${d.change_1d >= 0 ? '+' : ''}${d.change_1d.toFixed(2)}%</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">7D CHANGE</div>
        <div class="metric-val" style="color:${d.change_7d >= 0 ? 'var(--buy)' : 'var(--sell)'}">${d.change_7d >= 0 ? '+' : ''}${d.change_7d.toFixed(2)}%</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">RSI (14)</div>
        <div class="metric-val" style="color:${rsiColor}">${d.rsi.toFixed(1)}</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">CONFIDENCE</div>
        <div class="metric-val" style="color:${sigColor}">${d.confidence.toFixed(1)}%</div>
      </div>
    </div>

    <div class="prob-card">
      <div class="indicator-title">SIGNAL PROBABILITIES (5-DAY HORIZON)</div>
      <div class="prob-row">
        <div class="prob-label" style="color:var(--buy)">BUY</div>
        <div class="prob-bar-wrap"><div class="prob-bar buy" style="width:${d.probas.buy}%"></div></div>
        <div class="prob-pct">${d.probas.buy.toFixed(1)}%</div>
      </div>
      <div class="prob-row">
        <div class="prob-label" style="color:var(--sell)">SELL</div>
        <div class="prob-bar-wrap"><div class="prob-bar sell" style="width:${d.probas.sell}%"></div></div>
        <div class="prob-pct">${d.probas.sell.toFixed(1)}%</div>
      </div>
      <div class="prob-row">
        <div class="prob-label" style="color:var(--hold)">HOLD</div>
        <div class="prob-bar-wrap"><div class="prob-bar hold" style="width:${d.probas.hold}%"></div></div>
        <div class="prob-pct">${d.probas.hold.toFixed(1)}%</div>
      </div>
    </div>

    <div class="indicators-row">
      <div class="indicator-card">
        <div class="indicator-title">RSI GAUGE</div>
        <div class="rsi-track"><div class="rsi-needle" style="left:${rsiPct}%"></div></div>
        <div class="rsi-labels"><span>Oversold</span><span>Neutral</span><span>Overbought</span></div>
        <div style="margin-top:12px;text-align:center">
          <div class="rsi-val" style="color:${rsiColor}">${d.rsi.toFixed(1)}</div>
          <div style="font-family:var(--mono);font-size:10px;color:var(--muted);margin-top:2px">
            ${d.rsi < 30 ? 'OVERSOLD' : d.rsi > 70 ? 'OVERBOUGHT' : 'NEUTRAL'}
          </div>
        </div>
      </div>
      <div class="indicator-card">
        <div class="indicator-title">MODEL METADATA</div>
        <div class="vol-info">
          <div class="vol-row"><span class="vol-key">Classifier</span><span class="vol-v">XGBoost (300 trees)</span></div>
          <div class="vol-row"><span class="vol-key">Features</span><span class="vol-v">9 Live Indicators</span></div>
          <div class="vol-row"><span class="vol-key">Forecast Window</span><span class="vol-v">5 Days</span></div>
          <div class="vol-row"><span class="vol-key">Vol + Mcap</span><span class="vol-v" style="color:${d.has_volume ? 'var(--buy)' : 'var(--muted)'}">${d.has_volume ? 'Yes' : 'No'}</span></div>
        </div>
      </div>
    </div>

    <div class="disclaimer">
      <span>Disclaimer:</span> CandleCast is an ML-based signal tool built on historical and live market data. It does <strong>not</strong> constitute financial advice.
    </div>
  `;

  const chartData = await fetchChartData(sym, days);
  const canvas = document.getElementById('priceChart');
  if (!canvas) return;

  if (!chartData.length) {
    canvas.parentElement.innerHTML = '<div class="no-results">Live chart temporarily unavailable (CoinGecko rate limit)</div>';
    return;
  }

  const prices = chartData.map((p) => p[1]);
  const labels = chartData.map((p) => new Date(p[0]).toLocaleDateString('en', { month: 'short', day: 'numeric' }));
  const isUp = prices[prices.length - 1] >= prices[0];
  const lineColor = isUp ? '#00e5a0' : '#ff4d6d';
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 220);
  grad.addColorStop(0, lineColor + '38');
  grad.addColorStop(1, lineColor + '00');

  if (priceChart) priceChart.destroy();
  priceChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: prices,
        borderColor: lineColor,
        borderWidth: 2,
        backgroundColor: grad,
        fill: true,
        tension: 0.35,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: lineColor
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          mode: 'index',
          intersect: false,
          backgroundColor: '#0e1526',
          titleColor: '#8a96ad',
          bodyColor: '#f8fafc',
          borderColor: 'rgba(255,255,255,0.15)',
          borderWidth: 1,
          callbacks: { label: (c) => fmtPrice(c.raw) }
        }
      },
      scales: { x: { display: false }, y: { display: false } },
      interaction: { mode: 'index', intersect: false }
    }
  });
}

// ─── MODAL & AUTOCOMPLETE ────────────────────────────────────────────────────
function openModal(prefillCoin = '') {
  document.getElementById('modalOverlay').classList.remove('hidden');
  document.getElementById('reportArea').innerHTML = '';
  const input = document.getElementById('inputCoin');
  if (prefillCoin) input.value = prefillCoin;
  input.focus();
}

function closeModal() {
  document.getElementById('modalOverlay').classList.add('hidden');
  document.getElementById('suggestList').classList.remove('show');
}

function handleOverlayClick(e) {
  if (e.target === document.getElementById('modalOverlay')) closeModal();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

let highlightIdx = -1;

function handleCoinInput() {
  const q = document.getElementById('inputCoin').value.trim().toUpperCase();
  const list = document.getElementById('suggestList');
  highlightIdx = -1;
  if (!q) {
    list.classList.remove('show');
    return;
  }
  const matches = Object.keys(PREDICTIONS).filter((k) => k.startsWith(q) || k.includes(q)).slice(0, 8);
  if (!matches.length) {
    list.classList.remove('show');
    return;
  }
  list.innerHTML = matches
    .map((sym) => {
      const d = PREDICTIONS[sym];
      const sc = d.signal === 'BUY' ? 'var(--buy)' : d.signal === 'SELL' ? 'var(--sell)' : 'var(--hold)';
      return `
        <div class="suggest-item" data-sym="${sym}" onclick="pickCoin('${sym}')">
          <span><b>${sym}</b> <span style="color:var(--muted)">${fmtPrice(d.price)}</span></span>
          <span style="color:${sc};font-weight:700">${d.signal}</span>
        </div>`;
    })
    .join('');
  list.classList.add('show');
}

function handleCoinKey(e) {
  const items = document.querySelectorAll('.suggest-item');
  if (!items.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    highlightIdx = Math.min(highlightIdx + 1, items.length - 1);
    items.forEach((el, i) => el.classList.toggle('highlighted', i === highlightIdx));
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    highlightIdx = Math.max(highlightIdx - 1, 0);
    items.forEach((el, i) => el.classList.toggle('highlighted', i === highlightIdx));
  } else if (e.key === 'Enter' && highlightIdx >= 0) {
    e.preventDefault();
    pickCoin(items[highlightIdx].dataset.sym);
  }
}

function pickCoin(sym) {
  document.getElementById('inputCoin').value = sym;
  document.getElementById('suggestList').classList.remove('show');
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.coin-suggest')) {
    document.getElementById('suggestList')?.classList.remove('show');
  }
});

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonParse(text) {
  if (!text) return null;
  const cleaned = String(text).trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const s = cleaned.indexOf('{');
  const e = cleaned.lastIndexOf('}');
  if (s !== -1 && e > s) {
    try { return JSON.parse(cleaned.slice(s, e + 1)); } catch {}
  }
  return null;
}

async function generatePrediction() {
  const coin = document.getElementById('inputCoin').value.trim().toLowerCase();
  const amount = document.getElementById('inputAmount').value.trim() || '0';
  const period = document.getElementById('inputPeriod').value;
  const position = document.getElementById('inputPosition').value;
  const output = document.getElementById('reportArea');
  const btn = document.getElementById('genBtn');

  if (!coin) {
    output.innerHTML = '<p style="color:var(--sell);font-family:var(--mono);font-size:12px;margin-top:12px">Please enter a coin symbol.</p>';
    return;
  }

  btn.disabled = true;
  output.innerHTML = `
    <div class="loading-state">
      <div class="loading-dots"><span></span><span></span><span></span></div>
      <div class="loading-label">Fetching live price &amp; running XGBoost ML...</div>
    </div>`;

  try {
    const [priceData, mlData] = await Promise.all([
      fetch(`/api/price/${encodeURIComponent(coin)}`).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/ml-predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coin })
      }).then((r) => (r.ok ? r.json() : null))
    ]);

    const price = priceData?.price ?? mlData?.price ?? PREDICTIONS[coin.toUpperCase()]?.price;
    if (!price) {
      output.innerHTML = '<p style="color:var(--sell);font-family:var(--mono);font-size:12px;margin-top:12px">Invalid coin or CoinGecko rate limit reached. Try BTC, ETH, or SOL.</p>';
      btn.disabled = false;
      return;
    }

    const pred = mlData?.prediction || {};
    const rawSig = String(pred.signal || PREDICTIONS[coin.toUpperCase()]?.signal || 'HOLD').toUpperCase();
    const sigClass = rawSig.includes('BUY') ? 'BUY' : rawSig.includes('SELL') ? 'SELL' : 'HOLD';
    const confPct = pred.confidence !== undefined ? `${(Number(pred.confidence) * 100).toFixed(1)}%` : 'N/A';
    const rsiVal = mlData?.features?.rsi ?? PREDICTIONS[coin.toUpperCase()]?.rsi ?? null;

    latestReportMeta = {
      coin: coin.toUpperCase(),
      price,
      signal: rawSig,
      sigClass,
      confidence: confPct,
      amount,
      period,
      position,
      rsi: rsiVal
    };

    output.innerHTML = `
      <div class="loading-state">
        <div class="loading-dots"><span></span><span></span><span></span></div>
        <div class="loading-label">ML Signal: ${rawSig} (${confPct}) — Synthesizing AI report...</div>
      </div>`;

    const aiRes = await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        meta: latestReportMeta,
        prompt: `You are CandleCast AI. Return STRICT JSON ONLY (no markdown, no backticks):
{
  "headline": "One strong sentence",
  "summary": "Detailed summary",
  "market_context": "Current market conditions and momentum",
  "technical_analysis": "Technical interpretation of the XGBoost signal",
  "risk_assessment": "Main risks and volatility concerns",
  "action_plan": "Suggested next step for the investor",
  "verdict": "BUY or SELL or HOLD",
  "conclusions": ["Conclusion 1", "Conclusion 2", "Conclusion 3"],
  "optimistic_target": "number only",
  "base_target": "number only",
  "bearish_target": "number only"
}
Coin: ${coin.toUpperCase()}, Live Price: ${price}, ML Signal: ${rawSig} (${confPct}), RSI: ${rsiVal ?? 'N/A'}, Hold Horizon: ${period}, Investment: $${amount}, Position: ${position}.`
      })
    }).then((r) => r.json());

    const report = safeJsonParse(aiRes?.text) || {};
    output.innerHTML = renderBeautifulReport(report, latestReportMeta);
  } catch (err) {
    console.error(err);
    output.innerHTML = '<p style="color:var(--sell);font-family:var(--mono);font-size:12px;margin-top:12px">Prediction failed. Please try again.</p>';
  } finally {
    btn.disabled = false;
  }
}

function renderBeautifulReport(report, meta) {
  const verdict = String(report.verdict || meta.sigClass || 'HOLD').toUpperCase();
  const sigClass = ['BUY', 'SELL', 'HOLD'].includes(verdict) ? verdict : meta.sigClass;
  const posMap = {
    not_bought: "Haven't bought yet",
    already_bought: 'Already bought',
    partial: 'Hold some'
  };
  const posLabel = posMap[meta.position] || meta.position;
  const conclusions = Array.isArray(report.conclusions) ? report.conclusions : [];

  return `
    <div class="analysis-report" id="analysisReportCard">
      <div class="report-topbar">
        <div>
          <div class="report-kicker">Generated Analysis Report · ${escapeHtml(meta.period)}</div>
          <div class="report-title-row">
            <span class="report-pill">${escapeHtml(meta.coin)}</span>
            <span class="report-pill">${fmtPrice(meta.price)}</span>
            <span class="report-pill">${escapeHtml(posLabel)}</span>
            <span class="report-pill ${sigClass}">${escapeHtml(meta.signal)}</span>
          </div>
        </div>
        <button class="report-download-btn" onclick="downloadCurrentReport()" title="Download PDF">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>
        </button>
      </div>

      <div class="report-hero">
        <div class="report-box">
          <div class="report-kicker">Overall Verdict</div>
          <div class="report-verdict ${sigClass}">${sigClass}</div>
          <div style="font-family:var(--mono);font-size:11px;color:var(--muted);margin-top:4px">${escapeHtml(meta.confidence)} confidence</div>
          <p class="report-section-text" style="margin-top:10px">${escapeHtml(report.headline || '')}</p>
        </div>
        <div class="report-box">
          <div class="report-kicker">Trade Snapshot</div>
          <div class="report-stat-grid">
            <div class="report-stat"><div class="report-stat-label">COIN</div><div class="report-stat-val">${escapeHtml(meta.coin)}</div></div>
            <div class="report-stat"><div class="report-stat-label">PRICE</div><div class="report-stat-val">${fmtPrice(meta.price)}</div></div>
            <div class="report-stat"><div class="report-stat-label">CAPITAL</div><div class="report-stat-val">$${Number(meta.amount || 0).toLocaleString()}</div></div>
            <div class="report-stat"><div class="report-stat-label">HORIZON</div><div class="report-stat-val">${escapeHtml(meta.period)}</div></div>
          </div>
        </div>
      </div>

      <div class="report-section-grid">
        <div class="report-section-card buy"><div class="report-section-title">Market Context</div><div class="report-section-text">${escapeHtml(report.market_context || report.summary || '')}</div></div>
        <div class="report-section-card hold"><div class="report-section-title">Technical Analysis</div><div class="report-section-text">${escapeHtml(report.technical_analysis || '')}</div></div>
        <div class="report-section-card sell"><div class="report-section-title">Risk Assessment</div><div class="report-section-text">${escapeHtml(report.risk_assessment || '')}</div></div>
        <div class="report-section-card buy"><div class="report-section-title">Action Plan</div><div class="report-section-text">${escapeHtml(report.action_plan || '')}</div></div>
      </div>

      ${conclusions.length ? `
        <div class="report-section-card hold" style="margin-top:12px">
          <div class="report-section-title">Key Conclusions</div>
          <div class="report-bullets">
            ${conclusions.map((c) => `<div class="report-bullet"><span class="report-dot"></span><span>${escapeHtml(c)}</span></div>`).join('')}
          </div>
        </div>` : ''}

      ${(report.optimistic_target || report.base_target || report.bearish_target) ? `
        <div class="target-grid">
          ${report.optimistic_target ? `<div class="target-card"><div class="target-label">OPTIMISTIC TARGET</div><div class="target-value buy">$${escapeHtml(report.optimistic_target)}</div></div>` : ''}
          ${report.base_target ? `<div class="target-card"><div class="target-label">BASE TARGET</div><div class="target-value hold">$${escapeHtml(report.base_target)}</div></div>` : ''}
          ${report.bearish_target ? `<div class="target-card"><div class="target-label">BEARISH TARGET</div><div class="target-value sell">$${escapeHtml(report.bearish_target)}</div></div>` : ''}
        </div>` : ''}

      <div class="report-foot">
        <strong>Disclaimer:</strong> Informational purposes only; does not constitute financial advice.
      </div>
    </div>`;
}

async function downloadCurrentReport() {
  const source = document.getElementById('analysisReportCard');
  if (!source || !window.html2canvas || !window.jspdf) return;
  const canvas = await html2canvas(source, { scale: 2, backgroundColor: '#050811', useCORS: true });
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF('p', 'pt', 'a4');
  const w = pdf.internal.pageSize.getWidth();
  const h = (canvas.height * w) / canvas.width;
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, w, h, undefined, 'FAST');
  pdf.save(`CandleCast-${latestReportMeta?.coin || 'Report'}-Analysis.pdf`);
}

// ─── 3D REALISTIC BITCOIN (THREE.JS PBR) ─────────────────────────────────────
function initRealisticBitcoin() {
  const canvas = document.getElementById('btc3dCanvas');
  const stage = document.getElementById('btc3dStage');
  if (!canvas || !stage || !window.THREE) return;

  const THREE = window.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 7.2);
  camera.lookAt(0, 0, 0);

  function resize() {
    const w = stage.clientWidth || 400;
    const h = stage.clientHeight || 400;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  // ResizeObserver ensures Bitcoin canvas redraws when CSS layout changes stage size (mobile)
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => resize()).observe(stage);
  }

  // Procedural high-res coin face texture (diffuse + bump)
  function createFaceTextures() {
    const size = 1024;
    const diff = document.createElement('canvas');
    const bump = document.createElement('canvas');
    diff.width = bump.width = size;
    diff.height = bump.height = size;
    const dCtx = diff.getContext('2d');
    const bCtx = bump.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;

    // Brushed gold radial base
    const grad = dCtx.createRadialGradient(cx * 0.85, cy * 0.8, 30, cx, cy, size * 0.5);
    grad.addColorStop(0, '#ffe58f');
    grad.addColorStop(0.45, '#f5a623');
    grad.addColorStop(0.85, '#c97b0b');
    grad.addColorStop(1, '#8c5004');
    dCtx.fillStyle = grad;
    dCtx.fillRect(0, 0, size, size);

    // Subtle brushed metal micro-rings
    for (let r = 20; r < size * 0.49; r += 2) {
      dCtx.strokeStyle = r % 4 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
      dCtx.lineWidth = 1;
      dCtx.beginPath();
      dCtx.arc(cx, cy, r, 0, Math.PI * 2);
      dCtx.stroke();
    }

    // Bump base
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, 0, size, size);

    // Raised outer rim & concentric rings
    const rings = [
      { r: 470, w: 34, d: 'rgba(255,220,130,0.45)', b: '#dcdcdc' },
      { r: 432, w: 6, d: 'rgba(90,50,0,0.45)', b: '#353535' },
      { r: 356, w: 8, d: 'rgba(255,230,150,0.55)', b: '#c8c8c8' },
      { r: 340, w: 4, d: 'rgba(90,50,0,0.35)', b: '#404040' }
    ];
    rings.forEach((rg) => {
      dCtx.strokeStyle = rg.d;
      dCtx.lineWidth = rg.w;
      dCtx.beginPath();
      dCtx.arc(cx, cy, rg.r, 0, Math.PI * 2);
      dCtx.stroke();

      bCtx.strokeStyle = rg.b;
      bCtx.lineWidth = rg.w;
      bCtx.beginPath();
      bCtx.arc(cx, cy, rg.r, 0, Math.PI * 2);
      bCtx.stroke();
    });

    // Subtle circuit traces in inner field
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const r1 = 235;
      const r2 = i % 2 === 0 ? 320 : 285;
      [dCtx, bCtx].forEach((ctx, idx) => {
        ctx.strokeStyle = idx === 0 ? 'rgba(120,68,5,0.28)' : '#969696';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
        ctx.stroke();

        ctx.fillStyle = idx === 0 ? 'rgba(255,225,140,0.5)' : '#b8b8b8';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2, 5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Rim tick marks
    for (let i = 0; i < 72; i++) {
      const ang = (i / 72) * Math.PI * 2;
      bCtx.strokeStyle = '#bcbcbc';
      bCtx.lineWidth = 4;
      bCtx.beginPath();
      bCtx.moveTo(cx + Math.cos(ang) * 438, cy + Math.sin(ang) * 438);
      bCtx.lineTo(cx + Math.cos(ang) * 452, cy + Math.sin(ang) * 452);
      bCtx.stroke();
    }

    // Circular rim text
    const text = '• BITCOIN • DIGITAL GOLD • DECENTRALIZED • PEER TO PEER ';
    [dCtx, bCtx].forEach((ctx, idx) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = idx === 0 ? 'rgba(95, 52, 4, 0.72)' : '#cfcfcf';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < text.length; i++) {
        ctx.save();
        ctx.rotate((i / text.length) * Math.PI * 2);
        ctx.fillText(text[i], 0, -395);
        ctx.restore();
      }
      ctx.restore();
    });

    // Embossed ₿ symbol
    [dCtx, bCtx].forEach((ctx, idx) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-Math.PI / 2); // compensate for CylinderGeometry cap UV orientation so ₿ faces right & upright
      ctx.font = '900 410px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (idx === 0) {
        ctx.shadowColor = 'rgba(70, 35, 0, 0.55)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetX = 6;
        ctx.shadowOffsetY = 8;
        const bGrad = ctx.createLinearGradient(-120, -180, 120, 180);
        bGrad.addColorStop(0, '#fff3c4');
        bGrad.addColorStop(0.5, '#ffbe3d');
        bGrad.addColorStop(1, '#b86b00');
        ctx.fillStyle = bGrad;
      } else {
        ctx.fillStyle = '#ffffff';
      }
      ctx.fillText('₿', 0, 14);
      ctx.restore();
    });

    const diffTex = new THREE.CanvasTexture(diff);
    const bumpTex = new THREE.CanvasTexture(bump);
    diffTex.anisotropy = 8;
    bumpTex.anisotropy = 8;
    return { diffTex, bumpTex };
  }

  // Reeded coin edge texture
  function createEdgeTexture() {
    const w = 1024;
    const h = 64;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    for (let x = 0; x < w; x += 4) {
      ctx.fillStyle = (x / 4) % 2 === 0 ? '#ffffff' : '#2a2a2a';
      ctx.fillRect(x, 0, 2, h);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return tex;
  }

  const { diffTex, bumpTex } = createFaceTextures();
  const edgeBump = createEdgeTexture();

  const faceMat = new THREE.MeshStandardMaterial({
    map: diffTex,
    bumpMap: bumpTex,
    bumpScale: 0.06,
    metalness: 0.92,
    roughness: 0.24
  });

  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xe89c24,
    bumpMap: edgeBump,
    bumpScale: 0.05,
    metalness: 0.95,
    roughness: 0.28
  });

  const coinGeo = new THREE.CylinderGeometry(1.75, 1.75, 0.24, 96, 1, false);
  const coin = new THREE.Mesh(coinGeo, [edgeMat, faceMat, faceMat]);
  coin.rotation.x = Math.PI / 2;
  // rotation.z intentionally 0 — keeps coin perfectly upright

  const coinGroup = new THREE.Group();
  coinGroup.add(coin);
  coinGroup.rotation.y = -Math.PI / 4; // start rotated 45° to the left
  scene.add(coinGroup);

  // Studio 3-point + blue rim lighting
  scene.add(new THREE.AmbientLight(0xfff4dc, 0.75));
  const keyLight = new THREE.DirectionalLight(0xfff1d0, 2.4);
  keyLight.position.set(4, 5, 6);
  scene.add(keyLight);

  const rimBlue = new THREE.DirectionalLight(0x1f7aff, 1.9);
  rimBlue.position.set(-5, -2, -3);
  scene.add(rimBlue);

  const warmSpec = new THREE.PointLight(0xffb74d, 2.2, 18);
  warmSpec.position.set(2.5, -2.5, 4.5);
  scene.add(warmSpec);

  // Subtle drag-to-spin interaction
  let isDragging = false;
  let prevX = 0;
  let velY = 0.008;

  stage.addEventListener('pointerdown', (e) => {
    isDragging = true;
    prevX = e.clientX;
  });
  window.addEventListener('pointerup', () => { isDragging = false; });
  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - prevX;
    prevX = e.clientX;
    velY = dx * 0.006;
    coinGroup.rotation.y += dx * 0.012;
  });

  let t = 0;
  function animate() {
    requestAnimationFrame(animate);
    t += 0.02;
    if (!isDragging) {
      velY += (0.009 - velY) * 0.04;
      coinGroup.rotation.y += velY;
    }
    coinGroup.position.y = Math.sin(t) * 0.08;
    // No rotation.x wobble — keeps coin face-on and upright
    warmSpec.position.x = Math.cos(t * 0.7) * 3.5;
    renderer.render(scene, camera);
  }
  animate();
}

// INIT
renderHeroStats();
renderList();
initRealisticBitcoin();
// Only auto-select BTC on desktop (wide screens); on mobile the user starts on the home screen
if (PREDICTIONS.BTC && window.innerWidth > 640) {
  setTimeout(() => selectCoin('BTC'), 60);
}
