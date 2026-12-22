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
