const assert = require("node:assert/strict");
const code = require("esbuild").buildSync({
  entryPoints: ["src/csv.js"],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
}).outputFiles[0].text;
const mod = { exports: {} };
new Function("module", "require", code)(mod, require);
const { parseCsv, exportCsv } = mod.exports;
const sample = [
  {
    id: 1,
    ring: "001-02",
    extra: "00005",
    category: "留种",
    name: '青云,"一号"',
    notes: "首行\n次行",
    f: 2,
  },
  { id: 2, ring: "NL-004", category: "特比", name: "=1+1", notes: "'@text" },
  { id: 3, unringed: true, category: "公棚", stage: "幼鸽", name: "幼鸽" },
  { id: 4, stub: true },
];
const text = exportCsv(sample);
assert.ok(text.startsWith("\ufeff") && text.includes("'=1+1"));
const data = parseCsv(text, [], 20);
assert.deepEqual(data.errors, []);
assert.equal(data.rows.length, 3);
assert.equal(data.rows[0].id, 21);
assert.equal(data.rows[0].father, "NL-004");
for (const [i, row] of data.rows.entries()) {
  for (const key of ["ring", "extra", "name", "notes", "stage", "unringed"])
    if (sample[i][key] != null) assert.equal(row[key], sample[i][key]);
}
assert.equal(parseCsv(text, sample, 20).skipped, 2);
const duplicates = parseCsv(
  "标准环,类别,国家/地区\nNL-004,留种,中国\nnl 004,留种,中国\nNL004,留种,荷兰",
  [],
  0,
);
assert.equal(duplicates.skipped, 1);
assert.equal(duplicates.rows.length, 2);
assert.equal(
  parseCsv(
    "标准环,类别,出壳日期\n001,留种,2025-02-29\n002,错误,\n,留种,",
    [],
    0,
  ).errors.length,
  3,
);
assert.throws(() => parseCsv('标准环,类别\n"破损,留种', [], 0));
assert.throws(() => parseCsv("标准环,类别,类别\n001,留种,留种", [], 0));
console.log(
  "PASS: CSV round trip, escaping, duplicates, dates and invalid input",
);
