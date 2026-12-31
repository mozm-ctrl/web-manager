import { useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";

/** Longer text is shown in LargeText: laying it out in a <textarea> (above all one
 *  very long line) blocks WebKit for so long that the window appears frozen. */
const LARGE_TEXT = 100_000;
const ROW_HEIGHT = 18;
const PADDING = 8;
const OVERSCAN = 20;

interface Props {
  value: string;
  /** Absent for a read-only box. */
  onChange?: (value: string) => void;
  placeholder: string;
  label: string;
}

/** A toolbox text box. Any size of text can be pasted into it or shown in it. */
export function ToolText({ value, onChange, placeholder, label }: Props) {
  if (value.length > LARGE_TEXT) return <LargeText value={value} onChange={onChange} label={label} />;

  // Large pastes go straight to the state, so the textarea never has to lay them out.
  const paste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData("text/plain");
    if (!onChange || value.length + text.length <= LARGE_TEXT) return;
    e.preventDefault();
    const { selectionStart, selectionEnd } = e.currentTarget;
    onChange(value.slice(0, selectionStart) + text + value.slice(selectionEnd));
  };

  return (
    <textarea
      className="toolbox-text"
      value={value}
      readOnly={!onChange}
      onChange={(e) => onChange?.(e.target.value)}
      onPaste={paste}
      placeholder={placeholder}
      aria-label={label}
      spellCheck={false}
      autoComplete="off"
    />
  );
}

/** Start offset of every display row, wrapping at `columns`. Wide characters (CJK,
 *  emoji) count as two columns and surrogate pairs are never split. */
function rowStarts(text: string, columns: number): number[] {
  const starts = [0];
  let used = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 10) {
      starts.push(i + 1);
      used = 0;
      continue;
    }
    if (c >= 0xdc00 && c <= 0xdfff) continue; // second half of a pair, already counted
    const width = c === 9 || c >= 0x1100 ? 2 : 1;
    if (used + width > columns) {
      starts.push(i);
      used = 0;
    }
    used += width;
  }
  return starts;
}

/** Preview of a very large text that only renders the rows in view. It cannot be
 *  edited in place; pasting replaces the whole text. */
function LargeText({ value, onChange, label }: Omit<Props, "placeholder">) {
  const box = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [view, setView] = useState({ columns: 80, height: 400 });
  const [scrollTop, setScrollTop] = useState(0);
  const [allSelected, setAllSelected] = useState(false);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const charWidth = ruler.current!.getBoundingClientRect().width / 100;
      // One spare column, as fallback glyphs can be slightly wider than counted.
      const columns = Math.max(10, Math.floor((el.clientWidth - 2 * PADDING) / charWidth) - 1);
      const height = el.clientHeight;
      setView((v) => (v.columns === columns && v.height === height ? v : { columns, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    box.current!.scrollTop = 0;
    setScrollTop(0);
    setAllSelected(false);
  }, [value]);

  const starts = useMemo(() => rowStarts(value, view.columns), [value, view.columns]);
  const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(starts.length, Math.ceil((scrollTop + view.height) / ROW_HEIGHT) + OVERSCAN);

  const rows = [];
  for (let i = first; i < last; i++) {
    const text = value.slice(starts[i], starts[i + 1] ?? value.length).replace(/\r?\n$/, "");
    rows.push(
      <div key={i} className="toolbox-large-row" data-start={starts[i]} style={{ top: PADDING + i * ROW_HEIGHT }}>
        {text}
      </div>,
    );
  }

  // Copies from the text itself, so wrapped rows do not gain line breaks.
  const copy = (e: ClipboardEvent<HTMLDivElement>) => {
    let text = value;
    if (!allSelected) {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) return;
      const range = selection.getRangeAt(0);
      const offset = (node: Node, at: number) => {
        const el = node instanceof Element ? node : node.parentElement;
        const row = el?.closest<HTMLElement>("[data-start]");
        return row ? Number(row.dataset.start) + (node instanceof Element && at > 0 ? row.textContent!.length : at) : null;
      };
      const from = offset(range.startContainer, range.startOffset);
      const to = offset(range.endContainer, range.endOffset);
      if (from === null || to === null) return;
      text = value.slice(from, to);
    }
    e.preventDefault();
    e.clipboardData.setData("text/plain", text);
  };

  const keyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      // The copy event needs a selection to fire; the rows in view stand in for all.
      window.getSelection()?.selectAllChildren(e.currentTarget);
      setAllSelected(true);
    } else if (allSelected && onChange && (e.key === "Backspace" || e.key === "Delete")) {
      e.preventDefault();
      onChange("");
    }
  };

  return (
    <div className={`toolbox-large ${onChange ? "" : "readonly"} ${allSelected ? "all-selected" : ""}`}>
      <div
        ref={box}
        className="toolbox-large-view"
        role="textbox"
        aria-multiline="true"
        aria-readonly="true"
        aria-label={label}
        tabIndex={0}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        onMouseDown={() => setAllSelected(false)}
        onKeyDown={keyDown}
        onCopy={copy}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text/plain");
          if (!onChange || !text) return;
          e.preventDefault();
          onChange(text);
        }}
      >
        <span ref={ruler} className="toolbox-large-ruler" aria-hidden="true">
          {"0".repeat(100)}
        </span>
        <div style={{ height: starts.length * ROW_HEIGHT + 2 * PADDING }}>{rows}</div>
      </div>
      <div className="toolbox-large-note">
        内容较大（{value.length.toLocaleString()} 字符），只读预览{onChange ? "，重新粘贴可替换" : ""}
      </div>
    </div>
  );
}
