const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");
const { writeCSV } = require("../utils/csv");

async function run(args) {
  const count = parseInt(args[0], 10);
  const filename = args[1];

  if (!count || count <= 0 || !filename) {
    console.error("用法: node src/index.js generate <数量> <文件名>");
    console.error("示例: node src/index.js generate 100 my_wallets");
    process.exit(1);
  }

  const walletsDir = path.resolve("./wallets");
  const fullPath = path.join(walletsDir, `${filename}_full.csv`);
  const addrPath = path.join(walletsDir, `${filename}_addresses.csv`);

  if (fs.existsSync(fullPath)) {
    console.error(`文件已存在: ${fullPath}`);
    process.exit(1);
  }
  if (fs.existsSync(addrPath)) {
    console.error(`文件已存在: ${addrPath}`);
    process.exit(1);
  }

  const fullRows = [];
  const addrRows = [];

  for (let i = 0; i < count; i++) {
    const wallet = ethers.Wallet.createRandom();
    fullRows.push({ address: wallet.address, privateKey: wallet.privateKey });
    addrRows.push({ address: wallet.address });
  }

  writeCSV(fullPath, ["address", "privateKey"], fullRows);
  writeCSV(addrPath, ["address"], addrRows);

  console.log(`已生成 ${count} 个钱包`);
  console.log(`完整信息: ${fullPath}`);
  console.log(`仅地址:   ${addrPath}`);
}

module.exports = { run };