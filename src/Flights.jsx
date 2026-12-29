import { Form, Issue } from "./Feedback";
import React, { useState, useMemo } from "react";
import { caption, compact, today } from "./archive";
import { MapPin, Trophy, Navigation } from "lucide-react";
import { speed } from "./eventRules";
function distance(a, b) {
  const parse = (s) =>
    s
      .trim()
      .split(/[,，]/)
      .map((x) => (x.trim() ? Number(x) : NaN));
  const points = [parse(a), parse(b)];
  if (
    !points.every(
      (p) => p.length === 2 && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180,
    )
  )
    return "";
  const [[x, y], [u, v]] = points.map((p) => p.map((n) => (n * Math.PI) / 180));
  const h =
    Math.sin((x - u) / 2) ** 2 +
    Math.cos(x) * Math.cos(u) * Math.sin((y - v) / 2) ** 2;
  return (12742 * Math.asin(Math.sqrt(Math.min(1, h)))).toFixed(3);
}
export function Flights({
  birds,
  rows,
  save,
  busy,
  onSelect,
  lofts,
  view,
  setView,
}) {
  const [draft, set] = useState(null),
    [q, search] = useState(""),
    [selected, pick] = useState([]),
    [limit, more] = useState(30);
  const groups = useMemo(() => {
    const all = new Map();
    for (const bird of birds)
      for (const [i, event] of (bird.训赛 || []).entries()) {
        const key = event.taskId || "old:" + bird.id + ":" + i;
        if (!all.has(key)) all.set(key, { event, members: [] });
        all.get(key).members.push({ bird, event, i });
      }
    return [...all.values()].sort((a, b) =>
      b.event.date.localeCompare(a.event.date),
    );
  }, [birds]);
  const type =
    view.type ||
    (groups.some((g) => g.event.type === "比赛") &&
    !groups.some((g) => g.event.type === "训练")
      ? "比赛"
      : "训练");
  const tasks = groups.filter((g) => g.event.type === type);
  const active = tasks.filter((g) => g.event.phase === "进行中").length;
  const done = view.done ?? (tasks.length > 0 && !active);
  const finish = (done) => setView({ type, done });
  const list = groups.filter(
    (g) => g.event.type === type && (g.event.phase !== "进行中") === done,
  );
  const options = birds.filter((x) => compact(caption(x)).includes(compact(q)));
  const km = draft && distance(draft.homeGPS, draft.releaseGPS);
  async function submit(e) {
    e.preventDefault();
    const task = {
      ...draft,
      type,
      km: km || draft.km,
      phase: "进行中",
      taskId: Date.now() + "-" + Math.random().toString(36).slice(2),
    };
    const members = new Set(selected);
    if (
      await save(
        rows.map((x) =>
          members.has(x.id)
            ? {
                ...x,
                训赛: [task, ...(x.训赛 || [])].sort((a, b) =>
                  b.date.localeCompare(a.date),
                ),
              }
            : x,
        ),
      )
    ) {
      set(null);
      finish(false);
      window.scrollTo(0, 0);
    }
  }
  function complete(group) {
    const updates = new Map(
      group.members.map(({ bird, event }) => [bird.id, event]),
    );
    save(
      rows.map((x) =>
        updates.has(x.id)
          ? {
              ...x,
              训赛: x.训赛.map((e) =>
                e === updates.get(x.id) ? { ...e, phase: "已完成" } : e,
              ),
            }
          : x,
      ),
    );
  }
  return (
    <div className="operations">
      <section>
        <h1>{draft ? "创建" + type : "训赛管理"}</h1>
        {draft ? (
          <button disabled={busy} onClick={() => set(null)}>
            取消
          </button>
        ) : (
          <button
            disabled={!birds.length}
            className="primary"
            onClick={() => {
              set({ date: today(), homeGPS: "", releaseGPS: "", km: "" });
              pick([]);
              search("");
            }}
          >
            添加{type}
          </button>
        )}
      </section>
      {draft ? (
        <article>
          <Form onSubmit={submit}>
            <h2>任务与路线</h2>
            <div className="op-grid">
              {Object.entries({
                task: "任务名称",
                date: "日期",
                loft: "鸽棚地址",
                place: "放飞地",
                homeGPS: "鸽棚坐标",
                releaseGPS: "放飞坐标",
                km: "空距（公里）",
                towns: "途经城镇（逗号分隔）",
              }).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    type={
                      k === "date" ? "date" : k === "km" ? "number" : "text"
                    }
                    name={k}
                    aria-label={label}
                    required={["task", "date", "loft", "place"].includes(k)}
                    pattern={
                      ["task", "loft", "place"].includes(k)
                        ? ".*\\S.*"
                        : undefined
                    }
                    placeholder={k.endsWith("GPS") ? "选填，纬度,经度" : ""}
                    list={k === "loft" ? "lofts-flight" : undefined}
                    maxLength={100}
                    min={k === "km" ? 0 : undefined}
                    step="any"
                    value={k === "km" && km ? km : draft[k] || ""}
                    readOnly={k === "km" && !!km}
                    onChange={(e) => set({ ...draft, [k]: e.target.value })}
                  />
                  <Issue name={k} aria-label={label} />
                </label>
              ))}
            </div>
            <datalist id="lofts-flight">
              {lofts.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            {(draft.homeGPS || draft.releaseGPS) && !km && (
              <p>请填写两组有效坐标或清空坐标后手填空距。</p>
            )}
            <h2>选择信鸽</h2>
            <p>
              已选 {selected.length} 羽 · 途经{" "}
              {draft.towns?.split(/[,，]/).filter((x) => x.trim()).length || 0}{" "}
              个城镇
            </p>
            <input
              type="search"
              placeholder="搜索参训或参赛鸽"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <div className="flight-pick">
              {options.slice(0, 100).map((x) => (
                <label key={x.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(x.id)}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...selected, x.id]
                          : selected.filter((id) => id !== x.id),
                      )
                    }
                  />
                  {caption(x)}
                </label>
              ))}
              {options.length > 100 && "显示前 100 羽，可搜索更多"}
            </div>
            <button
              className="primary"
              disabled={
                busy ||
                !selected.length ||
                !!((draft.homeGPS || draft.releaseGPS) && !km)
              }
            >
              开始{type}
            </button>
          </Form>
        </article>
      ) : (
        <>
          <div className="flight-switch">
            <div className="book-tabs" aria-label="训赛类型">
              {["训练", "比赛"].map((x) => (
                <button
                  key={x}
                  aria-pressed={type === x}
                  onClick={() => setView({ type: x })}
                >
                  {x}
                </button>
              ))}
            </div>
            <div className="book-tabs">
              {[false, true].map((x) => (
                <button
                  key={String(x)}
                  aria-pressed={done === x}
                  onClick={() => finish(x)}
                >
                  {type}
                  {x ? "记录" : "中"}
                  <span aria-hidden="true">
                    {x ? tasks.length - active : active}
                  </span>
                </button>
              ))}
            </div>
          </div>
          {!list.length && (
            <aside className="empty-flight">
              {type === "训练" ? <Navigation /> : <Trophy />}
              {birds.length ? "暂无相关任务" : "请先在信鸽档案添加信鸽"}
            </aside>
          )}
          {list.slice(0, limit).map(({ event: e, members }, i) => (
            <article key={i}>
              <strong>
                {e.date} · {e.task || type} · {members.length} 羽
              </strong>
              {(e.loft || e.place || e.km) && (
                <p className="route-line">
                  <MapPin size={16} />
                  {[e.loft, e.place].filter(Boolean).join(" → ")}{" "}
                  {e.km && e.km + " 公里"}
                </p>
              )}
              {e.towns && <p>途经 {e.towns}</p>}
              {members.map(({ bird, event }) => (
                <button
                  className="link"
                  key={bird.id}
                  onClick={() => onSelect(bird.id)}
                >
                  {caption(bird)} {speed(event)}{" "}
                  {event.rank && "名次 " + event.rank}
                </button>
              ))}
              {!done && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => complete(list[i])}
                >
                  结束{type}
                </button>
              )}
            </article>
          ))}
          {list.length > limit && (
            <button onClick={() => more(limit + 30)}>查看更多</button>
          )}
        </>
      )}
    </div>
  );
}
