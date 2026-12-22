import React, { useRef, useState } from "react";
import { Download, FileSpreadsheet, FileJson } from "lucide-react";
import { exportCsv, previewCsv } from "./csv";
import { request, today } from "./archive";

function download(csv) {
  const isCsv = csv !== undefined;
  if (window.PigeonStore) {
    if (isCsv) window.PigeonStore.csv(csv);
    else window.PigeonStore.exportJson();
    return;
  }
  if (window.chrome?.webview) {
    window.chrome.webview.postMessage(isCsv ? "csv:" + csv : "export-json");
    return;
  }
  const link = document.createElement("a");
  link.href = isCsv
    ? URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    : "./api/export";
  link.download = "Guiyu-" + today() + (isCsv ? ".csv" : ".json");
  link.click();
  if (isCsv) setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function Exchange({ rows, rev, onRestored, renderImport }) {
  const [mode, show] = useState(""),
    [error, warn] = useState(""),
    [preview, set] = useState(null),
    [busy, lock] = useState(false);
  const input = useRef();
  function close() {
    if (busy) return;
    show("");
    warn("");
    set(null);
  }
  function saveFile(content) {
    download(content);
    close();
  }
  async function choose(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    warn("");
    set(null);
    lock(true);
    try {
      set(await previewCsv(file, rows, rev));
    } catch (err) {
      warn(err.message);
    } finally {
      lock(false);
    }
  }
  async function apply() {
    lock(true);
    try {
      if (rows.length) {
        try {
          await request("protection?before", {});
        } catch {
          throw Error("导入前快照失败，未导入。请检查可用空间。");
        }
      }
      await request("save", preview.change);
      onRestored(
        "已新增 " +
          preview.rows.length +
          " 羽信鸽，跳过 " +
          preview.skipped +
          " 条重复记录",
      );
    } catch (err) {
      warn(err.message);
      lock(false);
    }
  }
  return (
    <>
      {renderImport(() => show("csv"))}
      <button className="export-json" onClick={() => show("export")}>
        <Download size={17} />
        导出数据
      </button>
      {mode && (
        <dialog
          className="restore exchange"
          aria-label={mode === "export" ? "导出数据" : "CSV 批量导入"}
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
        >
          {mode === "export" ? (
            <>
              <h2>导出数据</h2>
              <p>
                导出全部在册信鸽，不受筛选条件影响。文件未加密，请妥善保管。
              </p>
              <button className="format" onClick={() => saveFile()}>
                <FileJson />
                JSON 完整备份
              </button>
              <p>用于换机或恢复，包含照片、血统关联和作育训赛记录。</p>
              <button
                className="format"
                onClick={() => saveFile(exportCsv(rows))}
              >
                <FileSpreadsheet />
                CSV 基本档案
              </button>
              <p>用于表格整理。父母仅保留环号，不含照片和历史记录。</p>
              <footer>
                <button onClick={close}>取消</button>
              </footer>
            </>
          ) : (
            <>
              <h2>CSV 批量导入</h2>
              <p>
                只新增档案，同一国家或地区的重复足环将跳过。无环鸽无法按足环去重。父母环号仅作文字记录。
              </p>
              <button
                className="format"
                disabled={busy}
                onClick={() => download(exportCsv([]))}
              >
                <Download />
                下载 CSV 模板
              </button>
              <p>请用 UTF-8 保存，环号列设为文本。无环鸽请在“无环”列填“是”。</p>
              <input
                hidden
                type="file"
                accept=".csv,text/csv"
                ref={input}
                onChange={choose}
              />
              {preview && (
                <>
                  <p>{preview.name}</p>
                  <strong>
                    可新增 {preview.rows.length} 羽 · 重复 {preview.skipped} 条
                    · 错误 {preview.errors.length} 条
                  </strong>
                  {preview.unringed > 0 && (
                    <p>
                      其中无环鸽 {preview.unringed} 羽，请确认没有重复导入。
                    </p>
                  )}
                  {preview.errors.length > 0 && (
                    <p role="alert">
                      请修正后重新选择文件。
                      {preview.errors.slice(0, 5).map((t) => (
                        <React.Fragment key={t}>
                          <br />
                          {t}
                        </React.Fragment>
                      ))}
                    </p>
                  )}
                </>
              )}
              {error && <p role="alert">{error}</p>}
              {busy && <p role="status">正在处理…</p>}
              <footer>
                <button disabled={busy} onClick={close}>
                  取消
                </button>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => input.current.click()}
                >
                  {preview ? "重新选择" : "选择 CSV 文件"}
                </button>
                {preview?.rows.length > 0 && !preview.errors.length && (
                  <button className="primary" disabled={busy} onClick={apply}>
                    确认新增
                  </button>
                )}
              </footer>
            </>
          )}
        </dialog>
      )}
    </>
  );
}
