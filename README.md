# ExchangeToken PGP

PGP 链批量操作 CLI 工具，支持钱包生成、代币分发、兑换、跨链和归集。

## 环境要求

- Node.js >= 18
- npm

## 安装

```bash
npm install
```

## 配置

### 1. 创建 .env 文件

```bash
cp .env.example .env
```

编辑 `.env`，填入主账户私钥：

```
FUNDER_PRIVATE_KEY=0x你的主账户私钥
BSC_RPC=https://bsc-dataseed.binance.org/
```

### 2. 配置 config.json

```bash
cp config.example.json config.json
```

按需修改合约地址和分发参数：

| 配置项 | 说明 |
|--------|------|
| `pgp.rpc` | PGP 链 RPC |
| `pgp.exchangeContract` | ExchangeToken 合约地址 |
| `pgp.bridgeContract` | BridgeToken 合约地址 |
| `pgp.btcdAddress` | BTCD 代币地址 |
| `pgp.pgpUsdtAddress` | PGP USDT 代币地址 |
| `bsc.usdtAddress` | BSC USDT 代币地址 |
| `distribution.btcdMin/Max` | BTCD 分发随机范围 |
| `distribution.delayMin/Max` | 操作间隔随机范围 (ms) |
| `distribution.pgaAmount` | PGA Gas 分发数量 |
| `distribution.bnbAmount` | BNB Gas 分发数量 |

## 命令

### 生成钱包

```bash
node src/index.js generate <数量> <文件名>
```

生成两个 CSV 文件到 `wallets/` 目录：

- `wallets/{文件名}_full.csv` — 包含 address + privateKey
- `wallets/{文件名}_addresses.csv` — 仅包含 address

### 分发 PGA（PGP 链 Gas）

```bash
node src/index.js distribute-pga wallets/{文件名}_addresses.csv
```

主账户向 CSV 中所有地址发送固定数量的 PGA。

### 分发 BTCD

```bash
node src/index.js distribute-btcd wallets/{文件名}_addresses.csv
```

主账户向 CSV 中所有地址发送随机数量的 BTCD（范围见 config.json）。

### 兑换 BTCD → USDT

```bash
node src/index.js exchange wallets/{文件名}_full.csv
```

将 CSV 中每个地址的 **全部 BTCD** 兑换为 USDT。

### 跨链 USDT → BSC

```bash
node src/index.js bridge wallets/{文件名}_full.csv
```

将 CSV 中每个地址的 **全部 USDT** 跨链到 BSC。每笔交易间隔 5 秒。

### BSC 发送 BNB Gas

```bash
node src/index.js gas wallets/{文件名}_addresses.csv
```

主账户向 CSV 中所有地址发送 BNB 作为 BSC 链 Gas。

### BSC 归集 USDT

```bash
node src/index.js collect wallets/{文件名}_full.csv
```

将 CSV 中每个地址在 BSC 上的 **全部 USDT** 归集到主账户。

## 完整工作流

```bash
# 1. 生成 100 个钱包
node src/index.js generate 100 my_wallets

# 2. 分发 PGP 链 Gas
node src/index.js distribute-pga wallets/my_wallets_addresses.csv

# 3. 分发 BTCD
node src/index.js distribute-btcd wallets/my_wallets_addresses.csv

# 4. 兑换 BTCD → USDT
node src/index.js exchange wallets/my_wallets_full.csv

# 5. 跨链 USDT → BSC
node src/index.js bridge wallets/my_wallets_full.csv

# 6. 发送 BSC 链 Gas
node src/index.js gas wallets/my_wallets_addresses.csv

# 7. 归集 BSC 上的 USDT
node src/index.js collect wallets/my_wallets_full.csv
```

## 项目结构

```
src/
├── index.js                  # CLI 入口
├── config.js                 # 配置加载（.env + config.json）
├── commands/
│   ├── generate.js           # 生成钱包
│   ├── distribute-btcd.js    # 分发 BTCD
│   ├── distribute-pga.js     # 分发 PGA
│   ├── exchange.js           # BTCD → USDT 兑换
│   ├── bridge.js             # USDT 跨链 → BSC
│   ├── collect.js            # BSC 归集 USDT
│   └── gas.js                # BSC 发送 BNB
└── utils/
    ├── csv.js                # CSV 读写
    └── random.js             # 随机金额/延迟
```

## 安全提示

- `.env` 和 `config.json` 包含私钥，已在 `.gitignore` 中排除
- `wallets/` 目录已排除，生成的 CSV 文件不会被提交
- 建议先小批量测试，确认无误后再批量执行