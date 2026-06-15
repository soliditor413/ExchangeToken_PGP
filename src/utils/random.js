const { ethers } = require("ethers");

function randomAmount(min, max, decimals = 18) {
  const minWei = ethers.parseUnits(min, decimals);
  const maxWei = ethers.parseUnits(max, decimals);
  const range = maxWei - minWei;
  const randomWei = minWei + BigInt(Math.floor(Math.random() * Number(range)));
  return randomWei;
}

function randomDelay(minMs, maxMs) {
  const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise(resolve => setTimeout(resolve, delay));
}

module.exports = { randomAmount, randomDelay };