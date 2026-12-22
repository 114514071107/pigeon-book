import Papa from "papaparse";
import { compact, states, titles, types, validate } from "./archive";

const fields = {
  ...titles,
  stage: "成长阶段",
  status: "状态",
  unringed: "无环",
};
const names = Object.values(fields);
const dangerous = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/u;
// Quote formula-like text for spreadsheet readers. Double a literal leading apostrophe.
function safe(value) {
  const text = String(value ?? "");
  return dangerous.test(text) || text.startsWith("'") ? "'" + text : text;
}
function read(text) {
  return text.startsWith("'") &&
    (text[1] === "'" || dangerous.test(text.slice(1)))
    ? text.slice(1)
    : text;
}
export function exportCsv(rows) {
  const lookup = new Map(rows.map((row) => [row.id, row]));
  const data = [];
  for (const row of rows) {
    if (row.stub) continue;
    const item = {
      ...row,
      country: row.country || "中国",
      stage: row.stage || "成鸽",
      status: row.status || "存棚",
      sex: row.sex || "未定",
      unringed: row.ring ? "否" : "是",
      father: lookup.get(row.f)?.ring || row.father,
      mother: lookup.get(row.m)?.ring || row.mother,
    };
    data.push(Object.keys(fields).map((k) => safe(item[k])));
  }
  return (
    "\ufeff" +
    Papa.unparse([names, ...data], { newline: "\r\n", quotes: true }) +
    "\r\n"
  );
}
const identity = (row) =>
  compact(row.country || "中国") + "\n" + compact(row.ring);
export function parseCsv(text, existing, rev) {
  const parsed = Papa.parse(text, { delimiter: ",", skipEmptyLines: "greedy" });
  if (parsed.errors.length) throw Error("CSV 引号或分隔符错误，请检查文件");
  const header = parsed.data.shift()?.map((v) => v.trim()) || [];
  if (
    new Set(header).size !== header.length ||
    header.some((v) => !names.includes(v)) ||
    !header.includes("类别") ||
    !header.includes("标准环")
  )
    throw Error("请使用模板中的中文列名，至少包含标准环和类别，列名不能重复");
  if (!parsed.data.length) throw Error("表格中没有可导入的档案");
  const keys = new Set(existing.filter((x) => x.ring).map(identity));
  let next = rev + 1;
  for (const x of existing) next = Math.max(next, x.id + 1);
  const rows = [],
    errors = [];
  let skipped = 0,
    unringed = 0;
  const columns = Object.entries(fields).map(([key, label]) => [
    key,
    header.indexOf(label),
  ]);
  parsed.data.forEach((cells, i) => {
    try {
      if (cells.length !== header.length) throw Error("列数与表头不一致");
      const row = {};
      for (const [key, col] of columns)
        if (col >= 0) {
          const value = read(cells[col]);
          row[key] = key === "notes" ? value : value.trim();
          if (row[key].length > (key === "notes" ? 2000 : 64))
            throw Error(fields[key] + "过长");
        }
      row.country ||= "中国";
      row.status ||= "存棚";
      row.stage ||= "成鸽";
      row.sex ||= "未定";
      row.ring = row.ring.toUpperCase();
      if (row.unringed && !["是", "否"].includes(row.unringed))
        throw Error("无环请填是或否");
      if (row.unringed === "是" && row.ring)
        throw Error("已填写环号，不能同时标为无环");
      row.unringed = row.unringed === "是";
      if (!types.includes(row.category))
        throw Error("类别应为特比、公棚、普赛或留种");
      if (
        !states.includes(row.status) ||
        !["成鸽", "幼鸽"].includes(row.stage) ||
        !["雄", "雌", "未定"].includes(row.sex)
      )
        throw Error("状态、成长阶段或性别无效");
      if (
        row.born &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(row.born) ||
          isNaN(Date.parse(row.born)) ||
          new Date(row.born).toISOString().slice(0, 10) !== row.born)
      )
        throw Error("出壳日期请用有效的 YYYY-MM-DD");
      validate(row, []);
      if (row.ring && keys.has(identity(row))) {
        skipped++;
        return;
      }
      if (row.ring) keys.add(identity(row));
      else unringed++;
      row.id = next++;
      rows.push(row);
    } catch (e) {
      errors.push("第 " + (i + 1) + " 条：" + e.message);
    }
  });
  return { rows, skipped, errors, unringed };
}
export async function previewCsv(file, existing, rev) {
  if (file.size > 16 * 1024 * 1024)
    throw Error("文件超过 16 MB，请分成多个 CSV 导入");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    throw Error("无法读取文件，请另存为 UTF-8 CSV 后重试");
  }
  const result = parseCsv(text, existing, rev);
  const change = { rev, rows: result.rows, deleted: [], images: {} };
  if (new Blob([JSON.stringify(change)]).size > 16777216)
    throw Error("档案内容过多，请分成多个 CSV 导入");
  return { ...result, change, name: file.name };
}
