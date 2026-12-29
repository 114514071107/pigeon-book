import React, { useMemo, useState, useEffect } from "react";
import { pedigreeValue, percent } from "./eventRules";
import { caption, preview } from "./archive";

function Profile({ bird, label, rev }) {
  const [photo, setPhoto] = useState("");
  useEffect(() => {
    let active = true;
    setPhoto("");
    if (bird.photos?.[0])
      preview(bird.id + "/0", rev)
        .then((x) => {
          if (active) setPhoto(x);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [bird, rev]);
  return (
    <div>
      {label} · {bird.sex || "未定"}
      {photo && (
        <img className="pair-photo" alt={label + "全身照"} src={photo} />
      )}
      <strong>{caption(bird)}</strong>
      <span>
        {[bird.loft, bird.color, bird.eye].filter(Boolean).join(" · ") ||
          "未补充特征"}
      </span>
      {bird.notes && <span>{bird.notes}</span>}
    </div>
  );
}
export function Pair({ a, b, rows, rev }) {
  const value = useMemo(() => pedigreeValue(rows, a.id, b.id), [rows, a, b]);
  return (
    <div className="wide pair-report">
      <div className="brood-pair">
        <Profile bird={a} label="作育鸽" rev={rev} />
        <Profile bird={b} label="配偶" rev={rev} />
      </div>
      <p>
        配对近血值 · 预计子代近交系数 <b>{percent(value)}</b>
      </p>
      <p>双亲加性亲缘系数 {percent(2 * value)}</p>
      <small>
        按全部已关联血统估算。未知祖先按无关处理，缺失可能低估。0%
        仅表示未发现共同血缘。
      </small>
    </div>
  );
}
export function Compare({ bird, birds, rows, rev }) {
  const [other, set] = useState("");
  const mate = birds.find((x) => String(x.id) === other && x !== bird);
  return (
    <details className="compare">
      <summary>
        近血值 · 本鸽近交系数{" "}
        {bird.f && bird.m
          ? percent(pedigreeValue(rows, bird.f, bird.m))
          : "双亲资料不足"}
      </summary>
      <label>
        选择另一羽信鸽试配
        <select value={other} onChange={(e) => set(e.target.value)}>
          <option value="">请选择</option>
          {birds
            .filter((x) => x !== bird)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {caption(x)}
              </option>
            ))}
        </select>
      </label>
      {mate && <Pair a={bird} b={mate} rows={rows} rev={rev} />}
    </details>
  );
}
