const { ethers } = require("ethers");
const { loadConfig } = require("../config");
const { readCSV } = require("../utils/csv");
const { randomDelay } = require("../utils/random");

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)"
];

const EXCHANGE_ABI = [
  "function ExchangeToken(address,address,uint256) returns (bool)"
];

async function run(args) {
  const csvPath = args[0];
  if (!csvPath) {
    console.error("用法: node src/index.js exchange <csv文件路径>");
    process.exit(1);
  }

  const config = loadConfig();
  const rows = readCSV(csvPath);
  const provider = new ethers.JsonRpcProvider(config.pgp.rpc);
  const dist = config.distribution;

  console.log(`兑换合约: ${config.pgp.exchangeContract}`);
  console.log(`钱包数量: ${rows.length}`);
  console.log(`延迟范围: ${dist.delayMin}ms ~ ${dist.delayMax}ms\n`);

  const results = [];
  const nonceCache = {};

  for (let i = 0; i < rows.length; i++) {
    const { address, privateKey } = rows[i];
    const tag = `[${i + 1}/${rows.length}] ${address.slice(0, 6)}...${address.slice(-4)}`;

    try {
      const wallet = new ethers.Wallet(privateKey, provider);
      const btcd = new ethers.Contract(config.pgp.btcdAddress, ERC20_ABI, wallet);
      const exchange = new ethers.Contract(config.pgp.exchangeContract, EXCHANGE_ABI, wallet);

      const balance = await btcd.balanceOf(address);
      console.log(`${tag} BTCD 余额: ${ethers.formatUnits(balance, config.pgp.btcdDecimals)}`);

      if (balance === 0n) {
        console.log(`${tag} 余额为 0，跳过`);
        results.push({ address, success: true, skipped: true });
        continue;
      }

      if (nonceCache[address] === undefined) {
        nonceCache[address] = await provider.getTransactionCount(address, "pending");
      }

      const allowance = await btcd.allowance(address, config.pgp.exchangeContract);
      if (allowance < balance) {
        console.log(`${tag} 授权不足，发起 approve...`);
        const atx = await btcd.approve(config.pgp.exchangeContract, balance, {
          nonce: nonceCache[address]++,
          gasLimit: config.pgp.gasLimit
        });
        await atx.wait();
        console.log(`${tag} Approve 已确认: ${atx.hash}`);
      }

      console.log(`${tag} 兑换 ${ethers.formatUnits(balance, config.pgp.btcdDecimals)} BTCD → USDT`);
      const tx = await exchange.ExchangeToken(
        config.pgp.btcdAddress,
        config.pgp.pgpUsdtAddress,
        balance,
        { nonce: nonceCache[address]++, gasLimit: config.pgp.gasLimit }
      );
      const receipt = await tx.wait();
      console.log(`${tag} 兑换已确认: ${tx.hash} 区块 ${receipt.blockNumber}`);

      results.push({ address, txHash: tx.hash, amount: ethers.formatUnits(balance, config.pgp.btcdDecimals), success: true });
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