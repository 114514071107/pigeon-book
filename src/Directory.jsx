import React, {
  memo,
  useDeferredValue,
  useMemo,
  useRef,
  useEffect,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Plus,
  SearchX,
  RotateCcw,
  X,
} from "lucide-react";
import { number, caption, compact, types, states } from "./archive";

const pageSize = 30;
const labels = {
  stage: "阶段",
  sex: "性别",
  category: "类别",
  status: "状态",
  loft: "鸽舍",
};
const facets = Object.keys(labels);
const choices = {
  stage: ["幼鸽", "成鸽"],
  sex: ["雄", "雌", "未定"],
  category: types,
  status: states,
};
export function catalog(rows) {
  const birds = rows.filter((r) => !r.stub);
  const lookup = new Map(birds.map((r) => [r.id, r]));
  const related = (id, text) =>
    lookup.has(id) ? caption(lookup.get(id)) : text;
  const keys = new Map();
  const children = new Map();
  let next = 1;
  for (const r of rows) next = Math.max(next, r.id + 1);
  for (const x of birds) {
    keys.set(
      x.id,
      compact(
        [
          number(x),
          x.name,
          x.extra,
          related(x.f, x.father),
          related(x.m, x.mother),
        ].join("\n"),
      ),
    );
    if (x.origin) {
      if (!children.has(x.origin)) children.set(x.origin, []);
      children.get(x.origin).push(x);
    }
  }
  return {
    birds,
    lookup,
    keys,
    children,
    nextId: next,
    lofts: [...new Set(birds.map((x) => x.loft).filter(Boolean))],
  };
}

const LoftStats = memo(function LoftStats({ birds }) {
  const [open, show] = React.useState(false);
  const [loft, choose] = React.useState("");
  const totals = useMemo(() => {
    if (!open) return null;
    const counts = {
      在册: 0,
      存棚: 0,
      成鸽: 0,
      幼鸽: 0,
      雄: 0,
      雌: 0,
      未定: 0,
      转让: 0,
      外借: 0,
      丢失: 0,
      死亡: 0,
    };
    for (const row of birds) {
      if (loft && row.loft !== loft) continue;
      counts.在册++;
      for (const value of [
        row.sex || "未定",
        row.stage || "成鸽",
        row.status || "存棚",
      ])
        if (Object.hasOwnProperty.call(counts, value)) counts[value]++;
    }
    return counts;
  }, [birds, open, loft]);
  return (
    <details
      className="loft-stats"
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>鸽舍统计</summary>
      {totals && (
        <>
          <select
            aria-label="统计鸽舍"
            value={loft}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">全部鸽舍</option>
            {[...new Set(birds.map((x) => x.loft).filter(Boolean))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <dl>
            {Object.entries(totals).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </details>
  );
});

const Results = memo(function Results({ list, page, onSelect, onPage }) {
  const start = page * pageSize;
  const pages = Math.ceil(list.length / pageSize);
  return (
    <>
      <svg width="0" height="0" className="bird-symbol" aria-hidden="true">
        <symbol id="loft-bird" viewBox="0 0 48 48">
          <path
            fill="var(--plume,#536a80)"
            d="M4 44Q15 34 15 23C15 3 36 3 37 18L35 23C30 24 31 28 36 35Q39 40 38 49H4Z"
          />
          <path fill="#fff" opacity=".18" d="M16 17Q22 2 34 12Q24 9 16 17" />
          <path
            fill="var(--neck,#15887d)"
            d="M14 28Q21 38 33 30L36 35Q23 44 11 35Z"
          />
          <path fill="#bacbd8" d="M8 39Q19 34 29 48H4Z" />
          <path fill="#8595ae" d="M20 37Q30 39 35 32L36 35Q29 41 20 37" />
          <path fill="#314251" d="M34 17L44 23L33 21Z" />
          <path fill="#f8faf7" d="M33 19Q34 14 39 19L40 20Z" />
          <circle cx="28" cy="16" r="4.1" fill="#f9b55e" />
          <circle cx="28" cy="16" r="2.6" fill="#1f3039" />
          <circle cx="29" cy="15" r=".95" fill="white" />
        </symbol>
      </svg>
      <div className="row labels">
        <span>标准环 / 昵称</span>
        <span>阶段</span>
        <span>性别</span>
        <span>类别</span>
        <span>所在鸽舍</span>
        <span>状态</span>
      </div>
      {list.slice(start, start + pageSize).map((x) => (
        <button className="row" key={x.id} onClick={() => onSelect(x.id)}>
          <i
            className="plumage"
            data-color={x.color}
            data-stage={x.stage}
            aria-hidden="true"
          >
            <svg viewBox="0 0 48 48">
              <use href="#loft-bird" />
            </svg>
          </i>
          <span className="identity">
            <strong>{number(x)}</strong>
            {x.name && <em>{x.name}</em>}
          </span>
          <span className={x.stage === "幼鸽" ? "young" : ""}>
            {x.stage || "成鸽"}
          </span>
          <span>{x.sex || "未定"}</span>
          <span>{x.category || "待补"}</span>
          <span className="location">{x.loft || "—"}</span>
          <span className="badge" data-status={x.status}>
            {x.status}
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
      {pages > 1 && (
        <nav className="pagination" aria-label="翻页">
          <button
            aria-label="上一页"
            disabled={!page}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          <select
            aria-label="页码"
            value={page}
            onChange={(e) => onPage(+e.target.value)}
          >
            {Array.from({ length: pages }, (_, i) => (
              <option key={i} value={i}>
                第 {i + 1} / {pages} 页
              </option>
            ))}
          </select>
          <button
            aria-label="下一页"
            disabled={page === pages - 1}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </nav>
      )}
    </>
  );
});
export const Directory = memo(function Directory({
  catalog,
  filters,
  filter,
  onSelect,
  onAdd,
  ready,
  Portrait,
}) {
  const { birds, lofts, keys } = catalog;
  const q = useDeferredValue(filters.q || "");
  const search = useRef(null);
  const { stage, sex, category, status, loft } = filters;
  const list = useMemo(() => {
    const term = compact(q);
    const result = [];
    for (let i = birds.length - 1; i >= 0; i--) {
      const x = birds[i];
      if (
        (!stage || stage === (x.stage || "成鸽")) &&
        (!sex || sex === (x.sex || "未定")) &&
        (!category || category === x.category) &&
        (!status || status === x.status) &&
        (!loft || loft === x.loft) &&
        (!term || keys.get(x.id).includes(term))
      )
        result.push(x);
    }
    return result;
  }, [birds, keys, q, stage, sex, category, status, loft]);
  const count = facets.filter((k) => filters[k]).length;
  const page = Math.min(
    filters.page || 0,
    Math.max(0, Math.ceil(list.length / pageSize) - 1),
  );
  function adjust(k, v) {
    filter((old) => ({ ...old, page: 0, [k]: v }));
  }
  function reset() {
    filter({});
  }
  const flip = React.useCallback(
    (n) => {
      filter((old) => ({ ...old, page: n }));
      window.scrollTo(0, 0);
    },
    [filter],
  );
  useEffect(() => {
    const key = (e) => {
      if (
        e.key === "/" &&
        search.current &&
        !document.querySelector("dialog[open]") &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.target === document.body
      ) {
        e.preventDefault();
        search.current.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const add = (
    <button className="primary" disabled={!ready} onClick={onAdd}>
      <Plus />
      添加信鸽
    </button>
  );
  return (
    <>
      <section className="directory-title">
        <h1>我的信鸽 {ready && <small>{birds.length} 羽</small>}</h1>
        {birds.length > 0 && add}
      </section>
      {birds.length > 0 && <LoftStats birds={birds} />}
      <article className="directory">
        {!ready ? (
          <p role="status">正在读取档案…</p>
        ) : !birds.length ? (
          <aside className="welcome">
            <Portrait />
            <h2>添加第一羽信鸽</h2>
            <p>可分段填写足环号，也可先登记无环幼鸽。</p>
            {add}
          </aside>
        ) : (
          <>
            <div className="tools">
              <div className="finder">
                <Search size={19} />
                <input
                  ref={search}
                  type="search"
                  aria-label="搜索信鸽"
                  placeholder="环号、副环、昵称或父母环号"
                  value={filters.q || ""}
                  onChange={(e) => adjust("q", e.target.value)}
                />
                {filters.q ? (
                  <button
                    aria-label="清空搜索"
                    onClick={() => {
                      adjust("q", "");
                      search.current.focus();
                    }}
                  >
                    <X />
                  </button>
                ) : (
                  <kbd>/</kbd>
                )}
              </div>
              <button
                className="toggle"
                aria-expanded={!!filters.expanded}
                onClick={() =>
                  filter({ ...filters, expanded: !filters.expanded })
                }
              >
                <SlidersHorizontal />
                筛选{count ? " " + count : ""}
              </button>
            </div>
            <div className="facets" data-open={!!filters.expanded}>
              {facets.map((k) => (
                <label key={k}>
                  {labels[k]}
                  <select
                    aria-label={k === "loft" ? "所在鸽舍" : labels[k]}
                    value={filters[k] || ""}
                    onChange={(e) => adjust(k, e.target.value)}
                  >
                    <option value="">全部</option>
                    {(choices[k] || lofts).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
              <button
                className="link"
                disabled={!count && !filters.q}
                onClick={reset}
              >
                <RotateCcw />
                重置
              </button>
            </div>
            {(count > 0 || q) && (
              <div className="matches" role="status">
                找到 {list.length} 羽
                {facets
                  .filter((k) => filters[k])
                  .map((k) => (
                    <button key={k} onClick={() => adjust(k, "")}>
                      {filters[k]}
                      <X size={13} />
                    </button>
                  ))}
              </div>
            )}
            {list.length ? (
              <Results
                list={list}
                page={page}
                onSelect={onSelect}
                onPage={flip}
              />
            ) : (
              <aside>
                <SearchX size={38} />
                <h2>没有匹配的信鸽</h2>
                <button className="link" onClick={reset}>
                  清空搜索和筛选
                </button>
              </aside>
            )}
          </>
        )}
      </article>
    </>
  );
});
