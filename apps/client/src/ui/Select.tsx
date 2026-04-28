import {
  Children,
  forwardRef,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type OptionData = {
  value: string;
  label: ReactNode;
  disabled?: boolean;
};

type Props = {
  id?: string;
  value?: string | number;
  onChange?: (e: { target: { value: string } }) => void;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
  children?: ReactNode;
};

function extractOptions(children: ReactNode): OptionData[] {
  const out: OptionData[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement<{ value?: unknown; children?: ReactNode; disabled?: boolean }>(c)) return;
    const v = c.props.value;
    if (typeof v === "undefined") return;
    out.push({
      value: String(v),
      label: c.props.children ?? String(v),
      disabled: Boolean(c.props.disabled),
    });
  });
  return out;
}

export const Select = forwardRef<HTMLButtonElement, Props>(function Select(
  { id, value, onChange, className, disabled, children, ...aria },
  ref,
) {
  const options = useMemo(() => extractOptions(children), [children]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = useState<CSSProperties>({});
  const uid = useId();
  const listId = `${uid}-list`;

  const strValue = String(value ?? "");
  const selectedIdx = options.findIndex((o) => o.value === strValue);
  const selected = options[selectedIdx];

  useLayoutEffect(() => {
    if (!open) return;
    const el = triggerRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      const viewportBelow = window.innerHeight - r.bottom;
      const openUpward = viewportBelow < 180 && r.top > viewportBelow;
      setAnchor({
        position: "fixed",
        top: openUpward ? undefined : r.bottom + 4,
        bottom: openUpward ? window.innerHeight - r.top + 4 : undefined,
        left: r.left,
        minWidth: r.width,
        zIndex: 10050,
      });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (triggerRef.current?.contains(e.target as Node)) return;
      if (listRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  useEffect(() => {
    if (open) setHighlight(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, selectedIdx]);

  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    if (!list) return;
    const node = list.querySelector<HTMLElement>(`[data-idx="${highlight}"]`);
    if (node) node.scrollIntoView({ block: "nearest" });
  }, [open, highlight]);

  const commit = useCallback(
    (idx: number) => {
      const opt = options[idx];
      if (!opt || opt.disabled) return;
      onChange?.({ target: { value: opt.value } });
      setOpen(false);
      triggerRef.current?.focus();
    },
    [options, onChange],
  );

  const onKey = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      if (disabled) return;
      if (!open) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === " " || e.key === "Enter") {
          e.preventDefault();
          setOpen(true);
        }
        return;
      }
      if (e.key === "Escape" || e.key === "Tab") {
        if (e.key === "Escape") e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        commit(highlight);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlight((h) => {
          for (let i = h + 1; i < options.length; i++) if (!options[i].disabled) return i;
          return h;
        });
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => {
          for (let i = h - 1; i >= 0; i--) if (!options[i].disabled) return i;
          return h;
        });
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        setHighlight(options.findIndex((o) => !o.disabled));
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        for (let i = options.length - 1; i >= 0; i--) {
          if (!options[i].disabled) {
            setHighlight(i);
            break;
          }
        }
        return;
      }
    },
    [open, disabled, commit, highlight, options],
  );

  const cls = [
    "ui-select",
    open ? "ui-select--open" : "",
    disabled ? "ui-select--disabled" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <button
        type="button"
        id={id}
        ref={(n) => {
          triggerRef.current = n;
          if (typeof ref === "function") ref(n);
          else if (ref) (ref as { current: HTMLButtonElement | null }).current = n;
        }}
        className={cls}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={aria["aria-label"]}
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        onKeyDown={onKey}
      >
        <span className="ui-select-value">{selected ? selected.label : ""}</span>
        <span className="ui-select-chevron" aria-hidden>
          <svg viewBox="0 0 10 6" width="10" height="6">
            <path d="M0 0 L5 6 L10 0 Z" fill="currentColor" />
          </svg>
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              className="ui-select-popup"
              style={anchor}
              tabIndex={-1}
              onKeyDown={onKey}
            >
              {options.map((o, i) => (
                <button
                  type="button"
                  key={`${o.value}-${i}`}
                  data-idx={i}
                  role="option"
                  aria-selected={i === selectedIdx}
                  className={[
                    "ui-select-option",
                    i === highlight ? "ui-select-option--highlight" : "",
                    i === selectedIdx ? "ui-select-option--selected" : "",
                    o.disabled ? "ui-select-option--disabled" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  disabled={o.disabled}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => commit(i)}
                >
                  {o.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
});
