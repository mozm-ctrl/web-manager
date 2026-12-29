/**
 * The toolbox's key library, kept in the app's own local storage (localStorage,
 * key "toolboxKeys") instead of the macOS Keychain, so reading or saving keys never
 * asks for the Mac password and never touches the account-password vault or
 * sites.json. The UI still masks the keys until the user clicks 显示明文.
 */

export interface KeySummary {
  id: string;
  name: string;
}

export interface SavedKey extends KeySummary {
  /** The 32-byte key as 64 lowercase hex characters. */
  key: string;
}

const STORAGE_KEY = "toolboxKeys";

function read(): SavedKey[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (k): k is SavedKey =>
        !!k &&
        typeof (k as SavedKey).id === "string" &&
        typeof (k as SavedKey).name === "string" &&
        typeof (k as SavedKey).key === "string",
    );
  } catch {
    return [];
  }
}

function write(keys: SavedKey[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    /* storage unavailable: the change lasts for this session only */
  }
}

export async function listKeys(): Promise<KeySummary[]> {
  return read().map(({ id, name }) => ({ id, name }));
}

export async function addKey(name: string, key: string): Promise<KeySummary> {
  const value = key.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(value)) throw new Error("密钥必须是 32 字节的 64 位 hex");
  const saved: SavedKey = {
    id: crypto.randomUUID(),
    name: name.trim() || "未命名密钥",
    key: value,
  };
  write([...read(), saved]);
  return { id: saved.id, name: saved.name };
}

export async function renameKey(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("名称不能为空");
  const keys = read();
  const found = keys.find((k) => k.id === id);
  if (!found) throw new Error("密钥不存在");
  found.name = trimmed;
  write(keys);
}

export async function deleteKey(id: string): Promise<void> {
  const keys = read();
  if (!keys.some((k) => k.id === id)) throw new Error("密钥不存在");
  write(keys.filter((k) => k.id !== id));
}

/** Returns the key including its value; called when the user picks or reveals a key. */
export async function getKey(id: string): Promise<SavedKey> {
  const found = read().find((k) => k.id === id);
  if (!found) throw new Error("密钥不存在");
  return { ...found };
}
