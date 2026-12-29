import React, { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { JSONParser } from "@streamparser/json";
import { compact, request, types } from "./archive";

function check(ok, message = "备份格式不正确，请选择归羽导出的 JSON 文件") {
  if (!ok) throw Error(message);
}
const record = (x) => x && typeof x === "object" && !Array.isArray(x);
const id = (n) =>
  Number.isSafeInteger(n) && n > 0 && n < Number.MAX_SAFE_INTEGER;

function validate(data, images) {
  check(
    record(data) &&
      data.formatVersion === 1 &&
      id(data.rev) &&
      Array.isArray(data.rows) &&
      record(data.images),
  );
  const birds = new Map(),
    rings = new Set(),
    births = new Set();
  let count = 0;
  for (const row of data.rows) {
    check(
      record(row) && id(row.id) && !birds.has(row.id),
      "档案编号无效或重复",
    );
    birds.set(row.id, row);
    for (const [key, value] of Object.entries(row)) {
      if (["id", "photos", "作育", "训赛"].includes(key)) continue;
      if (["f", "m"].includes(key)) check(value == null || id(value));
      else if (["legacy", "stub", "unringed"].includes(key))
        check(typeof value === "boolean");
      else check(value == null || typeof value === "string");
    }
    if (row.poolNumber)
      check(
        row.stub && /^\d{4}-\d{2}-\d{1,10}$/.test(row.poolNumber),
        "库存足环无效",
      );
    if (row.stub) continue;
    count++;
    const ring = compact(row.ring);
    if (!row.legacy) {
      check(
        compact(row.country) &&
          types.includes(row.category) &&
          !!ring !== !!row.unringed,
        "请检查足环、国家和类别",
      );
    }
    if (ring) {
      const key = compact(row.country || "中国") + ":" + ring;
      check(!rings.has(key) || row.legacy, "备份中有重复足环");
      rings.add(key);
    }
    for (const kind of ["作育", "训赛"]) {
      const events = row[kind] ?? [];
      check(Array.isArray(events));
      events.forEach((event, i) => {
        check(
          record(event) &&
            typeof event.date === "string" &&
            Object.values(event).every((v) => typeof v === "string"),
          "作育或训赛记录格式错误",
        );
        if (kind === "作育") {
          const key = row.id + ":" + (event.uid || "old" + i);
          check(!births.has(key), "作育记录编号重复");
          births.add(key);
        }
      });
    }
    check(row.photos == null || record(row.photos));
    for (const [slot, hasPhoto] of Object.entries(row.photos || {})) {
      check(/^[0-3]$/.test(slot) && typeof hasPhoto === "boolean");
      if (hasPhoto)
        check(
          images.delete(row.id + "/" + slot),
          "照片缺失，请重新导出完整备份",
        );
    }
  }
  check(!images.size, "照片与档案不匹配");
  check(
    count || data.rows.some((x) => x.poolNumber),
    "文件中没有信鸽，已阻止空备份覆盖",
  );
  const done = new Set(),
    path = new Set();
  function visit(n) {
    if (done.has(n)) return;
    check(!path.has(n), "血统不能循环引用");
    const row = birds.get(n);
    check(row && (!row.f || row.f !== row.m), "父母关联无效");
    path.add(n);
    if (row.f) visit(row.f);
    if (row.m) visit(row.m);
    path.delete(n);
    done.add(n);
  }
  for (const row of data.rows) {
    visit(row.id);
    for (const event of row.作育 || [])
      if (event.mateId) {
        const mate = birds.get(Number(event.mateId));
        check(mate && !mate.stub && mate !== row, "配偶关联无效");
      }
    if (row.origin)
      check(
        births.has(row.origin) && !row.origin.startsWith(row.id + ":"),
        "作育关联无效",
      );
  }
  return count;
}

async function stage(file, send, progress) {
  const keys = new Set(),
    fields = new Set();
  const parser = new JSONParser({
    paths: ["$", "$.*", "$.images.*"],
    stringBufferSize: 65536,
  });
  let data,
    pending = {};
  parser.onValue = ({ stack, parent, key, value }) => {
    if (!stack.length) data = value;
    else if (stack.length === 1) {
      check(!fields.has(key));
      fields.add(key);
    } else {
      check(/^[1-9]\d*\/[0-3]$/.test(key) && !keys.has(key));
      check(
        typeof value === "string" &&
          value.startsWith("data:image/jpeg;base64,") &&
          value.length <= 1300000,
        "照片格式无效",
      );
      const bytes = atob(value.slice(23));
      check(
        bytes.startsWith("\xff\xd8") && bytes.endsWith("\xff\xd9"),
        "照片数据损坏",
      );
      keys.add(key);
      pending[key] = value;
      delete parent[key];
    }
  };
  await send("start");
  // Flush complete photos before reading the next chunk, including on the Android bridge.
  const size = 256 * 1024;
  for (let i = 0; i < file.size; i += size) {
    const bytes = new Uint8Array(await file.slice(i, i + size).arrayBuffer());
    parser.write(bytes);
    if (Object.keys(pending).length) {
      await send("append", { rows: [], images: pending });
      pending = {};
    }
    progress(
      "正在校验 " +
        Math.min(99, Math.floor(((i + size) * 100) / file.size)) +
        "%",
    );
  }
  if (!parser.isEnded) parser.end();
  const photos = keys.size;
  const birds = validate(data, keys);
  let rows = [],
    length = 0;
  for (const row of data.rows) {
    rows.push(row);
    length += JSON.stringify(row).length;
    if (length >= size || rows.length >= 500) {
      await send("append", { rows, images: {} });
      rows = [];
      length = 0;
    }
  }
  if (rows.length) await send("append", { rows, images: {} });
  return {
    name: file.name,
    count: data.rows.length,
    birds,
    photos,
    stock: data.rows.filter((x) => x.poolNumber).length,
  };
}

export function Restore({ onCsv, rev, current, undo, onRestored }) {
  const [open, setOpen] = useState(false);
  const input = useRef(),
    session = useRef();
  const [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const send = (restore, extra) =>
    request("save", { rev, restore, token: session.current, ...extra });
  async function discard() {
    const pending = session.current && send("cancel").catch(() => {});
    session.current = null;
    await pending;
  }
  function close() {
    if (busy) return;
    discard();
    setOpen(false);
    setPreview(null);
    setError("");
  }
  async function select(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    session.current = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
    setBusy("正在读取备份…");
    setError("");
    try {
      const result = await stage(file, send, setBusy);
      check(result.birds || !current, "仅含足环的备份不能覆盖现有信鸽");
      setPreview(result);
    } catch (err) {
      await discard();
      setError(
        /^[\u4e00-\u9fff]/.test(err.message)
          ? err.message
          : "文件损坏或无法读取，请选择完整的归羽 JSON 备份",
      );
    } finally {
      setBusy("");
    }
  }
  async function apply() {
    setBusy("正在恢复，请勿关闭应用…");
    try {
      await send(preview.undo ? "undo" : "apply", {
        count: preview.count,
        photos: preview.photos,
      });
      session.current = null;
      onRestored(
        preview.undo
          ? "已撤销恢复"
          : "已恢复 " +
              preview.birds +
              " 羽信鸽及 " +
              preview.photos +
              " 张照片",
      );
    } catch (err) {
      setError(err.message);
      setBusy("");
    }
  }
  return (
    <>
      <button className="import-json" onClick={() => setOpen(true)}>
        <Upload size={17} />
        导入恢复
      </button>
      {open && (
        <dialog
          className="restore"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          aria-label="导入恢复"
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
        >
          <h2>{preview?.undo ? "撤销上次恢复" : "导入恢复"}</h2>
          {busy ? (
            <p role="status">{busy}</p>
          ) : preview?.undo ? (
            <p>
              将回到上次导入前的状态。之后新增和修改的档案、照片将丢失，撤销后无法重做。
            </p>
          ) : preview ? (
            <>
              <p>{preview.name}</p>
              <strong>
                {preview.birds} 羽信鸽 · {preview.photos} 张照片 ·{" "}
                {preview.stock} 枚库存足环
              </strong>
              <p>
                将替换本机全部 {current}{" "}
                羽信鸽及照片。替换前的资料会保留一份，可撤销一次。
                {undo && "上次的快照将被覆盖。"}
              </p>
            </>
          ) : (
            <>
              <p>
                选择归羽导出的 JSON
                文件，核对数量后再替换本机档案。建议先导出当前资料。
              </p>
              <button
                className="format"
                onClick={() => {
                  close();
                  onCsv();
                }}
              >
                CSV 批量导入
              </button>
              <p>从表格新增基本档案，保留现有资料。</p>
              {undo && (
                <button
                  onClick={() => {
                    setError("");
                    setPreview({ undo: true });
                  }}
                >
                  撤销上次恢复
                </button>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <input
            hidden
            ref={input}
            type="file"
            accept="application/json"
            onChange={select}
          />
          <footer>
            <button disabled={!!busy} onClick={close}>
              取消
            </button>
            <button
              className="primary"
              disabled={!!busy}
              onClick={() => (preview ? apply() : input.current.click())}
            >
              {preview
                ? preview.undo
                  ? "确认撤销"
                  : "确认替换"
                : "选择 JSON 文件"}
            </button>
          </footer>
        </dialog>
      )}
    </>
  );
}
