const { ethers } = require("ethers");
const { loadConfig } = require("../config");
const { readCSV } = require("../utils/csv");
const { randomDelay } = require("../utils/random");

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)"
];

const BRIDGE_ABI = [
  "function BridgeToken(address,address,uint256,uint256) returns (bool)"
];

async function run(args) {
  const csvPath = args[0];
  if (!csvPath) {
    console.error("用法: node src/index.js bridge <csv文件路径>");
    process.exit(1);
  }

  const config = loadConfig();
  const rows = readCSV(csvPath);
  const provider = new ethers.JsonRpcProvider(config.pgp.rpc);
  const dist = config.distribution;
  const targetChainId = config.bsc.chainId;

  console.log(`Bridge 合约: ${config.pgp.bridgeContract}`);
  console.log(`USDT: ${config.pgp.pgpUsdtAddress}`);
  console.log(`目标链: BSC (chainId=${targetChainId})`);
  console.log(`钱包数量: ${rows.length}`);
  console.log(`延迟范围: ${dist.delayMin}ms ~ ${dist.delayMax}ms\n`);

  const results = [];
  const nonceCache = {};

  for (let i = 0; i < rows.length; i++) {
    const { address, privateKey } = rows[i];
    const tag = `[${i + 1}/${rows.length}] ${address.slice(0, 6)}...${address.slice(-4)}`;

    try {
      const wallet = new ethers.Wallet(privateKey, provider);
      const usdt = new ethers.Contract(config.pgp.pgpUsdtAddress, ERC20_ABI, wallet);
      const bridge = new ethers.Contract(config.pgp.bridgeContract, BRIDGE_ABI, wallet);

      const balance = await usdt.balanceOf(address);
      console.log(`${tag} USDT 余额: ${ethers.formatUnits(balance, 18)}`);

      if (balance === 0n) {
        console.log(`${tag} 余额为 0，跳过`);
        results.push({ address, success: true, skipped: true });
        continue;
      }

      if (nonceCache[address] === undefined) {
        nonceCache[address] = await provider.getTransactionCount(address, "pending");
      }

      const allowance = await usdt.allowance(address, config.pgp.bridgeContract);
      if (allowance < balance) {
        console.log(`${tag} 授权 Bridge 合约...`);
        const atx = await usdt.approve(config.pgp.bridgeContract, balance, {
          nonce: nonceCache[address]++,
          gasLimit: config.pgp.gasLimit
        });
        await atx.wait();
        console.log(`${tag} Approve 已确认: ${atx.hash}`);
      }

      console.log(`${tag} 跨链 ${ethers.formatUnits(balance, 18)} USDT → BSC`);
      const tx = await bridge.BridgeToken(
        config.pgp.pgpUsdtAddress,
        address,
        balance,
        targetChainId,
        { nonce: nonceCache[address]++, gasLimit: config.pgp.gasLimit }
      );
      const receipt = await tx.wait();
      console.log(`${tag} Bridge 已发送: ${tx.hash} 区块 ${receipt.blockNumber}`);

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