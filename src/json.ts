/**
 * Turns the engine's short JSON error (WebKit says e.g. "JSON Parse error: Expected
 * ']'") into a Chinese message with the line and column, so the JSON tool can point
 * at the actual mistake. Returns null when the text is valid JSON.
 */

type Problem = { index: number; message: string };

const isSpace = (c: string) => c === " " || c === "\t" || c === "\n" || c === "\r";

export function describeJsonError(text: string): string | null {
  let i = 0;
  const n = text.length;
  const fail = (message: string): never => {
    throw { index: i, message } as Problem;
  };
  const ws = () => {
    while (i < n && isSpace(text[i])) i++;
  };
  const string = () => {
    i++; // opening quote
    while (i < n) {
      const c = text[i];
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === '"') {
        i++;
        return;
      }
      if (c === "\n" || c === "\r") fail('字符串里不能直接换行（缺少结束的双引号 "）');
      i++;
    }
    fail('字符串没有结束（缺少双引号 "）');
  };
  const number = () => {
    // Sticky instead of slicing the rest of the text for every number.
    const re = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y;
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m) fail("数字格式不正确");
    i += m![0].length;
  };
  const value = (): void => {
    ws();
    if (i >= n) fail("内容在这里结束了，后面还缺一个值");
    const c = text[i];
    if (c === "{") return object();
    if (c === "[") return array();
    if (c === '"') return string();
    if (c === "-" || (c >= "0" && c <= "9")) return number();
    if (text.startsWith("true", i)) {
      i += 4;
      return;
    }
    if (text.startsWith("false", i)) {
      i += 5;
      return;
    }
    if (text.startsWith("null", i)) {
      i += 4;
      return;
    }
    fail(`这里应该是一个 JSON 值（字符串、数字、对象 { }、数组 [ ]、true / false / null），但出现了 ${JSON.stringify(c)}`);
  };
  const object = (): void => {
    i++; // {
    ws();
    if (text[i] === "}") {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (i >= n) fail("对象没有结束（缺少 }）");
      if (text[i] !== '"') fail(`对象的键必须是带双引号的字符串，但出现了 ${JSON.stringify(text[i])}`);
      string();
      ws();
      if (text[i] !== ":") fail("键的后面缺少冒号 :");
      i++;
      value();
      ws();
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "}") {
        i++;
        return;
      }
      if (i >= n) fail("对象没有结束（缺少 }）");
      fail(`对象里缺少逗号 , 或结束的 }，但出现了 ${JSON.stringify(text[i])}`);
    }
  };
  const array = (): void => {
    i++; // [
    ws();
    if (text[i] === "]") {
      i++;
      return;
    }
    for (;;) {
      value();
      ws();
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "]") {
        i++;
        return;
      }
      if (i >= n) fail("数组没有结束（缺少 ]）");
      if (text[i] === ":") fail('数组里的元素看起来是对象的键值对，但缺少开头的 {（对象要写成 { "键": 值 }）');
      fail(`数组里缺少逗号 , 或结束的 ]，但出现了 ${JSON.stringify(text[i])}`);
    }
  };

  try {
    value();
    ws();
    if (i < n) fail("JSON 结束后还有多余内容");
    return null;
  } catch (e) {
    const p = e as Problem;
    if (typeof p?.index !== "number") throw e;
    const before = text.slice(0, p.index);
    const lines = before.split("\n");
    const line = lines.length;
    const column = lines[lines.length - 1].length + 1;
    return `第 ${line} 行第 ${column} 列附近：${p.message}`;
  }
}
