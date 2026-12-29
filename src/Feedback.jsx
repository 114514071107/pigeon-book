import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useEffect,
  useId,
} from "react";
import { createPortal } from "react-dom";
import { CircleAlert, CircleCheck, Info } from "lucide-react";

const Errors = createContext(null);

function message(input) {
  const v = input.validity;
  const label = input.getAttribute("aria-label") || "内容";
  if (v.badInput)
    return input.type === "date" ? "请填写完整日期" : "请输入有效数字";
  if (v.valueMissing || (input.required && !input.value.trim()))
    return (input.tagName === "SELECT" ? "请选择" : "请填写") + label;
  if (v.patternMismatch) return input.dataset.format || "请检查" + label;
  if (v.rangeUnderflow) return label + "不能小于" + input.min;
  if (v.rangeOverflow) return label + "不能晚于" + input.max;
  return v.valid ? "" : "请检查" + label;
}

// Keep native constraints as the source of truth, but render feedback in React.
export function Form({ children, onSubmit }) {
  const form = useRef(null);
  const id = useId();
  const [errors, setErrors] = useState(null);
  function validate(focus) {
    const next = {};
    let first;
    for (const input of form.current.elements) {
      const key = input.dataset.issue || input.name;
      if (!key) continue;
      const text = input.willValidate && message(input);
      if (text) {
        first ||= input;
        next[key] ||= text;
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", id + key);
      } else if (input.getAttribute("aria-describedby") === id + key) {
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
      }
    }
    setErrors(first ? next : null);
    if (first && focus) {
      first.focus({ preventScroll: true });
      requestAnimationFrame(() =>
        first.scrollIntoView({ block: "center", inline: "nearest" }),
      );
    }
    return !first;
  }
  // Recheck controlled values after paste, automatic filling and field switches.
  useLayoutEffect(() => {
    if (errors) validate(false);
  }, [children]);
  return (
    <Errors.Provider value={{ errors, id }}>
      <form
        ref={form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (validate(true)) onSubmit(e);
        }}
      >
        {children}
      </form>
    </Errors.Provider>
  );
}

export function Issue({ name, hint }) {
  const { errors, id } = useContext(Errors);
  const text = errors?.[name] || hint;
  return text ? (
    <span className="field-issue" id={id + name} role="alert">
      <CircleAlert aria-hidden="true" />
      {text}
    </span>
  ) : null;
}

export function useConfirmation() {
  const [item, setItem] = useState(null);
  function ask(title, text, action, proceed) {
    setItem({ title, text, action, proceed });
  }
  const dismiss = () => setItem(null);
  const dialog = item && (
    <dialog
      className="confirmation"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={dismiss}
    >
      <h2 id="confirm-title">
        <CircleAlert aria-hidden="true" />
        {item.title}
      </h2>
      <p id="confirm-body">{item.text}</p>
      <div>
        <button onClick={dismiss}>取消</button>
        <button
          className={item.action === "继续修改" ? "primary" : "confirm-action"}
          onClick={() => {
            dismiss();
            item.proceed();
          }}
        >
          {item.action}
        </button>
      </div>
    </dialog>
  );
  return [ask, dialog];
}

export function Notice() {
  const [notice, set] = useState(null);
  useEffect(() => {
    let timer;
    function show({ detail }) {
      clearTimeout(timer);
      set(detail);
      timer = setTimeout(
        () => set(null),
        detail.text.length > 32 ? 8000 : detail.error ? 4800 : 3000,
      );
    }
    function fromWindows({ data }) {
      if (typeof data === "string" && /^(saved|failed):/.test(data))
        show({
          detail: {
            text: data.slice(data.indexOf(":") + 1),
            error: data.startsWith("failed:"),
          },
        });
    }
    const host = window.chrome?.webview;
    host?.addEventListener("message", fromWindows);
    window.addEventListener("guiyu-notice", show);
    return () => {
      host?.removeEventListener("message", fromWindows);
      clearTimeout(timer);
      window.removeEventListener("guiyu-notice", show);
    };
  }, []);
  if (!notice) return null;
  const Icon = notice.error ? CircleAlert : notice.pending ? Info : CircleCheck;
  return createPortal(
    <div className="app-notice" role={notice.error ? "alert" : "status"}>
      <Icon aria-hidden="true" />
      {notice.text}
    </div>,
    document.querySelector("dialog[open]") || document.body,
  );
}
