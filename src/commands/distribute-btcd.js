const { ethers } = require("ethers");
const { loadConfig } = require("../config");
const { readCSV } = require("../utils/csv");
const { randomAmount, randomDelay } = require("../utils/random");

const ERC20_ABI = [
  "function transfer(address,uint256) returns (bool)"
];

async function run(args) {
  const csvPath = args[0];
  if (!csvPath) {
    console.error("用法: node src/index.js distribute-btcd <csv文件路径>");
    process.exit(1);
  }

  const config = loadConfig();
  const rows = readCSV(csvPath);
  const provider = new ethers.JsonRpcProvider(config.pgp.rpc);
  const funder = new ethers.Wallet(config.funderKey, provider);
  const btcd = new ethers.Contract(config.pgp.btcdAddress, ERC20_ABI, funder);
  const dist = config.distribution;

  console.log(`分发者: ${funder.address}`);
  console.log(`BTCD 合约: ${config.pgp.btcdAddress}`);
  console.log(`目标地址数: ${rows.length}`);
  console.log(`随机范围: ${dist.btcdMin} ~ ${dist.btcdMax}`);
  console.log(`延迟范围: ${dist.delayMin}ms ~ ${dist.delayMax}ms\n`);

  let nonce = await provider.getTransactionCount(funder.address, "pending");
  const results = [];

  for (let i = 0; i < rows.length; i++) {
    const to = rows[i].address;
    const tag = `[${i + 1}/${rows.length}] ${to.slice(0, 6)}...${to.slice(-4)}`;

    try {
      const amount = randomAmount(dist.btcdMin, dist.btcdMax, config.pgp.btcdDecimals);
      console.log(`${tag} 发送 BTCD: ${ethers.formatUnits(amount, config.pgp.btcdDecimals)}`);
      const tx = await btcd.transfer(to, amount, { nonce: nonce++, gasLimit: config.pgp.gasLimit });
      await tx.wait();
      console.log(`${tag} 已确认: ${tx.hash}`);
      results.push({ address: to, txHash: tx.hash, amount: ethers.formatUnits(amount, config.pgp.btcdDecimals), success: true });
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