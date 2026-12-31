import { useEffect, useRef } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { json } from "@codemirror/lang-json";
import { bracketMatching, foldGutter, foldKeymap, syntaxHighlighting } from "@codemirror/language";
import { search, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorState, type Transaction } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder as placeholderText } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";

/** Marks a change that came from the `value` prop rather than from the user. */
const fromProps = Annotation.define<boolean>();

/** From this line length on, CodeMirror leaves out parts of a wrapped line, and with the
 *  cursor inside such a line, scrolling away from it hangs WebKit. */
const LONG_LINE = 20_000;
const wrapping = new Compartment();
const noWrap: [] = [];

/** Wraps lines, except while the text has a very long one (then it scrolls sideways).
 *  Part of the same transaction, so a long line is never laid out wrapped. */
const wrapUnlessLong = EditorState.transactionExtender.of((tr: Transaction) => {
  if (!tr.docChanged) return null;
  let long = false;
  let replacedAll = false;
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    if (fromA === 0 && toA === tr.startState.doc.length) replacedAll = true;
    for (let pos = fromB; !long && pos <= toB; ) {
      const line = tr.newDoc.lineAt(pos);
      long = line.length >= LONG_LINE;
      pos = line.to + 1;
    }
  });
  const wrapped = wrapping.get(tr.startState) !== noWrap;
  if (long && wrapped) return { effects: wrapping.reconfigure(noWrap) };
  if (!long && replacedAll && !wrapped) return { effects: wrapping.reconfigure(EditorView.lineWrapping) };
  return null;
});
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
          wrapping.of(EditorView.lineWrapping),
          wrapUnlessLong,
          EditorView.contentAttributes.of({ "aria-label": label }),
          placeholderText(placeholder),
          phrases,
          language === "json"
            ? [lineNumbers(), foldGutter(), json(), bracketMatching(), syntaxHighlighting(classHighlighter)]
            : [],
          EditorView.updateListener.of((update) => {
            if (!update.docChanged || update.transactions.some((t) => t.annotation(fromProps))) return;
            current.current = update.state.doc.toString();
            report.current(current.current);
          }),
        ],
      }),
    });
    view.current = editor;
    current.current = "";
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, [language, label, placeholder]);

  useEffect(() => {
    const editor = view.current;
    if (!editor || value === current.current) return;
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
