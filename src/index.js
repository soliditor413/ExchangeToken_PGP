const commands = {
  "generate":        { desc: "生成钱包 CSV",              file: "./commands/generate" },
  "distribute-btcd": { desc: "分发 BTCD（随机数量）",     file: "./commands/distribute-btcd" },
  "distribute-pga":  { desc: "分发 PGA（Gas）",           file: "./commands/distribute-pga" },
  "exchange":        { desc: "BTCD → USDT 兑换",          file: "./commands/exchange" },
  "bridge":          { desc: "USDT 跨链 → BSC",           file: "./commands/bridge" },
  "collect":         { desc: "BSC 归集 USDT",             file: "./commands/collect" },
  "gas":             { desc: "BSC 发送 BNB",              file: "./commands/gas" },
};

const [,, cmd, ...args] = process.argv;

if (!cmd || !commands[cmd]) {
  console.log("PGP 批量操作工具\n");
  console.log("可用命令:\n");
  Object.entries(commands).forEach(([name, { desc }]) => {
    console.log(`  node src/index.js ${name.padEnd(17)} ${desc}`);
  });
  console.log("\n示例:");
  console.log("  node src/index.js generate 100 my_wallets");
  console.log("  node src/index.js distribute-pga wallets/my_wallets_addresses.csv");
  console.log("  node src/index.js distribute-btcd wallets/my_wallets_addresses.csv");
  console.log("  node src/index.js exchange wallets/my_wallets_full.csv");
  console.log("  node src/index.js bridge wallets/my_wallets_full.csv");
  console.log("  node src/index.js collect wallets/my_wallets_full.csv");
  console.log("  node src/index.js gas wallets/my_wallets_addresses.csv");
  process.exit(1);
}

require(commands[cmd].file).run(args).catch(err => {
  console.error(`\n脚本异常: ${err.message}`);
  process.exit(1);
});