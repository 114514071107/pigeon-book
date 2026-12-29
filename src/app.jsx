import { Form, Issue, useConfirmation, Notice } from "./Feedback";
import { Compare } from "./Pair";
import { Rings, inventory } from "./Rings";
import { Flights } from "./Flights";
import { Breeding } from "./Breeding";
import { EventForm, eventFields } from "./Events";
import { speed, parents } from "./eventRules";
import { preview } from "./archive";
import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  useLayoutEffect,
} from "react";
import {
  Plus,
  X,
  ChevronRight,
  Trash2,
  ArrowLeft,
  Download,
  Pencil,
  Camera,
} from "lucide-react";
import { createRoot } from "react-dom/client";
import {
  types,
  states,
  slots,
  titles,
  branches,
  paths,
  parent,
  caption,
  number,
  compact,
  today,
  validate,
  lineage,
  prune,
  detail,
  request,
  load,
  resize,
} from "./archive";
import { Safety } from "./Safety";
import { Exchange } from "./Exchange";
import { Restore } from "./Restore";
import { pedigree } from "./pdf";
import "./app.css";
import "./book.css";
import "./polish.css";
import "./navigation.css";
import "./feedback.css";
import { Bird, Network, Navigation, CircleDot } from "lucide-react";
const sections = [
  ["directory", "信鸽档案", Bird, "鸽舍与足环库存"],
  ["breeding", "作育管理", Network, "配对与幼鸽登记"],
  ["flights", "训赛管理", Navigation, "训练与比赛成绩"],
];
import { Directory, catalog } from "./Directory";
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

const options = {
  category: types,
  sex: ["未定", "雄", "雌"],
  color: ["灰", "雨点", "深雨点", "绛", "白", "花", "黑"],
  eye: ["黄眼", "砂眼", "牛眼"],
  source: ["自育", "购买", "赠送", "交换", "其他"],
  country: ["中国", "比利时", "荷兰", "德国", "日本", "英国"],
};
const tabs = ["基本信息", "血统", "作育", "训赛"];
function Options({ items }) {
  return items.map((i) => (
    <option key={i} value={i}>
      {i}
    </option>
  ));
}
function Ring({ draft, set }) {
  const [failedRing, fail] = useState(null);
  const [split, toggle] = useState(
    !draft.ring || /^\d{4}-\d{2}-\d+$/.test(draft.ring),
  );
  const divided =
    split &&
    draft.country === "中国" &&
    (!draft.ring || draft.ring.split("-").length === 3);
  const parts = draft.ring?.split("-") || [];
  function paste(text) {
    const match = compact(text).match(/^(\d{4})(\d{2})(\d+)$/);
    if (match && draft.country === "中国") {
      set("ring", match.slice(1).join("-"));
      toggle(true);
      return true;
    }
  }
  return (
    <div className="wide">
      <section>
        <span>标准环 {draft.unringed ? "" : "*"}</span>
        <label className="check">
          <input
            type="checkbox"
            checked={!!draft.unringed}
            onChange={(e) => set("unringed", e.target.checked)}
          />
          此鸽无环号
        </label>
      </section>
      {!draft.unringed && (
        <>
          <div className="ring">
            {divided ? (
              ["年份", "地区码", "流水号"].map((label, i) => (
                <input
                  key={label}
                  aria-label={label}
                  data-issue="ring"
                  data-format={
                    [
                      "年份应为 4 位数字",
                      "地区码应为 2 位数字",
                      "流水号只能包含数字",
                    ][i]
                  }
                  placeholder={label}
                  inputMode="numeric"
                  required
                  pattern={["[0-9]{4}", "[0-9]{2}", "[0-9]+"][i]}
                  maxLength={[4, 2, 32][i]}
                  value={parts[i] || ""}
                  onPaste={(e) => {
                    if (paste(e.clipboardData.getData("text")))
                      e.preventDefault();
                  }}
                  onChange={(e) => {
                    if (
                      i < 2 &&
                      e.target.value.length === e.target.maxLength &&
                      e.nativeEvent.inputType === "insertText"
                    )
                      e.target.nextElementSibling?.focus();
                    set(
                      "ring",
                      [0, 1, 2]
                        .map((j) => (i === j ? e.target.value : parts[j] || ""))
                        .join("-"),
                    );
                  }}
                />
              ))
            ) : (
              <input
                aria-label="标准环"
                name="ring"
                required
                maxLength={64}
                value={draft.ring || ""}
                placeholder="输入或粘贴完整环号"
                onChange={(e) => set("ring", e.target.value)}
              />
            )}
          </div>
          <Issue
            name="ring"
            hint={
              !divided && failedRing === draft.ring
                ? "请按年份、地区码、流水号填写，例如 2026-01-00001"
                : ""
            }
          />
          {draft.country === "中国" && (
            <button
              type="button"
              className="link"
              onClick={() => {
                if (divided) toggle(false);
                else if (!draft.ring) toggle(true);
                else if (!paste(draft.ring)) fail(draft.ring);
              }}
            >
              {divided ? "切换完整环号输入" : "切换三段输入"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
const stages = ["幼鸽", "成鸽"];
const stageOf = (x) => x.stage || "成鸽";
const originKey = (owner, event, index) =>
  owner.id + ":" + (event.uid || "old" + index);
const BirthOptions = React.memo(function BirthOptions({ births, omit }) {
  return births
    .filter((o) => o.owner.id !== omit)
    .map((o) => (
      <option key={o.key} value={o.key}>
        {caption(o.owner)} · {o.event.date} ·{" "}
        {o.event.mate || o.event.young || o.event.notes || "未填配偶"}
      </option>
    ));
});
const LinkOptions = React.memo(function LinkOptions({ birds, omit }) {
  return birds
    .filter((x) => x.id !== omit)
    .map((x) => (
      <option key={x.id} value={x.id}>
        {caption(x)}
      </option>
    ));
});
function App({ notice, onRestored }) {
  const [ask, confirmation] = useConfirmation();
  const [message, setMessage] = useState(notice);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5500);
    return () => clearTimeout(timer);
  }, [message]);
  const [book, update] = useState({ rows: [], rev: 0 }),
    [id, select] = useState(null),
    [manage, setManage] = useState("directory"),
    [flightView, setFlightView] = useState({}),
    [breedingFilters, setBreedingFilters] = useState({}),
    [ownerId, setOwnerId] = useState(null),
    [tab, switchTab] = useState(0),
    [modal, show] = useState(""),
    [d, edit] = useState({}),
    [err, warn] = useState(""),
    [busy, lock] = useState(false),
    [filters, filter] = useState({}),
    [photos, picture] = useState({}),
    [changes, change] = useState({}),
    [zoom, enlarge] = useState(""),
    [path, branch] = useState(""),
    [index, position] = useState(-1);
  const rows = book.rows;
  const directory = useMemo(() => catalog(rows), [rows]);
  const { birds, lofts, lookup, children, nextId } = directory;
  const stock = useMemo(
    () => inventory(rows).filter((x) => !x.assigned),
    [rows],
  );
  const b = lookup.get(id),
    next = Math.max(book.rev + 1, nextId);
  const listScroll = useRef(0);
  const previous = useRef(id);
  useLayoutEffect(() => {
    if (previous.current !== id)
      window.scrollTo(0, id ? 0 : listScroll.current);
    previous.current = id;
  }, [id]);
  const chooseBird = useCallback((value) => {
    listScroll.current = window.scrollY;
    go(value);
  }, []);
  const addBird = useCallback(
    () =>
      open("档案", {
        stage: "成鸽",
        country: "中国",
        status: "存棚",
        sex: "未定",
      }),
    [],
  );
  const eventOwner = b || lookup.get(ownerId);
  const kind = !b && manage === "breeding" ? "作育" : tabs[tab],
    events = eventOwner?.[kind] || [];
  const births = useMemo(
    () =>
      birds.flatMap((owner) =>
        (owner.作育 || []).map((event, i) => ({
          owner,
          event,
          key: originKey(owner, event, i),
          index: i,
        })),
      ),
    [birds],
  );
  const origin = useMemo(
    () => (b?.origin ? births.find((x) => x.key === b.origin) : null),
    [births, b],
  );
  const isYoung = b?.stage === "幼鸽";
  function linkedChildren(i) {
    return children.get(originKey(eventOwner, events[i], i)) || [];
  }
  useEffect(() => {
    if (!zoom) return;
    const escape = (e) => {
      if (e.key === "Escape") enlarge("");
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [zoom]);
  useEffect(() => {
    load()
      .then((archive) =>
        update({
          ...archive,
          rows: archive.rows.map((row) =>
            row.作育
              ? {
                  ...row,
                  作育: row.作育.map((ev, i) => ({
                    ...ev,
                    uid: ev.uid || "old" + i,
                  })),
                }
              : row,
          ),
        }),
      )
      .catch((e) => warn(e.message));
  }, []);
  useEffect(() => {
    let active = true;
    picture({});
    // Android reads images through a synchronous WebView bridge. Yield between slots.
    const queue = slots.map((_, i) => i).filter((i) => b?.photos?.[i]);
    let timer;
    async function readPhoto() {
      if (!active || !queue.length) return;
      const i = queue.shift();
      try {
        const value = await preview(id + "/" + i, book.rev);
        if (active) picture((old) => ({ ...old, [i]: value }));
      } catch {
        if (active) warn("照片读取失败");
      }
      if (active && queue.length) timer = setTimeout(readPhoto, 20);
    }
    if (queue.length) timer = setTimeout(readPhoto, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, b?.photos]);
  function set(k, v) {
    edit((old) => ({ ...old, [k]: v }));
  }
  function open(mode, item = {}, p = "", i = -1) {
    edit(item);
    show(mode);
    branch(p);
    position(i);
    warn("");
    change({});
  }
  function registerChild(owner, key) {
    open("档案", {
      origin: key,
      stage: "幼鸽",
      country: owner.country || "中国",
      status: "存棚",
      unringed: true,
      sex: "未定",
      loft: owner.loft || "",
    });
  }
  function close() {
    if (!busy) open("");
  }
  function go(value) {
    picture({});
    select(value);
    switchTab(0);
    warn("");
  }
  window.goBack = () => {
    const top = document.querySelector("dialog.confirmation[open]");
    if (top) {
      top.dispatchEvent(new Event("cancel"));
      return true;
    }
    const panel = document.querySelector("dialog.safety-panel[open]");
    if (panel) {
      panel.dispatchEvent(new Event("cancel"));
      return true;
    }
    const restore = document.querySelector("dialog.restore[open]");
    if (restore) restore.dispatchEvent(new Event("cancel"));
    else if (zoom) enlarge("");
    else if (modal) close();
    else if (b) go(null);
    else if (manage !== "directory") navigate("directory");
    else return false;
    return true;
  };
  async function save(all, target = id, images = {}) {
    if (busy) return;
    lock(true);
    warn("");
    try {
      const existing = new Set(rows);
      const kept = new Set(all.map((x) => x.id));
      const rev = await request("save", {
        rev: book.rev,
        rows: all.filter((x) => !existing.has(x)),
        ...(target === null && id ? { trash: id } : {}),
        deleted: rows.filter((x) => !kept.has(x.id)).map((x) => x.id),
        images,
      });
      update({ rows: all, rev, undo: book.undo });
      open("");
      if (id !== target) {
        go(target);
        listScroll.current = 0;
        filter({});
      }
      return true;
    } catch (e) {
      warn(e.message);
    } finally {
      lock(false);
    }
  }
  function replace(item) {
    return rows.map((r) => (r.id === item.id ? item : r));
  }
  function remove() {
    if (
      births.some(
        (o) => o.owner.id === id && birds.some((x) => x.origin === o.key),
      )
    )
      return warn("该档案有已关联的子代，请先在子代详情解除作育关联");
    if (births.some((o) => o.event.mateId === String(id)))
      return warn("请先解除作育记录中的配偶关联");
    if (rows.some((x) => x.f === id || x.m === id))
      return warn("这羽鸽子已被其他血统引用，请先解除关联");
    ask(
      "删除这羽信鸽？",
      caption(b) + " 的档案、照片和作育、训赛记录将移入回收站，30 天内可恢复。",
      "确认删除",
      () => save(prune(rows.filter((x) => x.id !== id)), null),
    );
  }
  function eventSave(list) {
    save(replace({ ...eventOwner, [kind]: list }));
  }
  function submit(e) {
    e.preventDefault();
    if (busy) return;
    try {
      if (modal === "档案") {
        const item = {
          ...d,
          id: d.id || next,
          ring: d.unringed ? "" : d.ring?.trim().toUpperCase(),
          legacy: false,
          stage: d.stage || "成鸽",
        };
        for (const k of Object.keys(titles))
          if (typeof item[k] === "string") item[k] = item[k].trim();
        if (!d.id && item.origin) {
          const source = births.find((x) => x.key === item.origin);
          if (source && !item.father && !item.mother)
            Object.assign(
              item,
              parents(source.owner, lookup.get(Number(source.event.mateId))),
            );
        }
        validate(item, rows);
        const images = {};
        if (Object.keys(changes).length) item.photos = { ...item.photos };
        for (const [slot, value] of Object.entries(changes)) {
          images[item.id + "/" + slot] = value;
          item.photos[slot] = !!value;
        }
        if (
          item.origin &&
          births.find((x) => x.key === item.origin)?.owner.id === item.id
        )
          throw Error("不能关联自己的作育记录");
        return save(d.id ? replace(item) : [...rows, item], item.id, images);
      }
      if (modal === "血统") {
        let all = rows,
          link = Number(d.link);
        if (d.mode === "新建") {
          const item = {
            id: next,
            ring: d.ring?.trim() || "",
            unringed: !d.ring?.trim(),
            name: d.name?.trim(),
            sex: path.endsWith("f") ? "雄" : "雌",
            country: d.country?.trim() || "中国",
            category: d.category,
            status: "存棚",
          };
          if (!item.name && !item.ring) throw Error("请填写祖先昵称或标准环");
          validate(item, rows);
          all = [...rows, item];
          link = next;
        }
        if (!link) throw Error("请选择档案");
        return save(lineage(all, b, path, link));
      }
      if (modal === "成长状态") {
        if (d.action === "成长为成鸽")
          return save(replace({ ...b, stage: "成鸽" }));
        return save(
          replace({ ...b, status: d.action === "幼鸽" ? "存棚" : d.action }),
        );
      }
      if (modal === "状态") return save(replace({ ...b, status: d.status }));
      if (modal === "鸽舍")
        return save(replace({ ...b, loft: d.loft?.trim() }));
      if (!eventOwner) throw Error("请选择作育鸽");
      const list = events.slice();
      if (
        kind === "作育" &&
        d.pairCode?.trim() &&
        births.some(
          (x) =>
            x.event !== events[index] &&
            compact(x.event.pairCode) === compact(d.pairCode),
        )
      )
        throw Error("配对编号已存在");
      if (kind === "作育" && d.mateId && !lookup.has(Number(d.mateId)))
        throw Error("配偶档案不存在，请重新选择");
      if (index < 0)
        list.push({ ...d, uid: Date.now().toString(36) + "-" + book.rev });
      else list[index] = d;
      eventSave(list.sort((x, y) => y.date.localeCompare(x.date)));
    } catch (ex) {
      warn(ex.message);
    }
  }
  function field(key, label, choices, must = false, strict = false) {
    const props = {
      name: key,
      "aria-label": label,
      value: d[key] ?? "",
      onChange: (e) => set(key, e.target.value),
      required: must,
    };
    const date = key === "born" || key === "date";
    return (
      <label
        key={key}
        className={key === "notes" ? "wide" : date ? "date-field" : ""}
      >
        {label}
        {must ? " *" : ""}
        {strict ? (
          <select {...props}>
            <option value="">请选择</option>
            <Options items={choices} />
          </select>
        ) : key === "notes" ? (
          <textarea {...props} maxLength={2000} />
        ) : (
          <input
            {...props}
            type={date ? "date" : key === "km" ? "number" : "text"}
            step="any"
            min={key === "km" ? 0 : undefined}
            max={date ? today() : undefined}
            list={choices ? "list-" + key : undefined}
            maxLength={key === "young" ? 500 : 64}
          />
        )}
        <Issue name={key} />
        {choices && !strict && (
          <datalist id={"list-" + key}>
            <Options items={choices} />
          </datalist>
        )}
      </label>
    );
  }
  function ancestor(p, approved = false) {
    const owner = parent(rows, b, p.slice(0, -1)),
      side = p.endsWith("f") ? "father" : "mother";
    if (owner && owner.id !== b.id && !owner.stub && !approved)
      return ask(
        "修改共用祖先？",
        "其他引用这羽祖先的血统也会同步更新。",
        "继续修改",
        () => ancestor(p, true),
      );
    const old = parent(rows, b, p);
    open(
      "血统",
      {
        mode: "已有",
        link: old?.stub ? "" : old?.id,
        ring: owner?.[side] || "",
        country: "中国",
      },
      p,
    );
  }
  const inArchive = manage === "directory" || manage === "rings";
  const activeSection = inArchive ? "directory" : manage;
  function navigate(key) {
    if (manage === key) return;
    setManage(key);
    warn("");
    window.scrollTo(0, 0);
  }
  const first = slots.findIndex((_, i) => photos[i]);
  const cover = photos[first];
  async function original(i) {
    try {
      enlarge(await request("photo/" + id + "/" + i));
    } catch {
      warn("原图读取失败");
    }
  }
  const current = useMemo(() => parent(rows, b, path), [rows, b, path]);
  return (
    <>
      <header>
        <div>
          <svg width="36" height="36" viewBox="0 0 108 108" aria-hidden="true">
            <rect width="108" height="108" rx="27" fill="#10776e" />
            <path
              fill="white"
              d="M17 81L31 59Q25 47 20 32Q37 32 48 47Q52 42 54 34C59 19 78 21 81 35L94 42L79 44Q73 75 45 75Z"
            />
            <path
              fill="#10776e"
              d="M67 34a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M28 44Q44 46 54 58Q44 67 30 68L39 58Z"
            />
          </svg>
          归羽<span>信鸽档案簿</span>
          {!b && !!book.rev && (
            <Exchange
              rows={rows}
              rev={book.rev}
              onRestored={onRestored}
              renderImport={(onCsv) => (
                <Restore
                  onCsv={onCsv}
                  onRestored={onRestored}
                  current={birds.length}
                  rev={book.rev}
                  undo={book.undo}
                />
              )}
            />
          )}
        </div>
      </header>
      <main className={!b && book.rev ? "workspace" : ""}>
        {!b && !!book.rev && (
          <nav
            aria-label="主要功能"
            className="workspace-nav"
            style={{
              "--index": sections.findIndex(([key]) => key === activeSection),
            }}
          >
            {sections.map(([key, title, Icon, hint]) => (
              <button
                key={key}
                aria-label={title}
                aria-pressed={activeSection === key}
                onClick={() => navigate(key)}
              >
                <Icon aria-hidden="true" />
                <span>
                  {title}
                  <small>{hint}</small>
                </span>
              </button>
            ))}
          </nav>
        )}
        <div className="workspace-body">
          {message && !err && book.rev > 0 && (
            <p className="restored" role="status">
              {message}
            </p>
          )}
          {!b && !!book.rev && (
            <Safety births={births} rev={book.rev} onRestored={onRestored} />
          )}
          {!modal && err && <p role="alert">{err}</p>}
          {!b && !!book.rev && inArchive && (
            <div
              className="archive-switch"
              role="group"
              aria-label="档案分类"
              style={{ "--index": manage === "rings" ? 1 : 0 }}
            >
              <button
                aria-pressed={manage === "directory"}
                onClick={() => navigate("directory")}
              >
                <Bird aria-hidden="true" />
                信鸽列表
              </button>
              <button
                aria-pressed={manage === "rings"}
                onClick={() => navigate("rings")}
              >
                <CircleDot aria-hidden="true" />
                足环管理
              </button>
            </div>
          )}
          <div className="page-content" key={b ? "detail" : manage}>
            {!b && manage === "rings" ? (
              <Rings
                ask={ask}
                rows={rows}
                next={next}
                busy={busy}
                save={save}
                onSelect={chooseBird}
              />
            ) : !b && manage === "flights" ? (
              <Flights
                view={flightView}
                setView={setFlightView}
                rows={rows}
                birds={birds}
                lofts={lofts}
                busy={busy}
                save={save}
                onSelect={(value) => {
                  chooseBird(value);
                  switchTab(3);
                }}
              />
            ) : !b && manage === "breeding" ? (
              <Breeding
                births={births}
                directory={directory}
                state={breedingFilters}
                change={(next) => {
                  if (
                    next.page !== breedingFilters.page &&
                    next.query === breedingFilters.query
                  )
                    window.scrollTo(0, 0);
                  setBreedingFilters(next);
                }}
                onSelect={chooseBird}
                onAddBird={addBird}
                onEdit={(item) => {
                  setOwnerId(item?.owner.id || null);
                  open(
                    "作育",
                    item?.event || { date: today() },
                    "",
                    item?.index ?? -1,
                  );
                }}
                onChild={({ owner, key }) => registerChild(owner, key)}
              />
            ) : !b ? (
              <Directory
                catalog={directory}
                filters={filters}
                filter={filter}
                ready={!!book.rev}
                onAdd={addBird}
                onSelect={chooseBird}
                Portrait={Portrait}
              />
            ) : (
              <>
                <section className="headline">
                  <button onClick={() => go(null)}>
                    <ArrowLeft />
                    返回
                  </button>
                  <h2>
                    {isYoung && <small className="chick">幼鸽详情</small>}
                    {b.name && <span className="bird-name">{b.name}</span>}
                    <span className="bird-number">{number(b)}</span>
                  </h2>
                  <button
                    className="primary"
                    onClick={() =>
                      open("档案", {
                        ...b,
                        stage: stageOf(b),
                        country: b.country || "中国",
                        sex: b.sex || "未定",
                      })
                    }
                  >
                    <Pencil />
                    修改信息
                  </button>
                </section>
                <article>
                  <div className="switch" style={{ "--tab": tab }}>
                    {tabs.map((t, i) => (
                      <button
                        key={t}
                        aria-pressed={tab === i}
                        className={i === tab ? "active" : ""}
                        onClick={() => {
                          switchTab(i);
                          warn("");
                        }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  {tab === 0 ? (
                    <div className="info">
                      <div>
                        {cover ? (
                          <button
                            className="cover"
                            onClick={() => original(first)}
                          >
                            <img alt="查看大图" src={cover} />
                          </button>
                        ) : (
                          <aside>
                            <Portrait />
                          </aside>
                        )}
                        <div className="thumbs">
                          {slots.map(
                            (s, i) =>
                              photos[i] && (
                                <button key={s} onClick={() => original(i)}>
                                  <img src={photos[i]} />
                                  {s}
                                </button>
                              ),
                          )}
                        </div>
                        <div className="growth">
                          {isYoung && (
                            <button
                              className="primary"
                              onClick={() =>
                                open("成长状态", {
                                  action: ["丢失", "死亡"].includes(b.status)
                                    ? b.status
                                    : "幼鸽",
                                })
                              }
                            >
                              幼鸽状态 <ChevronRight />
                            </button>
                          )}
                          <button
                            className="state"
                            onClick={() => open("状态", { status: b.status })}
                          >
                            状态 · {b.status} <ChevronRight />
                          </button>
                        </div>
                        {(isYoung || origin) && (
                          <button
                            className="link"
                            onClick={() => open("查看作育记录", {})}
                          >
                            查看作育记录 <ChevronRight />
                          </button>
                        )}
                      </div>
                      <dl>
                        <dt>成长阶段</dt>
                        <dd>{stageOf(b)}</dd>
                        {Object.entries(titles).map(([k, title]) => (
                          <React.Fragment key={k}>
                            <dt>{title}</dt>
                            <dd>
                              {k === "loft" ? (
                                <button
                                  className="link"
                                  onClick={() => open("鸽舍", { loft: b.loft })}
                                >
                                  {b.loft || "添加鸽舍"} <Pencil />
                                </button>
                              ) : (
                                detail(rows, b, k) || "未填写"
                              )}
                            </dd>
                          </React.Fragment>
                        ))}
                      </dl>
                      <button className="danger" onClick={remove}>
                        <Trash2 />
                        删除档案
                      </button>
                    </div>
                  ) : tab === 1 ? (
                    <div className="pane" key={tab}>
                      <section>
                        <h2>三代血统</h2>
                        <button
                          className="primary"
                          onClick={() => pedigree(rows, b)}
                        >
                          <Download />
                          生成血统书
                        </button>
                      </section>
                      <p>点选位置可添加或修改血统</p>
                      <Compare
                        key={b.id}
                        bird={b}
                        birds={birds}
                        rows={rows}
                        rev={book.rev}
                      />
                      <div className="tree">
                        {paths.map((p, i) => {
                          const r = parent(rows, b, p),
                            raw = parent(rows, b, p.slice(0, -1))?.[
                              p.endsWith("f") ? "father" : "mother"
                            ];
                          const n = 2 ** (3 - p.length);
                          return (
                            <button
                              key={p}
                              onClick={() => ancestor(p)}
                              style={{
                                gridColumn: p.length,
                                gridRow:
                                  1 +
                                  (i + 2 - 2 ** p.length) * n * 2 +
                                  "/ span " +
                                  2 * n,
                              }}
                            >
                              <small>{branches[i]}</small>
                              {r && !r.stub ? caption(r) : raw || "＋ 添加"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="pane" key={tab}>
                      <section>
                        <h2>{kind}记录</h2>
                        <button
                          className="primary"
                          onClick={() =>
                            open(kind, {
                              date: today(),
                              ...(tab === 3 ? { type: "训练" } : {}),
                            })
                          }
                        >
                          <Plus />
                          添加{kind}
                        </button>
                      </section>
                      {!events.length ? (
                        <aside>
                          <Portrait />
                          <p>还没有{kind}记录</p>
                        </aside>
                      ) : (
                        events.map((ev, i) => (
                          <div key={i}>
                            <button
                              className="entry"
                              onClick={() => open(kind, ev, "", i)}
                            >
                              <strong>
                                {ev.date} {ev.type} {ev.task} {ev.phase}
                              </strong>
                              <span>
                                {Object.entries(eventFields[kind])
                                  .slice(tab === 3 ? 2 : 0)
                                  .filter(
                                    ([k]) => k !== "date" && k !== "phase",
                                  )
                                  .map(([k, t]) =>
                                    k === "mate" &&
                                    lookup.has(Number(ev.mateId))
                                      ? t +
                                        " " +
                                        caption(lookup.get(Number(ev.mateId)))
                                      : ev[k]
                                        ? t + " " + ev[k]
                                        : "",
                                  )
                                  .concat(tab === 3 ? speed(ev) : "")
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                              <ChevronRight />
                            </button>
                            {tab === 2 && (
                              <div className="growth">
                                {linkedChildren(i).map((child) => (
                                  <button
                                    key={child.id}
                                    className="link"
                                    onClick={() => go(child.id)}
                                  >
                                    {caption(child)}
                                  </button>
                                ))}
                                <button
                                  className="link"
                                  onClick={() =>
                                    registerChild(b, originKey(b, ev, i))
                                  }
                                >
                                  ＋ 登记幼鸽
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </article>
              </>
            )}
          </div>
        </div>
      </main>
      {modal && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
        >
          <Form onSubmit={submit}>
            <section>
              <h2>
                {modal === "档案"
                  ? d.id
                    ? "修改信息"
                    : "添加信鸽"
                  : modal === "血统"
                    ? branches[paths.indexOf(path)]
                    : modal}
              </h2>
              <button
                type="button"
                aria-label="关闭"
                disabled={busy}
                onClick={close}
              >
                <X />
              </button>
            </section>
            <div className="fields">
              {modal === "档案" ? (
                <>
                  <h3 className="wide">身份信息</h3>
                  {field("country", titles.country, options.country, true)}
                  {field("category", "类别", types, true, true)}
                  {field("stage", "成长阶段", stages, true, true)}
                  {field("name", "昵称")}
                  {births.length > 0 && (
                    <label className="wide">
                      来源作育记录
                      <select
                        name="origin"
                        value={d.origin || ""}
                        onChange={(e) => set("origin", e.target.value)}
                      >
                        <option value="">未关联</option>
                        <BirthOptions births={births} omit={d.id} />
                      </select>
                    </label>
                  )}
                  {d.country === "中国" && stock.length > 0 && (
                    <label className="wide">
                      从空闲足环选择
                      <select
                        value={
                          stock.some((x) => x.poolNumber === d.ring) &&
                          !d.unringed
                            ? d.ring
                            : ""
                        }
                        onChange={(e) =>
                          edit({ ...d, ring: e.target.value, unringed: false })
                        }
                      >
                        <option value="">手动填写</option>
                        {stock.map((x) => (
                          <option key={x.id}>{x.poolNumber}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <Ring draft={d} set={set} />
                  {field("extra", "副环")}
                  {field("loft", "所在鸽舍", lofts)}
                  <h3 className="wide">特征与来源</h3>
                  {[
                    "sex",
                    "born",
                    "color",
                    "eye",
                    "source",
                    "father",
                    "mother",
                    "notes",
                  ].map((k) =>
                    (k === "father" && d.f) || (k === "mother" && d.m) ? (
                      <div key={k}>
                        {titles[k]}
                        <p>{detail(rows, d, k)}（在血统页修改）</p>
                      </div>
                    ) : (
                      field(
                        k,
                        titles[k],
                        k === "loft" ? lofts : options[k],
                        false,
                        k === "sex",
                      )
                    ),
                  )}
                  <h3 className="wide">照片 · 点击选择或替换</h3>
                  <div className="wide slots">
                    {slots.map((s, i) => {
                      const url = changes[i] ?? photos[i];
                      return (
                        <div key={s}>
                          <label>
                            {url ? <img src={url} /> : <Camera />}
                            {s}
                            <input
                              aria-label={s}
                              type="file"
                              accept="image/*"
                              disabled={busy}
                              onChange={async (e) => {
                                const file = e.target.files[0];
                                e.target.value = "";
                                if (!file) return;
                                lock(true);
                                warn("");
                                try {
                                  const image = await resize(file);
                                  change((old) => ({ ...old, [i]: image }));
                                } catch (ex) {
                                  warn(ex.message);
                                } finally {
                                  lock(false);
                                }
                              }}
                            />
                          </label>
                          {url && (
                            <button
                              type="button"
                              className="danger"
                              onClick={() => change({ ...changes, [i]: "" })}
                            >
                              移除
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : modal === "血统" ? (
                <>
                  {field("mode", "关联方式", ["已有", "新建"], true, true)}
                  {d.mode === "新建" ? (
                    <>
                      {field("country", "国家/地区", options.country, true)}
                      {field("category", "类别", types, true, true)}
                      {field("ring", "标准环")}
                      {field("name", "昵称")}
                    </>
                  ) : (
                    <label>
                      选择已有档案
                      <select
                        name="link"
                        value={d.link || ""}
                        onChange={(e) => set("link", e.target.value)}
                      >
                        <option value="">请选择</option>
                        <LinkOptions birds={birds} omit={id} />
                      </select>
                    </label>
                  )}
                  {current && !current.stub && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        go(current.id);
                      }}
                    >
                      查看祖先档案
                    </button>
                  )}
                  {(current || d.ring) && (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        ask(
                          "解除血统关联？",
                          "仅解除这一分支的关联，原档案会保留。",
                          "确认解除",
                          () => save(lineage(rows, b, path, null, true)),
                        );
                      }}
                    >
                      解除关联
                    </button>
                  )}
                </>
              ) : modal === "成长状态" ? (
                <div className="wide">
                  {["成长为成鸽", "幼鸽", "丢失", "死亡"].map((action) => (
                    <label className="choice" key={action}>
                      <input
                        type="radio"
                        name="action"
                        checked={d.action === action}
                        onChange={() => set("action", action)}
                      />
                      {action}
                    </label>
                  ))}
                  <p>
                    成长为成鸽会保留当前去向和作育记录。选择幼鸽会恢复存棚。
                  </p>
                </div>
              ) : modal === "查看作育记录" ? (
                <div className="wide">
                  {origin ? (
                    <>
                      <dl>
                        <dt>作育鸽</dt>
                        <dd>{caption(origin.owner)}</dd>
                        {Object.entries(eventFields.作育).map(
                          ([key, label]) => (
                            <React.Fragment key={key}>
                              <dt>{label}</dt>
                              <dd>
                                {key === "mate" &&
                                lookup.has(Number(origin.event.mateId))
                                  ? caption(
                                      lookup.get(Number(origin.event.mateId)),
                                    )
                                  : origin.event[key] || "未填写"}
                              </dd>
                            </React.Fragment>
                          ),
                        )}
                      </dl>
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          close();
                          go(origin.owner.id);
                          switchTab(2);
                        }}
                      >
                        前往作育档案
                      </button>
                    </>
                  ) : (
                    <p>暂未关联作育记录。可在修改信息中选择来源作育记录。</p>
                  )}
                </div>
              ) : modal === "状态" ? (
                field("status", "当前状态", states, true, true)
              ) : modal === "鸽舍" ? (
                field("loft", "选择或输入鸽舍名称", lofts)
              ) : (
                <>
                  {!b && modal === "作育" && (
                    <label className="wide">
                      作育鸽 *
                      <select
                        required
                        name="ownerId"
                        aria-label="作育鸽"
                        disabled={index >= 0}
                        value={ownerId || ""}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          setOwnerId(value);
                          if (value === Number(d.mateId))
                            edit({ ...d, mateId: "", mate: "" });
                        }}
                      >
                        <option value="">请选择作育鸽</option>
                        <LinkOptions birds={birds} />
                      </select>
                      <Issue name="ownerId" aria-label="作育鸽" />
                    </label>
                  )}
                  {eventOwner && (
                    <EventForm
                      rev={book.rev}
                      kind={modal}
                      field={field}
                      owner={eventOwner}
                      birds={birds}
                      rows={rows}
                      draft={d}
                      edit={edit}
                    />
                  )}
                </>
              )}
            </div>
            <footer>
              {err && <p role="alert">{err}</p>}
              {index >= 0 && (
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => {
                    if (kind === "作育" && linkedChildren(index).length)
                      return warn("请先在子代档案中解除作育关联");
                    ask(
                      "删除这条" + kind + "记录？",
                      "删除后无法从回收站恢复。",
                      "确认删除",
                      () => eventSave(events.filter((_, i) => i !== index)),
                    );
                  }}
                >
                  删除
                </button>
              )}
              <button type="button" disabled={busy} onClick={close}>
                {modal === "查看作育记录" ? "返回" : "取消"}
              </button>
              {modal !== "查看作育记录" && (
                <button className="primary" disabled={busy}>
                  {busy ? "处理中…" : "保存"}
                </button>
              )}
            </footer>
          </Form>
        </dialog>
      )}
      {confirmation}
      <Notice />
      {zoom && (
        <button className="zoom" onClick={() => enlarge("")}>
          <img src={zoom} />
          <X />
        </button>
      )}
    </>
  );
}
// A new snapshot invalidates all selected IDs, memoized indexes and filters.
function ArchiveRoot() {
  const [snapshot, reset] = useState({ key: 0, notice: "" });
  return (
    <App
      key={snapshot.key}
      notice={snapshot.notice}
      onRestored={(notice) => {
        window.scrollTo(0, 0);
        reset({ key: snapshot.key + 1, notice });
      }}
    />
  );
}
if (!CSS.supports("selector(:focus-visible)")) {
  const root = document.documentElement;
  window.addEventListener(
    "pointerdown",
    () => root.classList.remove("keyboard-focus"),
    true,
  );
  window.addEventListener(
    "keydown",
    () => root.classList.add("keyboard-focus"),
    true,
  );
}
createRoot(document.getElementById("root")).render(<ArchiveRoot />);
