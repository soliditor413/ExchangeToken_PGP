const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

function loadConfig() {
  if (!process.env.FUNDER_PRIVATE_KEY) {
    console.error("请在 .env 文件中设置 FUNDER_PRIVATE_KEY");
    process.exit(1);
  }

  const config = require("../config.json");

  return {
    funderKey: process.env.FUNDER_PRIVATE_KEY,
    bscRpc: process.env.BSC_RPC || "https://bsc-dataseed.binance.org/",
    pgp: config.pgp,
    bsc: config.bsc,
    distribution: config.distribution
  };
}

module.exports = { loadConfig };