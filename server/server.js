require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const priceHandler = require("../api/price");
const chartHandler = require("../api/chart");
const coinsHandler = require("../api/coins");
const mlPredictHandler = require("../api/ml-predict");
const reportHandler = require("../api/report");

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

app.get("/api/price/:coin", priceHandler);
app.get("/api/price", priceHandler);
app.get("/api/chart/:coin", chartHandler);
app.get("/api/chart", chartHandler);
app.get("/api/coins", coinsHandler);
app.post("/api/ml-predict", mlPredictHandler);
app.post("/api/report", reportHandler);

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

app.listen(port, () => {
  console.log(`CandleCast running at http://localhost:${port}`);
});
