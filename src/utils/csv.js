const fs = require("fs");
const path = require("path");

function readCSV(filePath) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`CSV 文件不存在: ${fullPath}`);
  }
  const content = fs.readFileSync(fullPath, "utf-8").trim();
  const lines = content.split("\n").filter(l => l.trim());
  if (lines.length < 2) {
    throw new Error("CSV 文件为空或只有表头");
  }
  const headers = lines[0].split(",").map(h => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map(v => v.trim());
    const row = {};
    headers.forEach((h, j) => { row[h] = values[j]; });
    rows.push(row);
  }
  return rows;
}

function writeCSV(filePath, headers, rows) {
  const fullPath = path.resolve(filePath);
  const dir = path.dirname(fullPath);
  fs.mkdirSync(dir, { recursive: true });
  const lines = [headers.join(",")];
  rows.forEach(r => {
    lines.push(headers.map(h => r[h]).join(","));
  });
  fs.writeFileSync(fullPath, lines.join("\n"));
}

module.exports = { readCSV, writeCSV };