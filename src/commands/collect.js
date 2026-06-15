const { ethers } = require("ethers");
const { loadConfig } = require("../config");
const { readCSV } = require("../utils/csv");
const { randomDelay } = require("../utils/random");

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address,uint256) returns (bool)"
];

async function run(args) {
  const csvPath = args[0];
  if (!csvPath) {
    console.error("用法: node src/index.js collect <csv文件路径>");
    process.exit(1);
  }

  const config = loadConfig();
  const rows = readCSV(csvPath);
  const provider = new ethers.JsonRpcProvider(config.bscRpc);
  const funder = new ethers.Wallet(config.funderKey, provider);
  const dist = config.distribution;

  console.log(`BSC RPC: ${config.bscRpc}`);
  console.log(`BSC USDT: ${config.bsc.usdtAddress}`);
  console.log(`归集目标: ${funder.address}`);
  console.log(`钱包数量: ${rows.length}`);
  console.log(`延迟范围: ${dist.delayMin}ms ~ ${dist.delayMax}ms\n`);

  const results = [];
  const nonceCache = {};

  for (let i = 0; i < rows.length; i++) {
    const { address, privateKey } = rows[i];
    const tag = `[${i + 1}/${rows.length}] ${address.slice(0, 6)}...${address.slice(-4)}`;

    try {
      const wallet = new ethers.Wallet(privateKey, provider);
      const usdt = new ethers.Contract(config.bsc.usdtAddress, ERC20_ABI, wallet);

      const balance = await usdt.balanceOf(address);
      console.log(`${tag} BSC USDT 余额: ${ethers.formatUnits(balance, 18)}`);

      if (balance === 0n) {
        console.log(`${tag} 余额为 0，跳过`);
        results.push({ address, success: true, skipped: true });
        continue;
      }

      if (nonceCache[address] === undefined) {
        nonceCache[address] = await provider.getTransactionCount(address, "pending");
      }

      console.log(`${tag} 归集 ${ethers.formatUnits(balance, 18)} USDT → ${funder.address}`);
      const tx = await usdt.transfer(funder.address, balance, {
        nonce: nonceCache[address]++,
        gasLimit: 100000
      });
      const receipt = await tx.wait();
      console.log(`${tag} 归集已确认: ${tx.hash} 区块 ${receipt.blockNumber}`);

      results.push({ address, txHash: tx.hash, amount: ethers.formatUnits(balance, 18), success: true });
    } catch (err) {
      console.error(`${tag} 失败: ${err.message}`);
      results.push({ address, success: false, error: err.message });
    }

    if (i < rows.length - 1) {
      await randomDelay(dist.delayMin, dist.delayMax);
    }
  }

  console.log(`\n成功: ${results.filter(r => r.success).length}/${results.length}`);
}

module.exports = { run };