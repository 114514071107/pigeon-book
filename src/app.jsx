import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Bird, Plus, Search, X, ChevronRight, Trash2 } from "lucide-react";
import "./app.css";

const fields = {
  ring: "足环号",
  name: "鸽名",
  sex: "性别",
  born: "出壳日期",
  color: "羽色",
  eye: "眼砂",
  father: "父鸽足环号",
  mother: "母鸽足环号",
  notes: "备注",
};
const choices = {
  color: ["灰", "雨点", "深雨点", "绛", "白", "花", "黑"],
  eye: ["黄眼", "砂眼", "牛眼"],
};
async function api(path = "", method = "GET", body) {
  if (window.PigeonStore) {
    const result = JSON.parse(
      window.PigeonStore.request(method, path, JSON.stringify(body || {})),
    );
    if (result.error) throw Error(result.error);
    return result.data;
  }
  const r = await fetch("/api/birds" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data);
  return data;
}
function Portrait() {
  return (
    <svg viewBox="0 0 240 170" width="210" aria-hidden="true">
      <circle cx="116" cy="84" r="74" fill="#e2efec" />
      <path
        d="M8 94h37m-22-9h38m124 39h45M165 24h36"
        stroke="#92bcb6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M151 59l43 13-40 5" fill="#354358" />
      <path
        d="M91 147C53 132 38 93 65 75Q90 58 95 38C107 5 161 17 165 57Q144 74 164 101Q178 121 151 149Q121 165 91 147"
        fill="#52687b"
      />
      <path d="M73 69Q99 96 151 74L150 84Q104 114 66 80" fill="#409c92" />
      <path d="M64 85Q98 121 154 89L160 98Q113 141 64 103" fill="#38546a" />
      <path d="M42 106Q68 72 125 133L138 155Q78 171 42 106" fill="#98adbc" />
      <path
        d="M56 119q24-11 53 16M66 132q24-6 39 9"
        stroke="#53697e"
        strokeWidth="6"
        fill="none"
      />
      <path d="M151 64q9-19 22-2l-4 4" fill="#f6efe0" />
      <circle cx="135" cy="45" r="11" fill="#f2b969" />
      <circle cx="135" cy="45" r="6" fill="#192e39" />
      <circle cx="137" cy="43" r="2" fill="white" />
    </svg>
  );
}
function App() {
  const [rows, setRows] = useState(null),
    [query, search] = useState(""),
    [sex, filter] = useState("全部"),
    [draft, edit] = useState(null),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  async function load() {
    try {
      setRows(await api());
    } catch (e) {
      warn("读取失败，请刷新页面重试");
    }
  }
  useEffect(() => {
    load();
  }, []);
  function open(b) {
    warn("");
    edit(b);
  }
  async function save(remove = false) {
    if (
      busy ||
      (remove &&
        !confirm("确定删除 " + draft.ring + " 的档案？删除后无法恢复。"))
    )
      return;
    lock(true);
    warn("");
    try {
      await api(
        draft.id ? "/" + draft.id : "",
        remove ? "DELETE" : draft.id ? "PUT" : "POST",
        remove ? undefined : draft,
      );
      open(null);
      search("");
      filter("全部");
      await load();
    } catch (e) {
      warn(e.message);
    } finally {
      lock(false);
    }
  }
  const shown =
    rows?.filter(
      (b) =>
        (sex === "全部" || (b.sex || "未定") === sex) &&
        [b.ring, b.name, b.father, b.mother].some((v) =>
          v.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    ) || [];
  return (
    <>
      <header>
        <div>
          <Bird size={32} />
          归羽<span>信鸽档案簿</span>
        </div>
      </header>
      <main>
        <section>
          <h1>
            我的信鸽 <small>{rows?.length ?? "–"} 羽</small>
          </h1>
          {rows?.length > 0 && (
            <button className="primary" onClick={() => open({})}>
              <Plus />
              添加信鸽
            </button>
          )}
        </section>
        <article>
          <nav>
            <div className="tabs">
              {["全部", "雄", "雌", "未定"].map((s) => (
                <button
                  key={s}
                  className={sex === s ? "active" : ""}
                  onClick={() => filter(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="search">
              <Search size={18} />
              <input
                type="search"
                placeholder="搜索足环号、鸽名或父母环号"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
          </nav>
          {!draft && error ? (
            <p role="alert">{error}</p>
          ) : !rows ? (
            <p>正在读取档案…</p>
          ) : !shown.length ? (
            <aside>
              {!rows.length ? (
                <>
                  <Portrait />
                  <h2>添加第一羽信鸽</h2>
                  <p>填写足环号即可建档，其他信息随时可以补充。</p>
                  <button className="primary" onClick={() => open({})}>
                    <Plus />
                    添加信鸽
                  </button>
                </>
              ) : (
                <>
                  <p>没有匹配的信鸽</p>
                  <button
                    onClick={() => {
                      filter("全部");
                      search("");
                    }}
                  >
                    清空筛选
                  </button>
                </>
              )}
            </aside>
          ) : (
            <>
              <div className="row labels">
                <span>足环号 / 鸽名</span>
                <span>性别</span>
                <span>羽色</span>
                <span>眼砂</span>
                <span>出壳日期</span>
              </div>
              {shown.map((b) => (
                <button className="row" key={b.id} onClick={() => open(b)}>
                  <span>
                    <strong>{b.ring}</strong>
                    {b.name && <em>{b.name}</em>}
                  </span>
                  <span>{b.sex || "未定"}</span>
                  <span>{b.color || "—"}</span>
                  <span>{b.eye || "—"}</span>
                  <span>{b.born || "—"}</span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </>
          )}
        </article>
      </main>
      {draft && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) open(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <section>
              <h2>{draft.id ? "信鸽档案" : "添加信鸽"}</h2>
              <button
                type="button"
                aria-label="关闭"
                disabled={busy}
                onClick={() => open(null)}
              >
                <X />
              </button>
            </section>
            <div className="fields">
              {Object.entries(fields).map(([key, title]) => {
                const props = {
                  value: draft[key] || "",
                  onChange: (e) => edit({ ...draft, [key]: e.target.value }),
                  name: key,
                };
                return (
                  <label key={key}>
                    {title}
                    {key === "ring" && <b> *</b>}
                    {key === "notes" ? (
                      <textarea {...props} maxLength={2000} />
                    ) : key === "sex" ? (
                      <select {...props}>
                        <option value="">未定</option>
                        <option>雄</option>
                        <option>雌</option>
                      </select>
                    ) : (
                      <input
                        {...props}
                        required={key === "ring"}
                        maxLength={64}
                        placeholder={
                          key === "ring" ? "例如 2026-01-1234567" : ""
                        }
                        type={key === "born" ? "date" : "text"}
                        list={choices[key] ? key : undefined}
                      />
                    )}
                    {choices[key] && (
                      <datalist id={key}>
                        {choices[key].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </datalist>
                    )}
                  </label>
                );
              })}
            </div>
            {error && <p role="alert">{error}</p>}
            <footer>
              {draft.id && (
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => save(true)}
                >
                  <Trash2 size={17} />
                  删除
                </button>
              )}
              <button disabled={busy} type="button" onClick={() => open(null)}>
                取消
              </button>
              <button className="primary" disabled={busy}>
                保存档案
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
