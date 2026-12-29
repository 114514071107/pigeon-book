import React, { useMemo, useDeferredValue } from "react";
import { Plus, Pencil, ArrowLeft } from "lucide-react";
import { compact, caption } from "./archive";
import "./breeding.css";

export function Breeding({
  births,
  directory,
  state,
  change,
  onSelect,
  onEdit,
  onChild,
  onAddBird,
}) {
  const { lookup, children, birds } = directory;
  const query = useDeferredValue(state.query || "");
  const phase = state.phase || "";
  const stage = state.stage || "";
  const list = useMemo(() => {
    const term = compact(query);
    return births
      .map((record) => {
        const { owner, event, key } = record;
        const mate = lookup.get(Number(event.mateId));
        const young = children.get(key) || [];
        return { ...record, mate, young };
      })
      .filter(({ owner, event, young, mate }) => {
        if (phase && phase !== (event.phase || "进行中")) return false;
        if (stage && (stage === "linked") !== Boolean(young.length))
          return false;
        return (
          !term ||
          [
            event.date,
            event.pairCode,
            event.young,
            event.notes,
            owner.loft,
            mate ? caption(mate) : event.mate,
            caption(owner),
            ...young.map(caption),
          ].some((text) => compact(text).includes(term))
        );
      })
      .sort((a, b) => b.event.date.localeCompare(a.event.date));
  }, [births, lookup, children, query, stage, phase]);
  const page = Math.min(
    state.page || 0,
    Math.max(0, Math.ceil(list.length / 30) - 1),
  );
  const bird = (x) => (
    <button key={x.id} className="link" onClick={() => onSelect(x.id)}>
      {caption(x)}
    </button>
  );
  return (
    <div className="breeding">
      <section className="directory-title">
        <h1>作育管理</h1>
        {birds.length > 0 && (
          <button className="primary" onClick={() => onEdit(null)}>
            <Plus />
            添加作育
          </button>
        )}
      </section>
      <article>
        <div className="breeding-tools">
          <input
            type="search"
            aria-label="搜索作育记录"
            placeholder="环号、昵称、子代或备注"
            value={state.query || ""}
            onChange={(e) =>
              change({ ...state, query: e.target.value, page: 0 })
            }
          />
          <select
            aria-label="子代登记情况"
            value={stage}
            onChange={(e) =>
              change({ ...state, stage: e.target.value, page: 0 })
            }
          >
            <option value="">全部记录</option>
            <option value="pending">未关联子代</option>
            <option value="linked">已关联子代</option>
          </select>
        </div>
        <div className="book-tabs" style={{ margin: "0 12px 12px" }}>
          {["", "进行中", "已完成"].map((p) => (
            <button
              key={p}
              aria-pressed={p === phase}
              onClick={() => change({ ...state, phase: p, page: 0 })}
            >
              {p || "全部配对"}
            </button>
          ))}
        </div>
        <div className="breeding-total">
          {list.length} 条作育记录 · 已关联{" "}
          {list.reduce((n, x) => n + x.young.length, 0)} 羽子代
        </div>
        {!list.length && (
          <aside>
            {!birds.length ? (
              <>
                <p>先为作育鸽建立档案</p>
                <button className="primary" onClick={onAddBird}>
                  添加信鸽
                </button>
              </>
            ) : births.length ? (
              <>
                <p>没有匹配的作育记录</p>
                <button onClick={() => change({})}>清除筛选</button>
              </>
            ) : (
              "暂无作育记录，点击「添加作育」登记第一对信鸽。"
            )}
          </aside>
        )}
        {list.slice(page * 30, page * 30 + 30).map((item) => {
          const { owner, event, key, mate, young } = item;
          return (
            <div key={key} className="brood">
              <div className="brood-line">
                <strong>
                  {event.date} · {event.phase || "进行中"} {event.pairCode}
                </strong>
                <button onClick={() => onEdit(item)}>
                  <Pencil />
                  编辑作育
                </button>
              </div>
              <div className="brood-pair">
                <div>作育鸽{bird(owner)}</div>
                <div>
                  配偶
                  {mate ? bird(mate) : <span>{event.mate || "未填写"}</span>}
                </div>
              </div>
              {event.young && <p>子代记录 · {event.young}</p>}
              {event.notes && <p>{event.notes}</p>}
              <div className="brood-line">
                {young.map(bird)}
                <button className="link" onClick={() => onChild(item)}>
                  <Plus />
                  登记幼鸽
                </button>
              </div>
            </div>
          );
        })}
        {list.length > 30 && (
          <div className="brood-line">
            <button
              disabled={!page}
              onClick={() => change({ ...state, page: page - 1 })}
            >
              <ArrowLeft />
              上一页
            </button>
            {page + 1} / {Math.ceil(list.length / 30)}
            <button
              disabled={(page + 1) * 30 >= list.length}
              onClick={() => change({ ...state, page: page + 1 })}
            >
              下一页
            </button>
          </div>
        )}
      </article>
    </div>
  );
}
