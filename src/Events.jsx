import { Pair } from "./Pair";
import React from "react";
import { caption } from "./archive";
import { kinship, speed } from "./eventRules";
export const eventFields = {
  作育: {
    pairCode: "配对编号",
    phase: "配对状态",
    date: "作育日期",
    mate: "配偶",
    young: "子代",
    notes: "备注",
  },
  训赛: {
    type: "类型",
    date: "日期",
    place: "地点",
    km: "距离（公里）",
    time: "用时",
    rank: "名次",
    notes: "备注",
  },
};

export function EventForm({
  rev,
  kind,
  field,
  owner,
  birds,
  rows,
  draft,
  edit,
}) {
  const mate = draft.mateId && birds.find((x) => String(x.id) === draft.mateId);
  const warning = mate && kinship(owner, mate, rows);
  return (
    <>
      {Object.entries(eventFields[kind]).map(([key, label]) => {
        if (key === "phase")
          return (
            <label key={key}>
              配对状态
              <select
                name="phase"
                value={draft.phase || "进行中"}
                onChange={(e) => edit({ ...draft, phase: e.target.value })}
              >
                <option>进行中</option>
                <option>已完成</option>
              </select>
            </label>
          );
        if (draft.taskId && ["type", "date", "km", "place"].includes(key))
          return (
            <label key={key}>
              {label}
              <input readOnly value={draft[key] || ""} />
            </label>
          );
        if (key === "mate")
          return (
            <React.Fragment key={key}>
              <label>
                配偶档案
                <select
                  name="mateId"
                  value={draft.mateId || ""}
                  onChange={(e) => {
                    const selected = birds.find(
                      (x) => String(x.id) === e.target.value,
                    );
                    edit({
                      ...draft,
                      mateId: e.target.value,
                      mate: selected ? caption(selected) : "",
                    });
                  }}
                >
                  <option value="">手动填写或暂不关联</option>
                  {birds
                    .filter((x) => x.id !== owner.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {caption(x)} · {x.country} · {x.sex || "未定"}
                      </option>
                    ))}
                </select>
              </label>
              {!mate && field("mate", "配偶")}
              {mate && <Pair a={owner} b={mate} rows={rows} rev={rev} />}
              {warning && (
                <p className="wide" role="status">
                  近亲提醒 · {warning}。请核对血统后决定是否继续。
                </p>
              )}
              {mate && (
                <small className="wide">
                  雌雄明确的配对，登记幼鸽时自动关联双亲。修改配偶不会改写已登记幼鸽的血统。
                </small>
              )}
            </React.Fragment>
          );
        return field(
          key,
          key === "time" ? "用时（时:分:秒）" : label,
          key === "type" ? ["训练", "比赛"] : null,
          ["date", "type"].includes(key),
          key === "type",
        );
      })}
      {kind === "训赛" && (
        <p role="status" className="wide">
          {speed(draft) || "填写公里数与用时（如 01:30:00）可计算分速"}
        </p>
      )}
    </>
  );
}
