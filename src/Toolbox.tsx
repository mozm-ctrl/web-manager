import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { addKey, deleteKey, getKey, listKeys, renameKey, type KeySummary } from "./keyStore";
import { bytesToHex, decrypt, encrypt, parseKey } from "./crypto";
import { Icon } from "./Icon";
import { describeJsonError } from "./json";
import { useDrag } from "./useDrag";

type ToolTab = "aes" | "json" | "keys";
/** What a text box holds: plaintext, or an ENC(...) ciphertext. */
type Role = "plaintext" | "ciphertext";

const opposite = (r: Role): Role => (r === "plaintext" ? "ciphertext" : "plaintext");
const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const KEY_MASK = "••••••••••••••••••••••••••••••••";
/** Last key typed / picked in the AES tool, kept in the app's local storage so it
 *  is remembered between openings (the key library itself stays in the Keychain). */
const AES_KEY_STORAGE = "toolboxAesKey";

export function ToolboxDialog({ onClose }: { onClose: () => void }) {
  const drag = useDrag();
  const [tab, setTab] = useState<ToolTab>("aes");
  const [keys, setKeys] = useState<KeySummary[] | null>(null);
  const [keysError, setKeysError] = useState<string | null>(null);

  const refreshKeys = useCallback(async () => {
    try {
      setKeys(await listKeys());
      setKeysError(null);
    } catch (e) {
      setKeysError(errorText(e));
    }
  }, []);

  // The list holds only names. It comes from the app's local storage, so opening
  // the toolbox never touches the Keychain or the account-password vault.
  useEffect(() => {
    refreshKeys();
  }, [refreshKeys]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onClick={onClose}>
      <div
        className="dialog toolbox"
        role="dialog"
        aria-label="工具箱"
        style={drag.style}
        onPointerDown={drag.onPointerDown}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="toolbox-header">
          <h3 className="drag-strip">工具箱</h3>
          <button type="button" className="icon" title="关闭" aria-label="关闭工具箱" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="toolbox-tabs" role="tablist" aria-label="工具箱工具">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "aes"}
            className={tab === "aes" ? "active" : ""}
            onClick={() => setTab("aes")}
          >
            AES 加解密
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "json"}
            className={tab === "json" ? "active" : ""}
            onClick={() => setTab("json")}
          >
            JSON 格式化
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "keys"}
            className={tab === "keys" ? "active" : ""}
            onClick={() => setTab("keys")}
          >
            密钥库
          </button>
        </div>
        {tab === "aes" && <AesTool keys={keys} keysError={keysError} onGoKeys={() => setTab("keys")} onRefresh={refreshKeys} />}
        {tab === "json" && <JsonTool />}
        {tab === "keys" && <KeyLibrary keys={keys} keysError={keysError} onRefresh={refreshKeys} />}
      </div>
    </div>
  );
}

function AesTool({
  keys,
  keysError,
  onGoKeys,
  onRefresh,
}: {
  keys: KeySummary[] | null;
  keysError: string | null;
  onGoKeys: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [keyText, setKeyText] = useState(() => {
    try {
      return localStorage.getItem(AES_KEY_STORAGE) ?? "";
    } catch {
      return "";
    }
  });
  // The key field is masked (black circles) until the eye button is clicked.
  const [showKey, setShowKey] = useState(false);
  // Inline "save to key library" form opened by the 保存 button.
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  // Remembers the key in the app's local storage so it does not have to be typed
  // again next time; clearing the field removes it.
  const rememberKey = (value: string) => {
    setKeyText(value);
    try {
      if (value.trim() === "") localStorage.removeItem(AES_KEY_STORAGE);
      else localStorage.setItem(AES_KEY_STORAGE, value);
    } catch {
      /* storage unavailable: the key still works for this session */
    }
  };
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  // "plaintext": left holds 明文 and right holds 密文; "ciphertext": the other way round.
  const [leftRole, setLeftRole] = useState<Role>("plaintext");
  // The box the user last edited: it is the input, the other box shows the result.
  const [source, setSource] = useState<"left" | "right">("left");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Ignores results of an older (slower) transform after a newer one started.
  const seq = useRef(0);

  const parsed = useMemo((): { key: Uint8Array | null; error: string | null } => {
    if (keyText.trim() === "") return { key: null, error: null };
    try {
      return { key: parseKey(keyText), error: null };
    } catch (e) {
      return { key: null, error: errorText(e) };
    }
  }, [keyText]);
  const rightRole = opposite(leftRole);

  const applyFrom = useCallback(
    async (side: "left" | "right", text: string, role: Role, key: Uint8Array | null, keyError: string | null) => {
      const id = ++seq.current;
      const setOutput = side === "left" ? setRight : setLeft;
      if (text === "") {
        setOutput("");
        setError(null);
        return;
      }
      if (!key) {
        setOutput("");
        setError(keyError ?? "请输入密钥");
        return;
      }
      try {
        const value = role === "plaintext" ? await encrypt(key, text) : await decrypt(key, text);
        if (id !== seq.current) return;
        setOutput(value);
        setError(null);
      } catch (e) {
        if (id !== seq.current) return;
        setOutput("");
        setError(errorText(e));
      }
    },
    [],
  );

  // Latest values, for the key-change effect below.
  const latest = useRef({ source, left, right, leftRole, parsed });
  latest.current = { source, left, right, leftRole, parsed };

  // Changing the key re-runs the last direction on the input side.
  useEffect(() => {
    const s = latest.current;
    const text = s.source === "left" ? s.left : s.right;
    const role = s.source === "left" ? s.leftRole : opposite(s.leftRole);
    void applyFrom(s.source, text, role, s.parsed.key, s.parsed.error);
  }, [keyText, applyFrom]);

  const editLeft = (value: string) => {
    setLeft(value);
    setSource("left");
    setMessage(null);
    void applyFrom("left", value, leftRole, parsed.key, parsed.error);
  };

  const editRight = (value: string) => {
    setRight(value);
    setSource("right");
    setMessage(null);
    void applyFrom("right", value, rightRole, parsed.key, parsed.error);
  };

  // Swaps the two boxes and flips which side is 明文 / 密文, then transforms the new
  // left box: an encrypted result can be decrypted straight away (and vice versa).
  const swap = () => {
    const newLeft = right;
    const newLeftRole = rightRole;
    setLeft(newLeft);
    setRight(left);
    setLeftRole(newLeftRole);
    setSource("left");
    setMessage(null);
    void applyFrom("left", newLeft, newLeftRole, parsed.key, parsed.error);
  };

  // Picks 加密 / 解密. The left box is the input of the chosen kind; if the left box
  // does not look like that kind but the right one does, the two are swapped first
  // (so the result of the last step becomes the new input).
  const setDirection = (role: Role) => {
    if (role === leftRole) return;
    const isCipher = (text: string) => text.trim().startsWith("ENC(");
    const fits = (text: string) =>
      role === "ciphertext" ? isCipher(text) : text.trim() !== "" && !isCipher(text);
    setLeftRole(role);
    setSource("left");
    setMessage(null);
    if (!fits(left) && fits(right)) {
      setLeft(right);
      setRight(left);
      void applyFrom("left", right, role, parsed.key, parsed.error);
    } else {
      void applyFrom("left", left, role, parsed.key, parsed.error);
    }
  };

  const clear = () => {
    seq.current++;
    setLeft("");
    setRight("");
    setSource("left");
    setError(null);
    setMessage(null);
  };

  const copy = async (text: string, label: string) => {
    if (!text) return;
    try {
      await writeText(text);
      setMessage(`已复制${label}`);
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const chooseKey = async (id: string) => {
    if (!id) return;
    setMessage(null);
    try {
      const saved = await getKey(id);
      rememberKey(saved.key);
      setError(null);
      setMessage(`已载入密钥「${saved.name}」`);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const openSave = () => {
    if (!parsed.key) {
      setError(parsed.error ?? "请输入密钥");
      return;
    }
    setError(null);
    setMessage(null);
    setSaveName(`密钥 ${(keys?.length ?? 0) + 1}`);
    setSaveOpen(true);
  };

  // Saves the key in the AES field into the key library (its own Keychain item).
  const saveToLibrary = async () => {
    if (!parsed.key) {
      setError(parsed.error ?? "请输入密钥");
      return;
    }
    setSaving(true);
    try {
      await addKey(saveName, bytesToHex(parsed.key));
      setSaveOpen(false);
      setSaveName("");
      setMessage("已保存到密钥库，可在「密钥库」页签查看（默认遮蔽显示）");
      await onRefresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const sourceText = source === "left" ? left : right;
  const sourceRole = source === "left" ? leftRole : rightRole;
  const looksLikeCiphertext = sourceRole === "plaintext" && sourceText.trim().startsWith("ENC(");
  const leftIsPlain = leftRole === "plaintext";

  return (
    <div className="toolbox-pane">
      <label className="toolbox-field">
        密钥（32 字节：64 位 hex 或 base64）
        <div className="field-row toolbox-key-row">
          <input
            type={showKey ? "text" : "password"}
            value={keyText}
            onChange={(e) => {
              rememberKey(e.target.value);
              setMessage(null);
            }}
            placeholder="粘贴 64 位 hex 或 base64 密钥，或从密钥库选择"
            aria-label="密钥"
            spellCheck={false}
            autoComplete="off"
          />
          <button
            type="button"
            className="icon toolbox-eye"
            title={showKey ? "隐藏密钥" : "显示密钥"}
            aria-label={showKey ? "隐藏密钥" : "显示密钥"}
            aria-pressed={showKey}
            onClick={() => setShowKey((v) => !v)}
          >
            <Icon name={showKey ? "eyeOff" : "eye"} />
          </button>
          <button type="button" className="toolbox-save-key" title="保存到密钥库" onClick={openSave}>
            保存
          </button>
          <select
            className="toolbox-key-select"
            value=""
            aria-label="从密钥库选择密钥"
            onChange={(e) => {
              const id = e.target.value;
              if (id) void chooseKey(id);
            }}
          >
            <option value="">{keys === null ? "密钥库读取中…" : keys.length === 0 ? "密钥库为空" : "从密钥库选择…"}</option>
            {(keys ?? []).map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>
      </label>
      {saveOpen && (
        <form
          className="toolbox-save-form"
          onSubmit={(e) => {
            e.preventDefault();
            void saveToLibrary();
          }}
        >
          <input
            autoFocus
            value={saveName}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="密钥名称（可留空）"
            aria-label="密钥名称"
            spellCheck={false}
            autoComplete="off"
          />
          <button type="submit" className="primary" disabled={saving}>
            保存到密钥库
          </button>
          <button type="button" onClick={() => setSaveOpen(false)}>
            取消
          </button>
        </form>
      )}
      {parsed.error && <p className="toolbox-error">{parsed.error}</p>}
      {keysError && (
        <p className="toolbox-error">
          读取密钥库失败：{keysError}{" "}
          <button type="button" onClick={onGoKeys}>
            打开密钥库
          </button>
        </p>
      )}

      <div className="toolbox-direction" role="group" aria-label="加解密方向">
        <button
          type="button"
          className={leftIsPlain ? "active" : ""}
          aria-pressed={leftIsPlain}
          onClick={() => setDirection("plaintext")}
        >
          加密
        </button>
        <button
          type="button"
          className={!leftIsPlain ? "active" : ""}
          aria-pressed={!leftIsPlain}
          onClick={() => setDirection("ciphertext")}
        >
          解密
        </button>
        <button type="button" onClick={clear} disabled={!left && !right && !error}>
          清空
        </button>
        <span className="hint-text">在任意一边输入，结果出现在另一边；点「加密 / 解密」或 ⇄ 可互换方向。</span>
      </div>

      <div className="toolbox-row">
        <div className="toolbox-side">
          <div className="toolbox-side-head">
            <span>{leftIsPlain ? "明文" : "密文 ENC(...)"}</span>
            <button type="button" onClick={() => copy(left, "左侧内容")} disabled={!left}>
              复制
            </button>
          </div>
          <textarea
            className="toolbox-text"
            value={left}
            onChange={(e) => editLeft(e.target.value)}
            placeholder={leftIsPlain ? "在这里输入或粘贴明文…" : "在这里输入或粘贴 ENC(...) 密文…"}
            aria-label={leftIsPlain ? "明文" : "密文"}
            spellCheck={false}
            autoComplete="off"
          />
        </div>
        <button type="button" className="toolbox-swap" title="互换左右（切换加密 / 解密方向）" aria-label="互换左右方向" onClick={swap}>
          ⇄
        </button>
        <div className="toolbox-side">
          <div className="toolbox-side-head">
            <span>{leftIsPlain ? "密文 ENC(...)" : "明文"}</span>
            <button type="button" onClick={() => copy(right, "右侧内容")} disabled={!right}>
              复制
            </button>
          </div>
          <textarea
            className="toolbox-text"
            value={right}
            onChange={(e) => editRight(e.target.value)}
            placeholder={leftIsPlain ? "密文会显示在这里，也可以在这里粘贴 ENC(...) 密文来解密…" : "明文会显示在这里，也可以在这里输入明文来加密…"}
            aria-label={leftIsPlain ? "密文" : "明文"}
            spellCheck={false}
            autoComplete="off"
          />
        </div>
      </div>

      {error && (
        <p className="toolbox-error" role="alert">
          {error}
        </p>
      )}
      {looksLikeCiphertext && (
        <p className="hint-text">输入内容看起来是 ENC(...) 密文；如果要解密，请点「解密」切换方向。</p>
      )}
      {message && (
        <p className="hint-text" role="status">
          {message}
        </p>
      )}
      <p className="hint-text">
        与 r2-body-crypto 的 main.go 格式一致：AES-256-GCM，12 字节随机 nonce 拼在密文前，输出 ENC(base64(nonce ‖ 密文 ‖ 认证标签))，不使用 AAD。加解密全部在本机用 Web Crypto 完成。这里填过的密钥会记在本机，下次打开工具箱自动填上（清空密钥即删除记录）。
      </p>
    </div>
  );
}

function JsonTool() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const run = (mode: "pretty" | "minify") => {
    setMessage(null);
    if (input.trim() === "") {
      setOutput("");
      setError("请先粘贴要处理的 JSON 内容");
      return;
    }
    try {
      const value: unknown = JSON.parse(input);
      setOutput(mode === "pretty" ? JSON.stringify(value, null, 2) : JSON.stringify(value));
      setError(null);
    } catch (e) {
      setOutput("");
      setError(`JSON 格式错误：${describeJsonError(input) ?? errorText(e)}`);
    }
  };

  const copy = async () => {
    if (!output) return;
    try {
      await writeText(output);
      setMessage("已复制结果");
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  return (
    <div className="toolbox-pane">
      <div className="toolbox-actions">
        <button type="button" className="primary" onClick={() => run("pretty")}>
          格式化（2 空格缩进）
        </button>
        <button type="button" onClick={() => run("minify")}>
          压缩（单行）
        </button>
        <button
          type="button"
          onClick={() => {
            setInput("");
            setOutput("");
            setError(null);
            setMessage(null);
          }}
          disabled={!input && !output && !error}
        >
          清空
        </button>
      </div>
      <div className="toolbox-row">
        <div className="toolbox-side">
          <div className="toolbox-side-head">
            <span>输入 JSON</span>
          </div>
          <textarea
            className="toolbox-text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setMessage(null);
            }}
            placeholder='粘贴 JSON，例如 {"name":"绿狐","items":[1,2,3]}'
            aria-label="输入 JSON"
            spellCheck={false}
            autoComplete="off"
          />
        </div>
        <div className="toolbox-side">
          <div className="toolbox-side-head">
            <span>结果</span>
            <button type="button" onClick={copy} disabled={!output}>
              复制
            </button>
          </div>
          <textarea
            className="toolbox-text"
            value={output}
            readOnly
            placeholder="点「格式化」或「压缩」后，结果显示在这里"
            aria-label="JSON 结果"
            spellCheck={false}
          />
        </div>
      </div>
      {error && (
        <p className="toolbox-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="hint-text" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

function KeyLibrary({
  keys,
  keysError,
  onRefresh,
}: {
  keys: KeySummary[] | null;
  keysError: string | null;
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Plaintext of the keys the user explicitly asked to reveal, by id. Everything
  // else stays masked; adding a key keeps it masked.
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setFormError(null);
    setMessage(null);
    if (keyInput.trim() === "") {
      setFormError("请输入密钥（64 位 hex 或 32 字节的 base64）");
      return;
    }
    let hex: string;
    try {
      hex = bytesToHex(parseKey(keyInput));
    } catch (e) {
      setFormError(errorText(e));
      return;
    }
    setBusy(true);
    try {
      await addKey(name, hex);
      setName("");
      setKeyInput("");
      await onRefresh();
      setMessage("已保存到密钥库（默认遮蔽显示）");
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleReveal = async (id: string) => {
    setMessage(null);
    if (revealed[id] !== undefined) {
      setRevealed(({ [id]: _, ...rest }) => rest);
      return;
    }
    try {
      const saved = await getKey(id);
      setRevealed((r) => ({ ...r, [id]: saved.key }));
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const copyKey = async (id: string) => {
    const text = revealed[id];
    if (!text) return;
    try {
      await writeText(text);
      setMessage("已复制密钥");
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const saveRename = async (id: string) => {
    const value = renameValue.trim();
    if (!value) {
      setMessage("名称不能为空");
      return;
    }
    try {
      await renameKey(id, value);
      setRenaming(null);
      await onRefresh();
      setMessage("已重命名");
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteKey(id);
      setConfirmDelete(null);
      setRevealed(({ [id]: _, ...rest }) => rest);
      await onRefresh();
      setMessage("已删除");
    } catch (e) {
      setMessage(errorText(e));
    }
  };

  return (
    <div className="toolbox-pane">
      <form
        className="key-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label>
          名称
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="如：消息同步密钥（可留空）"
            aria-label="密钥名称"
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <label>
          密钥
          <input
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="64 位 hex 或 32 字节 base64"
            aria-label="密钥明文"
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <button type="submit" className="primary" disabled={busy}>
          保存
        </button>
      </form>

      <p className="hint-text">
        密钥保存在 app 自己的本地存储里（不再存系统钥匙串，所以不会弹密码框），与账号密码的 vault 分开，不会写入
        sites.json。列表默认遮蔽显示，点「显示明文」才可查看和复制。
      </p>
      {formError && (
        <p className="toolbox-error" role="alert">
          {formError}
        </p>
      )}
      {keysError && (
        <p className="toolbox-error" role="alert">
          读取密钥库失败：{keysError}
        </p>
      )}
      {message && (
        <p className="hint-text" role="status">
          {message}
        </p>
      )}
      {keys === null && !keysError && <p className="hint-text">正在读取密钥库…</p>}
      {keys !== null && keys.length === 0 && <p className="hint-text">密钥库还是空的，在上方输入名称和密钥即可保存。</p>}
      <ul className="key-list">
        {(keys ?? []).map((k) => {
          const plain = revealed[k.id];
          return (
            <li key={k.id} className="key-row">
              {renaming === k.id ? (
                <form
                  className="key-rename"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveRename(k.id);
                  }}
                >
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    aria-label="新名称"
                    spellCheck={false}
                    autoComplete="off"
                  />
                  <button type="submit">保存</button>
                  <button type="button" onClick={() => setRenaming(null)}>
                    取消
                  </button>
                </form>
              ) : (
                <>
                  <div className="key-main">
                    <span className="key-name">{k.name}</span>
                    <span className={`key-value ${plain ? "revealed" : ""}`}>{plain ?? KEY_MASK}</span>
                  </div>
                  <div className="key-actions">
                    <button type="button" onClick={() => void toggleReveal(k.id)}>
                      {plain ? "隐藏" : "显示明文"}
                    </button>
                    <button
                      type="button"
                      disabled={!plain}
                      title={plain ? "复制密钥" : "先点「显示明文」"}
                      onClick={() => void copyKey(k.id)}
                    >
                      复制
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenaming(k.id);
                        setRenameValue(k.name);
                        setConfirmDelete(null);
                        setMessage(null);
                      }}
                    >
                      重命名
                    </button>
                    {confirmDelete === k.id ? (
                      <>
                        <button type="button" className="danger" onClick={() => void remove(k.id)}>
                          确认删除
                        </button>
                        <button type="button" onClick={() => setConfirmDelete(null)}>
                          取消
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          setConfirmDelete(k.id);
                          setRenaming(null);
                        }}
                      >
                        删除
                      </button>
                    )}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
