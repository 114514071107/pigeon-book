export const types = ["特比", "公棚", "普赛", "留种"],
  states = ["存棚", "转让", "丢失", "死亡", "外借"],
  slots = ["全身", "眼睛", "翅膀", "其他"];
export const titles = {
  country: "国家/地区",
  ring: "标准环",
  extra: "副环",
  name: "昵称",
  category: "类别",
  sex: "性别",
  born: "出壳日期",
  color: "羽色",
  eye: "眼砂",
  source: "来源",
  loft: "所在鸽舍",
  father: "父鸽足环号",
  mother: "母鸽足环号",
  notes: "简介",
};
export const branches = [
  "父亲",
  "母亲",
  "祖父",
  "祖母",
  "外祖父",
  "外祖母",
  "曾祖父1",
  "曾祖母1",
  "曾祖父2",
  "曾祖母2",
  "曾外祖父1",
  "曾外祖母1",
  "曾外祖父2",
  "曾外祖母2",
];
export const paths = [
  "f",
  "m",
  "ff",
  "fm",
  "mf",
  "mm",
  "fff",
  "ffm",
  "fmf",
  "fmm",
  "mff",
  "mfm",
  "mmf",
  "mmm",
];
export const byId = (rows, id) => rows.find((r) => r.id === id);
export const parent = (rows, b, path) =>
  [...path].reduce((r, k) => byId(rows, r?.[k]), b);
export const number = (b) => b.ring || "无环 #" + b.id;
export const caption = (b) => [b.name, number(b)].filter(Boolean).join(" · ");
export const compact = (s) => (s || "").replace(/[-\s－—]/g, "").toUpperCase();
export const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export function validate(b, rows) {
  const ring = compact(b.ring);
  if (!compact(b.country) || !b.category) throw Error("请填写国家或地区和类别");
  if (!b.unringed && !ring) throw Error("请填写标准环，或勾选此鸽无环号");
  if (
    ring &&
    rows.some(
      (x) =>
        x.id !== b.id &&
        compact(x.country || "中国") === compact(b.country) &&
        compact(x.ring) === ring,
    )
  )
    throw Error("该足环号已有档案");
  if (b.born > today()) throw Error("出壳日期不能晚于今天");
  const p = [b.father, b.mother].map(compact);
  if ((ring && p.includes(ring)) || (p[0] && p[0] === p[1]))
    throw Error("本鸽与父母环号不能相同");
}
export function lineage(rows, b, path, id, clear = false) {
  const result = rows.slice();
  let current = b,
    next = Math.max(0, ...rows.map((x) => x.id)) + 1;
  for (let i = 0; i < path.length; i++) {
    const k = path[i],
      last = i === path.length - 1,
      old = byId(result, current[k]);
    let linked = last ? byId(result, id) : old;
    if (!linked && !last) {
      linked = {
        id: next++,
        stub: true,
        unringed: true,
        sex: k === "f" ? "雄" : "雌",
      };
      result.push(linked);
    }
    if (last && old?.stub && linked) {
      for (const side of ["f", "m"])
        if (old[side]) {
          if (linked[side] && linked[side] !== old[side])
            throw Error("双方已有不同的上代，请先核对血统");
          linked = { ...linked, [side]: old[side] };
          result[result.findIndex((x) => x.id === id)] = linked;
        }
    }
    const updated = {
      ...current,
      [k]: linked?.id,
      [k === "f" ? "father" : "mother"]:
        last && (clear || linked)
          ? ""
          : current[k === "f" ? "father" : "mother"],
    };
    result[result.findIndex((x) => x.id === current.id)] = updated;
    current = linked;
  }
  return prune(result);
}
export function prune(result) {
  const seen = new Set(),
    active = new Set();
  function visit(r) {
    if (!r || seen.has(r.id)) return;
    if (active.has(r.id)) throw Error("不能把本鸽或其后代设为祖先");
    if (r.f && r.f === r.m) throw Error("父母不能是同一羽鸽");
    active.add(r.id);
    for (const k of ["f", "m"]) visit(byId(result, r[k]));
    active.delete(r.id);
    seen.add(r.id);
  }
  result.filter((r) => !r.stub).forEach(visit);
  return result.filter((r) => r.poolNumber || seen.has(r.id));
}
export const detail = (rows, b, k) =>
  k === "ring"
    ? number(b)
    : ["father", "mother"].includes(k) &&
        b[k === "father" ? "f" : "m"] &&
        !byId(rows, b[k === "father" ? "f" : "m"])?.stub
      ? caption(byId(rows, b[k === "father" ? "f" : "m"]))
      : b[k] || "";
export async function request(path, change) {
  if (window.PigeonStore) {
    const r = JSON.parse(
      window.PigeonStore.request(path, JSON.stringify(change || {})),
    );
    if (r.error) throw Error(r.error);
    return r.data;
  }
  const r = await fetch(
    path.startsWith("thumb/") ||
      path.startsWith("photo/") ||
      path.startsWith("protection?")
      ? "./api/" + path
      : "./api/archive" + (path.startsWith("load?") ? path.slice(4) : ""),
    change
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(change),
        }
      : {},
  );
  const value = await r.json();
  if (!r.ok) throw Error(value);
  return value;
}
export async function load() {
  const archive = await request("load?0");
  let batch = archive.rows;
  while (archive.rev && batch.length === 256) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    const cursor = batch[batch.length - 1].id;
    const page = await request("load?" + cursor);
    if (
      page.rev !== archive.rev ||
      (page.rows.length && page.rows[0].id <= cursor)
    )
      throw Error("读取期间档案已更新，请重新打开应用");
    batch = page.rows;
    archive.rows.push(...batch);
  }
  if (archive.rev === 0) {
    archive.rows = archive.rows.map((b) => ({
      ...b,
      status: "存棚",
      legacy: true,
    }));
    archive.rev = await request("save", {
      ...archive,
      deleted: [],
      images: {},
    });
  }
  return archive;
}
export async function preview(key, rev) {
  const cached = await request("thumb/" + key);
  if (cached) return cached;
  const original = await request("photo/" + key);
  if (!original) return "";
  try {
    const data = await resize(await (await fetch(original)).blob(), 420);
    await request("save", { rev, thumbnail: key, value: data });
    return data;
  } catch {
    return original;
  }
}
export async function resize(file, limit = 1440) {
  if (!file || file.size > 25000000) throw Error("请选择 25 MB 以内的照片");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1, limit / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * ratio);
    canvas.height = Math.round(img.height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.86, 0.7, 0.5, 0.32]) {
      const image = canvas.toDataURL("image/jpeg", q);
      if (image.startsWith("data:image/jpeg") && image.length < 1300000)
        return image;
    }
    throw Error();
  } catch {
    throw Error("图片无法读取或体积过大，原图已保留");
  } finally {
    URL.revokeObjectURL(url);
  }
}
