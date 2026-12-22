import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  ChevronRight,
  Trash2,
  HardDrive,
  History,
  X,
} from "lucide-react";
import { request, caption } from "./archive";

const when = (name) =>
  name
    ? name.slice(6, 16) + " " + name.slice(17, 19) + ":" + name.slice(19, 21)
    : "尚未备份";
const mb = (bytes) => (bytes / 1048576).toFixed(1) + " MB";

export function Safety({ rev, births, onRestored }) {
  const [info, set] = useState({ files: [] }),
    [open, show] = useState(false),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  async function run(op = "status") {
    try {
      const value = await request(
        "protection?" + op,
        ["backup", "reset"].includes(op) ? {} : undefined,
      );
      set((old) => ({ ...old, ...value }));
    } catch (e) {
      warn(e.message);
    }
  }
  useEffect(() => {
    if (rev) run(open ? "details" : "status");
  }, [rev, open]);
  useEffect(() => {
    if (!info.running && !info.pending) return;
    const t = setTimeout(
      () => run(open ? "details" : "status"),
      info.running ? 800 : 30000,
    );
    return () => clearTimeout(t);
  }, [info, open]);
  useEffect(() => {
    const done = (e) => {
      if (e.type === "backup-folder" || e.data === "backup-folder")
        run("backup");
    };
    window.addEventListener("backup-folder", done);
    window.chrome?.webview?.addEventListener("message", done);
    return () => {
      window.removeEventListener("backup-folder", done);
      window.chrome?.webview?.removeEventListener("message", done);
    };
  }, []);
  async function recover(item) {
    if (item.row.origin && !births.some((b) => b.key === item.row.origin)) {
      warn("原作育记录不存在，请先找回来源档案或恢复完整备份");
      return;
    }
    lock(true);
    try {
      await request("save", { rev, recover: item.batch });
      onRestored("已找回 " + caption(item.row));
    } catch (e) {
      warn(e.message);
      lock(false);
    }
  }
  return (
    <>
      <button
        className="safety"
        onClick={() => {
          warn("");
          show(true);
        }}
      >
        <ShieldCheck size={17} />
        {info.running
          ? "正在备份…"
          : info.error ||
            (info.pending
              ? info.pending + " 次修改待备份"
              : info.files.some((n) => !n.includes("-csv"))
                ? "已备份 " + when(info.files.find((n) => !n.includes("-csv")))
                : "尚未备份")}
        <b>备份与回收站</b>
        <ChevronRight size={15} />
      </button>
      {open && (
        <dialog
          className="safety-panel"
          aria-label="备份与回收站"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show(false)}
        >
          <section>
            <h2>备份与回收站</h2>
            <button aria-label="关闭" onClick={() => show(false)}>
              <X />
            </button>
          </section>
          <h3>
            <History size={18} />
            自动备份
          </h3>
          <p>
            每天首次修改后备份，有新修改时每 30 分钟补备份。另保留最近 3 份 CSV
            导入前快照。常规备份保留近 7 天和近 4
            周的副本。文件未加密，请妥善保管。
          </p>
          <p>本机 · {info.local}</p>
          <p>
            外部 ·{" "}
            {info.external?.replace(/^content:.*?\/tree\//, "") || "未设置"}
          </p>
          {!info.external ? (
            <p>建议选择独立设备上的外部目录，避免设备损坏时丢失档案。</p>
          ) : (
            <p>
              上次外部复制 ·{" "}
              {info.mirrored
                ? new Date(info.mirrored).toLocaleString()
                : "暂无记录"}
              {Date.now() - info.mirrored > 604800000 && " · 请检查外部副本"}
            </p>
          )}
          {info.error && <p role="alert">{info.error}</p>}
          <div className="actions">
            <button
              className="primary"
              disabled={info.running}
              onClick={() => run("backup")}
            >
              {info.running ? "正在备份…" : "立即备份"}
            </button>
            {(window.PigeonStore || window.chrome?.webview) && (
              <button
                onClick={() =>
                  window.PigeonStore
                    ? window.PigeonStore.backupPicker("")
                    : window.chrome.webview.postMessage("backup-folder")
                }
              >
                选择外部目录
              </button>
            )}
            {info.external && (
              <button onClick={() => run("reset")}>停止外部复制</button>
            )}
          </div>
          <details>
            <summary>本机副本 · {info.files.length} 份</summary>
            {info.files.map((name) => (
              <section key={name}>
                {name}
                {window.PigeonStore && (
                  <button onClick={() => window.PigeonStore.backupPicker(name)}>
                    另存
                  </button>
                )}
              </section>
            ))}
          </details>
          <h3>
            <Trash2 size={18} />
            回收站
          </h3>
          <p>删除后保留 30 天，不随 JSON 导出。恢复整库后请核对关联。</p>
          {error && <p role="alert">{error}</p>}
          {!info.bin?.length && <p>暂无删除记录</p>}
          {info.bin?.map((item) => (
            <section key={item.batch}>
              <div>
                {caption(item.row)}
                <br />
                <small>{new Date(item.stamp).toLocaleDateString()} 删除</small>
              </div>
              <button disabled={busy} onClick={() => recover(item)}>
                找回
              </button>
            </section>
          ))}
          <h3>
            <HardDrive size={18} />
            存储诊断
          </h3>
          {info.size != null && (
            <p>
              在册照片占用 {mb(info.size)} · 剩余 {mb(info.free)}
            </p>
          )}
          {info.free < 104857600 && (
            <p role="alert">可用空间不足 100 MB，请先清理空间。</p>
          )}
          <button onClick={() => run("audit")}>检查备份完整性</button>
          {info.audit && <p>{info.audit}</p>}
          <button onClick={() => run("check")}>检查数据库</button>
          {info.ok != null && (
            <p>{info.ok ? "数据库检查通过" : "数据库异常，请先保留原文件"}</p>
          )}
        </dialog>
      )}
    </>
  );
}
