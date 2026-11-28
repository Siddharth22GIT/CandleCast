require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const priceHandler = require("./price");
const chartHandler = require("./chart");
const coinsHandler = require("./coins");
const mlPredictHandler = require("./ml-predict");
const reportHandler = require("./report");

const app = express();

app.use(cors());
app.use(express.json());

// Serve static files from ../public (relative to this file: api/index.js)
app.use(express.static(path.join(__dirname, "../public")));

// Helper to adapt plain handler(req,res) to Express route
function wrap(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Internal server error" });
    }
  };
}

// API routes
app.get("/api/price/:coin", wrap(priceHandler));
app.get("/api/price", wrap(priceHandler));
app.get("/api/chart/:coin", wrap(chartHandler));
app.get("/api/chart", wrap(chartHandler));
app.get("/api/coins", wrap(coinsHandler));
app.post("/api/ml-predict", wrap(mlPredictHandler));
app.post("/api/report", wrap(reportHandler));

// SPA fallback — serve index.html for all other routes
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

module.exports = app;
