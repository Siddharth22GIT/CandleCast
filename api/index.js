require("dotenv").config();
const express = require("express");
const cors    = require("cors");

const priceHandler     = require("./price");
const chartHandler     = require("./chart");
const coinsHandler     = require("./coins");
const mlPredictHandler = require("./ml-predict");
const reportHandler    = require("./report");

const app = express();
app.use(cors());
app.use(express.json());

function wrap(handler) {
  return async (req, res) => {
    try { await handler(req, res); }
    catch (err) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  };
}

// API routes only — static files served by Vercel CDN (Build Output API)
app.get("/api/price/:coin", wrap(priceHandler));
app.get("/api/price",       wrap(priceHandler));
app.get("/api/chart/:coin", wrap(chartHandler));
app.get("/api/chart",       wrap(chartHandler));
app.get("/api/coins",       wrap(coinsHandler));
app.post("/api/ml-predict", wrap(mlPredictHandler));
app.post("/api/report",     wrap(reportHandler));

module.exports = app;
