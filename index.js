// Root entrypoint — satisfies Vercel's entrypoint detection.
// Actual deployment is handled by Build Output API (.vercel/output/).
// This file is also the Express app for @vercel/node fallback.
require("dotenv").config();
const express = require("express");
const cors    = require("cors");
const path    = require("path");

const priceHandler     = require("./api/price");
const chartHandler     = require("./api/chart");
const coinsHandler     = require("./api/coins");
const mlPredictHandler = require("./api/ml-predict");
const reportHandler    = require("./api/report");

const app = express();
app.use(cors());
app.use(express.json());

// Use process.cwd() so this works both locally and on Vercel
// (where __dirname may differ from the bundle root)
const PUBLIC = path.join(process.cwd(), "public");
app.use(express.static(PUBLIC));

function wrap(h) {
  return async (req, res) => {
    try { await h(req, res); }
    catch (e) { res.status(500).json({ error: "Internal server error" }); }
  };
}

app.get("/api/price/:coin", wrap(priceHandler));
app.get("/api/price",       wrap(priceHandler));
app.get("/api/chart/:coin", wrap(chartHandler));
app.get("/api/chart",       wrap(chartHandler));
app.get("/api/coins",       wrap(coinsHandler));
app.post("/api/ml-predict", wrap(mlPredictHandler));
app.post("/api/report",     wrap(reportHandler));

app.get("*", (_req, res) => res.sendFile(path.join(PUBLIC, "index.html")));

module.exports = app;

// Allow direct `node index.js` for local testing
if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`CandleCast running at http://localhost:${port}`));
}
