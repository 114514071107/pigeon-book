const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const code = buildSync({
  entryPoints: ["src/archive.js"],
  bundle: true,
  write: false,
  format: "cjs",
}).outputFiles[0].text;
const mod = { exports: {} };
new Function("module", code)(mod);
const { lineage, detail, parent, validate, prune } = mod.exports;
const old = {
  id: 1,
  ring: "2016-22-0294450",
  father: "BE-05",
  mother: "NL-08",
};
const ancestor = { id: 2, ring: "ABC" };
const father = { id: 3, ring: "BE-05" };
let rows = lineage([old, ancestor, father], old, "fff", 2);
assert.equal(detail(rows, rows[0], "father"), "BE-05");
assert.equal(parent(rows, rows[0], "fff").id, 2);
rows = lineage(rows, rows[0], "f", 3);
assert.equal(parent(rows, rows[0], "fff").id, 2);
assert.throws(() => lineage(rows, rows[1], "m", 1), /后代/);
assert.throws(() => lineage(rows, rows[0], "m", 3), /同一羽/);
rows = lineage(rows, rows[0], "mmm", 2);
assert.equal(parent(rows, rows[0], "mmm").id, 2);
assert.equal(detail(rows, rows[0], "mother"), "NL-08");
assert.equal(prune(rows.filter((x) => x.id !== 1)).length, 3);
const input = { country: "中国", category: "留种", ring: "2016220294450" };
assert.throws(() => validate(input, rows), /已有/);
validate({ ...input, country: "比利时" }, rows);
console.log(
  "PASS: legacy parent numbers, filling missing generations, shared ancestors, cycles, countries",
);

const rules = { exports: {} };
new Function(
  "module",
  buildSync({
    entryPoints: ["src/eventRules.js"],
    bundle: true,
    write: false,
    format: "cjs",
  }).outputFiles[0].text,
)(rules);
const { pedigreeValue } = rules.exports;
const family = [
  { id: 1 },
  { id: 2 },
  { id: 3, f: 1, m: 2 },
  { id: 4, f: 1, m: 2 },
  { id: 5, m: 2 },
  { id: 6, f: 3 },
  { id: 7, m: 4 },
  { id: 8, f: 3, m: 4 },
  { id: 9, f: 8 },
  { id: 10, f: 8 },
];
for (const [a, b, value] of [
  [1, 2, 0],
  [1, 3, 0.25],
  [3, 4, 0.25],
  [3, 5, 0.125],
  [6, 7, 0.0625],
  [9, 10, 0.15625],
]) {
  assert.equal(pedigreeValue(family, a, b), value);
  assert.equal(pedigreeValue(family, b, a), value);
}
console.log("PASS: pedigree kinship including repeated inbred ancestor");
