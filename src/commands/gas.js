const { ethers } = require("ethers");
const { loadConfig } = require("../config");
const { readCSV } = require("../utils/csv");
const { randomDelay } = require("../utils/random");

async function run(args) {
  const csvPath = args[0];
  if (!csvPath) {
    console.error("用法: node src/index.js gas <csv文件路径>");
    process.exit(1);
  }

  const config = loadConfig();
  const rows = readCSV(csvPath);
  const provider = new ethers.JsonRpcProvider(config.bscRpc);
  const funder = new ethers.Wallet(config.funderKey, provider);
  const dist = config.distribution;

  console.log(`BSC RPC: ${config.bscRpc}`);
  console.log(`分发者: ${funder.address}`);
  console.log(`目标地址数: ${rows.length}`);
  console.log(`BNB 固定: ${dist.bnbAmount}`);
  console.log(`延迟范围: ${dist.delayMin}ms ~ ${dist.delayMax}ms\n`);

  let nonce = await provider.getTransactionCount(funder.address, "pending");
  const value = ethers.parseEther(dist.bnbAmount);
  const results = [];

  for (let i = 0; i < rows.length; i++) {
    const to = rows[i].address;
    const tag = `[${i + 1}/${rows.length}] ${to.slice(0, 6)}...${to.slice(-4)}`;

    try {
      console.log(`${tag} 发送 ${dist.bnbAmount} BNB`);
      const tx = await funder.sendTransaction({ to, value, nonce: nonce++, gasLimit: 21000 });
      await tx.wait();
      console.log(`${tag} 已确认: ${tx.hash}`);
      results.push({ address: to, txHash: tx.hash, success: true });
    } catch (err) {
      console.error(`${tag} 失败: ${err.message}`);
      results.push({ address: to, success: false, error: err.message });
    }

    if (i < rows.length - 1) {
      await randomDelay(dist.delayMin, dist.delayMax);
    }
  }

  console.log(`\n成功: ${results.filter(r => r.success).length}/${results.length}`);
}

module.exports = { run };