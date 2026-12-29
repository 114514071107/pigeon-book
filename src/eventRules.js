import { caption } from "./archive";

export function speed({ km, time }) {
  const parts = /^(\d{1,5}):([0-5]\d):([0-5]\d)$/.exec((time || "").trim());
  if (!parts || !(Number(km) > 0)) return "";
  const seconds =
    3600 * Number(parts[1]) + 60 * Number(parts[2]) + Number(parts[3]);
  const result = (Number(km) * 60000) / seconds;
  return Number.isFinite(result) ? "分速 " + result.toFixed(2) + " 米/分" : "";
}

export function kinship(a, b, rows) {
  const index = new Map(rows.map((x) => [x.id, x]));
  function ancestors(bird) {
    const found = new Set();
    function visit(row, depth) {
      if (!row || !depth) return;
      for (const key of ["f", "m"]) {
        const parent = index.get(row[key]);
        if (!parent) continue;
        if (!parent.stub) found.add(parent.id);
        visit(parent, depth - 1);
      }
    }
    visit(bird, 3);
    return found;
  }
  const left = ancestors(a),
    right = ancestors(b);
  if (left.has(b.id) || right.has(a.id)) return "双方存在直系血缘";
  for (const id of left)
    if (right.has(id)) return "三代内共同祖先 " + caption(index.get(id));
  return "";
}

export function parents(owner, mate) {
  if (owner.sex === "雄" && mate?.sex === "雌")
    return { f: owner.id, m: mate.id };
  if (owner.sex === "雌" && mate?.sex === "雄")
    return { f: mate.id, m: owner.id };
  return {};
}

// Wright pedigree kinship. Expand the younger node first so direct ancestors
// remain available on both paths. Missing founders are assumed unrelated.
export function pedigreeValue(rows, a, b) {
  const byId = new Map(rows.map((x) => [x.id, x])),
    order = new Map(),
    memo = new Map();
  function visit(id) {
    const x = byId.get(id);
    if (!x || order.has(id)) return;
    visit(x.f);
    visit(x.m);
    order.set(id, order.size);
  }
  visit(a);
  visit(b);
  function phi(i, j) {
    if (!order.has(i) || !order.has(j)) return 0;
    if (order.get(i) < order.get(j)) return phi(j, i);
    const key = i + ":" + j;
    if (memo.has(key)) return memo.get(key);
    const x = byId.get(i);
    const v =
      i === j ? (1 + phi(x.f, x.m)) / 2 : (phi(x.f, j) + phi(x.m, j)) / 2;
    memo.set(key, v);
    return v;
  }
  return phi(a, b);
}
export const percent = (n) =>
  n > 0 && n < 0.00005 ? "<0.01%" : (100 * n).toFixed(2) + "%";
