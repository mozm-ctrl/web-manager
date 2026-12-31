import { useEffect, useRef } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { bracketMatching, foldGutter, foldKeymap, syntaxHighlighting } from "@codemirror/language";
import { search, searchKeymap } from "@codemirror/search";
import { Annotation, EditorState, type Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  lineNumbers,
  placeholder as placeholderText,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";

/** Marks a change that came from the `value` prop rather than from the user. */
const fromProps = Annotation.define<boolean>();

/** Lines from this length on are cut down while they are out of view. */
const LONG_LINE = 20_000;

/** Stands in for hidden text, taking up the height that text had. */
class HiddenText extends WidgetType {
  constructor(readonly height: number) {
    super();
  }
  eq(other: HiddenText) {
    return other.height === this.height;
  }
  toDOM() {
    const element = document.createElement("div");
    element.style.height = `${this.height}px`;
    return element;
  }
  get estimatedHeight() {
    return this.height;
  }
}

/** CodeMirror keeps the cursor's line rendered after it is scrolled out of view, and
 *  then renders it in full. For a line of several million characters that hangs
 *  WebKit, so all of it but the text right at the cursor is hidden until it is back. */
function hideLongLinesOutOfView(view: EditorView): DecorationSet {
  const { doc, selection } = view.state;
  const { from: viewFrom, to: viewTo } = view.viewport;
  const { from, to, empty } = selection.main;
  const ends = (empty ? [from] : [from, to]).filter((pos) => pos < viewFrom || pos > viewTo);
  const hidden: Range<Decoration>[] = [];
  for (const start of new Set(ends.map((pos) => doc.lineAt(pos).from))) {
    const line = doc.lineAt(start);
    if (line.length < LONG_LINE) continue;
    const gaps: [number, number][] = [];
    let at = line.from;
    for (const pos of ends.filter((p) => p >= line.from && p <= line.to)) {
      if (pos - 10 > at) gaps.push([at, pos - 10]);
      at = Math.max(at, pos + 10);
    }
    if (at < line.to) gaps.push([at, line.to]);
    const total = gaps.reduce((sum, [a, b]) => sum + b - a, 0);
    const height = Math.max(0, view.lineBlockAt(line.from).height - ends.length * view.defaultLineHeight);
    for (const [a, b] of gaps) {
      const widget = new HiddenText(Math.round((height * (b - a)) / total));
      hidden.push(Decoration.replace({ widget }).range(a, b));
    }
  }
  return Decoration.set(hidden, true);
}

const longLinesOutOfView = ViewPlugin.define(
  (view) => ({
    decorations: hideLongLinesOutOfView(view),
    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) {
        this.decorations = hideLongLinesOutOfView(update.view);
      }
    },
  }),
  { decorations: (plugin) => plugin.decorations },
);

const phrases = EditorState.phrases.of({
  Find: "查找",
  Replace: "替换为",
  next: "下一个",
  previous: "上一个",
  all: "全选",
  "match case": "区分大小写",
  regexp: "正则",
  "by word": "整词",
  replace: "替换",
  "replace all": "全部替换",
  close: "关闭",
  "current match": "当前匹配",
  "replaced $ matches": "已替换 $ 处",
  "replaced match on line $": "已替换第 $ 行的匹配",
  "on line": "所在行",
  "Fold line": "折叠",
  "Unfold line": "展开",
  "folded code": "已折叠的内容",
  "unfold": "展开",
});

/**
 * A toolbox text box. It is a CodeMirror editor because a <textarea> lays out its
 * whole text at once, which freezes WebKit on JSON of several MB; CodeMirror only
 * renders the part in view, so such text stays editable.
 */
export function ToolText({
  value,
  onChange,
  placeholder,
  label,
  language,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  language?: "json";
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Text the editor currently holds, as last reported or received.
  const current = useRef("");
  // Edits reported to the parent that have not come back as `value` yet.
  const reported = useRef<string[]>([]);
  const report = useRef(onChange);
  report.current = onChange;

  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        extensions: [
          history(),
          search({ top: true }),
          keymap.of([...searchKeymap, ...historyKeymap, ...foldKeymap, ...defaultKeymap]),
          EditorView.lineWrapping,
          longLinesOutOfView,
          EditorView.contentAttributes.of({ "aria-label": label }),
          placeholderText(placeholder),
          phrases,
          lineNumbers(),
          language === "json"
            ? [foldGutter(), json(), bracketMatching(), syntaxHighlighting(classHighlighter)]
            : [],
          EditorView.updateListener.of((update) => {
            if (!update.docChanged || update.transactions.some((t) => t.annotation(fromProps))) return;
            current.current = update.state.doc.toString();
            reported.current.push(current.current);
            report.current(current.current);
          }),
        ],
      }),
    });
    view.current = editor;
    current.current = "";
    reported.current = [];
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, [language, label, placeholder]);

  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    // While typing fast, `value` can lag behind the editor. Writing such an older
    // text back would drop the newest keystrokes and jump to the top.
    const echo = reported.current.lastIndexOf(value);
    if (echo >= 0) {
      reported.current.splice(0, echo + 1);
      return;
    }
    reported.current = [];
    if (value === current.current) return;
    current.current = value;
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: value },
      selection: { anchor: 0 },
      scrollIntoView: true,
      annotations: fromProps.of(true),
    });
  }, [value, language, label, placeholder]);

  return <div ref={host} className="toolbox-text" />;
}
