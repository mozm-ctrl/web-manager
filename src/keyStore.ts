import { parseKey } from "./crypto";

/**
 * The toolbox's key library, kept in the app's own local storage (localStorage,
 * key "toolboxKeys") instead of the macOS Keychain, so reading or saving keys never
 * asks for the Mac password and never touches the account-password vault or
 * sites.json.
 *
 * Values are encrypted (AES-GCM) with a key built into the app before they are
 * written, so the localStorage database does not show the keys in plain text.
 * This is obfuscation rather than secrecy: the app has no password to derive a
 * real key from. The UI shows the keys as plain text.
 */

export interface KeySummary {
  id: string;
  name: string;
}

export interface SavedKey extends KeySummary {
  /** The 32-byte key, kept in the format the user entered (hex or base64). */
  key: string;
}

const STORAGE_KEY = "toolboxKeys";
/** Prefix of encrypted localStorage values; values without it are old plain ones. */
const SEALED_PREFIX = "v1:";
const STORAGE_SECRET_HEX = "7c1f4a9d2e6b8053a4d9f0c3b8e21a6f5d0c9b3e7a2f1c8d4e6b9a0f3c5d7e2b";

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

let cipherPromise: Promise<CryptoKey> | null = null;
function cipher(): Promise<CryptoKey> {
  if (!cipherPromise) {
    cipherPromise = crypto.subtle.importKey(
      "raw",
      new Uint8Array(hexToBytes(STORAGE_SECRET_HEX)),
      { name: "AES-GCM" },
      false,
      ["encrypt", "decrypt"],
    );
  }
  return cipherPromise;
}

/** Encrypts a value for localStorage: "v1:" + base64(iv ‖ ciphertext). */
export async function sealSecret(text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(text);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cipher(), data));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return SEALED_PREFIX + toBase64(out);
}

/** Decrypts a stored value. Plain values written by older versions pass through. */
export async function openSecret(stored: string): Promise<string> {
  if (!stored.startsWith(SEALED_PREFIX)) return stored;
  const raw = fromBase64(stored.slice(SEALED_PREFIX.length));
  if (raw.length < 13) throw new Error("存储的数据已损坏");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: raw.slice(0, 12) },
    await cipher(),
    raw.slice(12),
  );
  return new TextDecoder().decode(plain);
}

/** Reads one of the toolbox's remembered values (e.g. the last key typed). */
export async function readSecret(name: string): Promise<string | null> {
  const raw = localStorage.getItem(name);
  if (raw === null) return null;
  const value = await openSecret(raw);
  if (!raw.startsWith(SEALED_PREFIX)) {
    // Written in plain text by an older version: save it encrypted from now on.
    try {
      localStorage.setItem(name, await sealSecret(value));
    } catch {
      /* storage unavailable */
    }
  }
  return value;
}

async function read(): Promise<SavedKey[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(await openSecret(raw));
    if (!Array.isArray(parsed)) return [];
    const keys = parsed.filter(
      (k): k is SavedKey =>
        !!k &&
        typeof (k as SavedKey).id === "string" &&
        typeof (k as SavedKey).name === "string" &&
        typeof (k as SavedKey).key === "string",
    );
    if (!raw.startsWith(SEALED_PREFIX)) void write(keys);
    return keys;
  } catch {
    return [];
  }
}

async function write(keys: SavedKey[]) {
  try {
    localStorage.setItem(STORAGE_KEY, await sealSecret(JSON.stringify(keys)));
  } catch {
    /* storage unavailable: the change lasts for this session only */
  }
}

export async function listKeys(): Promise<SavedKey[]> {
  return read();
}

export async function addKey(name: string, key: string): Promise<KeySummary> {
  // Validate (hex or base64, 32 bytes) but keep the text as typed, so the library
  // shows the key the same way it was pasted.
  parseKey(key);
  const value = key.trim();
  const saved: SavedKey = {
    id: crypto.randomUUID(),
    name: name.trim() || "未命名密钥",
    key: value,
  };
  await write([...(await read()), saved]);
  return { id: saved.id, name: saved.name };
}

export async function renameKey(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("名称不能为空");
  const keys = await read();
  const found = keys.find((k) => k.id === id);
  if (!found) throw new Error("密钥不存在");
  found.name = trimmed;
  await write(keys);
}

export async function deleteKey(id: string): Promise<void> {
  const keys = await read();
  if (!keys.some((k) => k.id === id)) throw new Error("密钥不存在");
  await write(keys.filter((k) => k.id !== id));
}

/** Returns the key including its value. */
export async function getKey(id: string): Promise<SavedKey> {
  const found = (await read()).find((k) => k.id === id);
  if (!found) throw new Error("密钥不存在");
  return { ...found };
}
