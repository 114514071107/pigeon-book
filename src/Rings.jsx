import React, { useState } from "react";
import { compact, today, caption } from "./archive";
export function inventory(rows) {
  const used = new Map(
    rows
      .filter((x) => x.ring && compact(x.country || "中国") === "中国")
      .map((x) => [compact(x.ring), x]),
  );
  return rows
    .filter((x) => x.stub && x.poolNumber)
    .map((x) => ({ ...x, assigned: used.get(compact(x.poolNumber)) }));
}
export function Rings({ rows, next, save, busy, onSelect }) {
  const [data, set] = useState({
    year: today().slice(0, 4),
    region: "",
    serial: "",
    count: "1",
  });
  const [batch, show] = useState([]),
    [error, warn] = useState(""),
    [query, search] = useState("");
  const stock = inventory(rows);
  const list = stock.filter((x) =>
    compact(x.poolNumber).includes(compact(query)),
  );
  function generate(e) {
    e.preventDefault();
    const { year, region, serial, count } = data;
    const end = Number(serial) + Number(count) - 1;
    if (
      !/^\d{4}$/.test(year) ||
      !/^\d{2}$/.test(region) ||
      !/^\d{1,10}$/.test(serial) ||
      !Number.isInteger(+count) ||
      count < 1 ||
      count > 1000 ||
      String(end).length > serial.length
    )
      return warn(
        "请填四位年份、两位地区码、1–10 位流水号及 1–1000 枚数量，末号不能超出流水号位数。",
      );
    const numbers = Array.from({ length: +count }, (_, i) =>
      [
        year,
        region,
        String(Number(serial) + i).padStart(serial.length, "0"),
      ].join("-"),
    );
    const taken = new Set(
      rows
        .filter((x) => compact(x.country || "中国") === "中国")
        .map((x) => compact(x.poolNumber || x.ring)),
    );
    const duplicate = numbers.find((n) => taken.has(compact(n)));
    if (duplicate) return warn("足环已存在或已使用 · " + duplicate);
    show(numbers);
  }
  return (
    <div className="operations">
      <section>
        <h1>足环管理</h1>
      </section>
      <article>
        <form onSubmit={generate}>
          <h2>普通环批量入库</h2>
          <div className="op-grid">
            {Object.entries({
              year: "起始年份",
              region: "足环地区码",
              serial: "起始流水号",
              count: "足环数量",
            }).map(([k, v]) => (
              <label key={k}>
                {v}
                <input
                  required
                  inputMode="numeric"
                  maxLength={10}
                  placeholder={k === "region" ? "01" : "00001"}
                  value={data[k]}
                  onChange={(e) => {
                    warn("");
                    show([]);
                    set({ ...data, [k]: e.target.value });
                  }}
                />
              </label>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <button className={batch.length ? "" : "primary"} disabled={busy}>
            生成足环号
          </button>
          {batch.length > 0 && (
            <>
              <p>
                {batch[0]} 至 {batch[batch.length - 1]} · 共 {batch.length} 枚
              </p>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={async () => {
                  if (
                    await save([
                      ...rows,
                      ...batch.map((poolNumber, i) => ({
                        id: next + i,
                        stub: true,
                        poolNumber,
                      })),
                    ])
                  )
                    show([]);
                }}
              >
                确认入库
              </button>
            </>
          )}
        </form>
      </article>
      <article className="inventory">
        <h2>
          库存 {stock.length} 枚 · 空闲{" "}
          {stock.filter((x) => !x.assigned).length} 枚
        </h2>
        <input
          aria-label="搜索足环"
          placeholder="搜索足环"
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {list.slice(0, 100).map((x) => (
          <div key={x.id} className="brood-line">
            {x.poolNumber}
            {x.assigned ? (
              <button className="link" onClick={() => onSelect(x.assigned.id)}>
                {caption(x.assigned)}
              </button>
            ) : (
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm("移除空闲足环 " + x.poolNumber + "？")) {
                    show([]);
                    save(rows.filter((r) => r.id !== x.id));
                  }
                }}
              >
                空闲 · 移除
              </button>
            )}
          </div>
        ))}
        {list.length > 100 && <p>显示前 100 枚，请搜索更多环号。</p>}
      </article>
    </div>
  );
}
