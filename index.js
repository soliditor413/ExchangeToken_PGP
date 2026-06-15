const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

// ======================== ABI 定义 ========================

const EXCHANGE_ABI = [
  "function ExchangeToken(address,address,uint256) returns (bool)"
];

const ERC20_ABI = [
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)"
];

// ======================== 配置加载 ========================

function loadConfig(configPath) {
  const fullPath = path.resolve(configPath);
  if (!fs.existsSync(fullPath)) {
    console.error(`配置文件不存在: ${fullPath}`);
    console.error("请创建 config.json 文件（可参考 config.example.json 模板）");
    process.exit(1);
  }
  const raw = fs.readFileSync(fullPath, "utf-8");
  const config = JSON.parse(raw);
  validateConfig(config);
  return config;
}

function validateConfig(config) {
  const required = ["rpc", "contractAddress", "btcdAddress", "pgpUsdtAddress", "transactions"];
  for (const key of required) {
    if (!config[key]) {
      throw new Error(`配置缺少必填字段: ${key}`);
    }
  }
  if (!Array.isArray(config.transactions) || config.transactions.length === 0) {
    throw new Error("transactions 必须是非空数组");
  }
  config.transactions.forEach((tx, i) => {
    if (!tx.privateKey || !tx.amount) {
      throw new Error(`transactions[${i}] 缺少 privateKey 或 amount`);
    }
  });
}

// ======================== 工具函数 ========================

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function formatAddress(addr) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// ======================== 核心兑换逻辑 ========================

async function executeExchange(wallet, config, amountWei, index, total, nonceRef) {
  const { contractAddress, btcdAddress, pgpUsdtAddress } = config;

  const exchangeContract = new ethers.Contract(contractAddress, EXCHANGE_ABI, wallet);
  const btcdContract = new ethers.Contract(btcdAddress, ERC20_ABI, wallet);

  const walletAddress = wallet.address;
  const tag = `[${index + 1}/${total}] ${formatAddress(walletAddress)}`;

  // ---- Step 1: 查询 BTCD 余额 ----
  const balance = await btcdContract.balanceOf(walletAddress);
  console.log(`${tag} BTCD 余额: ${ethers.formatUnits(balance, config.btcdDecimals)}`);

  if (balance < amountWei) {
    throw new Error(
      `BTCD 余额不足！需要 ${ethers.formatUnits(amountWei, config.btcdDecimals)}，` +
      `当前 ${ethers.formatUnits(balance, config.btcdDecimals)}`
    );
  }

  // ---- Step 2: 检查授权 ----
  const allowance = await btcdContract.allowance(walletAddress, contractAddress);
  console.log(`${tag} 当前授权额度: ${ethers.formatUnits(allowance, config.btcdDecimals)}`);

  if (allowance < amountWei) {
    console.log(`${tag} 授权不足，发起 approve 交易...`);
    const approveTx = await btcdContract.approve(contractAddress, ethers.MaxUint256, {
      nonce: nonceRef.value++
    });
    console.log(`${tag} Approve 交易已发送: ${approveTx.hash}`);
    await approveTx.wait();
    console.log(`${tag} Approve 交易已确认`);
  } else {
    console.log(`${tag} 授权额度充足，跳过 approve`);
  }

  // ---- Step 3: 调用 ExchangeToken ----
  console.log(`${tag} 发起 ExchangeToken 兑换，数量: ${ethers.formatUnits(amountWei, config.btcdDecimals)}`);
  const tx = await exchangeContract.ExchangeToken(btcdAddress, pgpUsdtAddress, amountWei, {
    gasLimit: config.gas?.gasLimit || 300000,
    nonce: nonceRef.value++
  });
  console.log(`${tag} ExchangeToken 交易已发送: ${tx.hash}`);

  const receipt = await tx.wait();
  console.log(`${tag} ExchangeToken 交易已确认，区块: ${receipt.blockNumber}`);

  return {
    wallet: walletAddress,
    txHash: tx.hash,
    blockNumber: receipt.blockNumber,
    amount: ethers.formatUnits(amountWei, config.btcdDecimals),
    success: true
  };
}

// ======================== 主流程 ========================

async function main() {
  console.log("=".repeat(60));
  console.log("  PGP ExchangeToken 批量兑换脚本");
  console.log("=".repeat(60));

  // 1. 加载配置
  const args = process.argv.slice(2);
  const configPath = args.find(a => !a.startsWith("--")) || "./config.json";
  const dryRun = args.includes("--dry-run");

  const config = loadConfig(configPath);
  console.log(`\n配置文件: ${path.resolve(configPath)}`);
  console.log(`RPC: ${config.rpc}`);
  console.log(`Exchange 合约: ${config.contractAddress}`);
  console.log(`BTCD: ${config.btcdAddress}`);
  console.log(`PGP_USDT: ${config.pgpUsdtAddress}`);
  console.log(`待执行交易数: ${config.transactions.length}`);
  console.log(`模式: ${dryRun ? "DRY RUN（仅检查，不执行）" : "正式执行"}`);

  if (dryRun) {
    console.log("\nDry-run 模式，仅验证配置和连接，不发起任何交易");
  }

  // 2. 连接 RPC
  const provider = new ethers.JsonRpcProvider(config.rpc);
  try {
    const network = await provider.getNetwork();
    console.log(`\n已连接链: chainId=${network.chainId}`);
  } catch (err) {
    console.error(`无法连接 RPC: ${err.message}`);
    process.exit(1);
  }

  // 3. 查询 BTCD decimals（动态获取，若失败则使用配置值）
  let btcdDecimals = config.btcdDecimals;
  try {
    const tempWallet = ethers.Wallet.createRandom().connect(provider);
    const btcdTemp = new ethers.Contract(config.btcdAddress, ERC20_ABI, tempWallet);
    btcdDecimals = Number(await btcdTemp.decimals());
    console.log(`BTCD decimals（链上查询）: ${btcdDecimals}`);
  } catch {
    console.log(`BTCD decimals（配置值）: ${btcdDecimals}`);
  }
  config.btcdDecimals = btcdDecimals;

  if (dryRun) {
    console.log("\n配置验证通过，连接正常。可以去掉 --dry-run 正式执行。");
    return;
  }

  // 4. 批量执行
  const results = [];
  const nonceCache = {}; // 按地址缓存 nonce，用于同一地址多笔交易

  for (let i = 0; i < config.transactions.length; i++) {
    const { privateKey, amount } = config.transactions[i];
    console.log(`\n${"-".repeat(50)}`);

    try {
      const wallet = new ethers.Wallet(privateKey, provider);
      const addr = wallet.address;

      // Nonce 管理：同一地址多笔交易时手动递增 nonce
      if (nonceCache[addr] === undefined) {
        nonceCache[addr] = await provider.getTransactionCount(addr, "pending");
      }
      const nonceRef = { value: nonceCache[addr] };

      // 解析数量
      const amountWei = ethers.parseUnits(amount, btcdDecimals);

      const result = await executeExchange(wallet, config, amountWei, i, config.transactions.length, nonceRef);
      nonceCache[addr] = nonceRef.value; // 更新缓存，供下一笔同地址交易使用
      results.push(result);
    } catch (err) {
      console.error(`交易失败: ${err.message}`);
      results.push({
        wallet: "N/A",
        amount,
        success: false,
        error: err.message
      });
    }

    // 交易间短暂等待，避免 RPC 限流
    if (i < config.transactions.length - 1) {
      await sleep(2000);
    }
  }

  // 5. 汇总报告
  console.log(`\n${"=".repeat(60)}`);
  console.log("  执行汇总");
  console.log("=".repeat(60));
  const successCount = results.filter(r => r.success).length;
  console.log(`成功: ${successCount}/${results.length}`);
  console.log(`失败: ${results.length - successCount}/${results.length}`);
  results.forEach((r, i) => {
    const status = r.success ? "OK" : "FAIL";
    console.log(`  [${status}] [${i + 1}] ${r.wallet} | 数量: ${r.amount} | ` +
      `${r.success ? `tx: ${r.txHash}` : `错误: ${r.error}`}`);
  });
}

main().catch(err => {
  console.error(`\n脚本异常退出: ${err.message}`);
  process.exit(1);
});