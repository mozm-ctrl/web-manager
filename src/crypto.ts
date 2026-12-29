/**
 * AES-256-GCM helpers compatible with the Go `r2-body-crypto` program (main.go):
 *
 *   sealed = nonce(12 bytes) || ciphertext || tag(16 bytes)
 *   text   = "ENC(" + base64.StdEncoding(sealed) + ")"
 *   key    = 32 bytes, given as 64 hex chars or as base64 (Std / RawStd / URL / RawURL)
 *
 * No additional authenticated data is used. `parseKey`, `encrypt` and `decrypt`
 * mirror the Go functions of the same names, including their error cases.
 * Uses the browser's built-in Web Crypto API only.
 */

const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const ENC_PREFIX = "ENC(";
const ENC_SUFFIX = ")";

/** An error whose message is written for the user (Chinese) and shown as-is. */
export class CryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CryptoError";
  }
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** Go's hex.DecodeString: even length, only [0-9a-fA-F], else null. */
function hexToBytes(text: string): Uint8Array | null {
  if (text.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(text)) return null;
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * Decodes like Go's base64 StdEncoding / RawStdEncoding / URLEncoding / RawURLEncoding
 * (non-strict): `url` selects the -_ alphabet, `padded` requires standard `=` padding.
 * Returns null when the text is not valid for that encoding.
 */
function base64ToBytes(text: string, url: boolean, padded: boolean): Uint8Array | null {
  // Go's base64 decoder ignores \r and \n.
  const s = text.replace(/[\r\n]/g, "");
  if (!(url ? /^[A-Za-z0-9\-_]*={0,2}$/ : /^[A-Za-z0-9+/]*={0,2}$/).test(s)) return null;
  const pad = s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0;
  const body = s.slice(0, s.length - pad);
  if (padded) {
    if (s.length % 4 !== 0) return null;
    if (pad === 0 && body.length % 4 !== 0) return null;
    if (pad === 1 && body.length % 4 !== 3) return null;
    if (pad === 2 && body.length % 4 !== 2) return null;
  } else {
    if (pad > 0) return null;
    if (body.length % 4 === 1) return null;
  }
  const std = url ? body.replace(/-/g, "+").replace(/_/g, "/") : body;
  try {
    const bin = atob(std + "=".repeat((4 - (std.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Standard base64 with padding, like Go's base64.StdEncoding.EncodeToString. */
function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

/**
 * Parses a 32-byte key with the same rules as the Go program's `parseKey`:
 * trimmed; a 64-character hex string wins when it decodes as hex; otherwise the
 * four base64 encodings are tried in Go's order, and a successful decode must be
 * exactly 32 bytes. Throws CryptoError with a Chinese message otherwise.
 */
export function parseKey(value: string): Uint8Array {
  const v = value.trim();
  if (v === "") throw new CryptoError("密钥为空，请输入 64 位 hex 或 32 字节的 base64 密钥");
  if (v.length === KEY_BYTES * 2) {
    const hex = hexToBytes(v);
    if (hex) return hex;
  }
  const encodings: Array<[url: boolean, padded: boolean]> = [
    [false, true], // base64.StdEncoding
    [false, false], // base64.RawStdEncoding
    [true, true], // base64.URLEncoding
    [true, false], // base64.RawURLEncoding
  ];
  for (const [url, padded] of encodings) {
    const decoded = base64ToBytes(v, url, padded);
    if (!decoded) continue;
    if (decoded.length !== KEY_BYTES) {
      throw new CryptoError(`密钥必须解码为 ${KEY_BYTES} 字节，实际为 ${decoded.length} 字节`);
    }
    return decoded;
  }
  throw new CryptoError("密钥必须是 64 位 hex 或 32 字节的 base64 编码");
}

async function importAesKey(key: Uint8Array): Promise<CryptoKey> {
  if (key.length !== KEY_BYTES) throw new CryptoError(`密钥必须为 ${KEY_BYTES} 字节`);
  const raw = new Uint8Array(key);
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/** Encrypts UTF-8 text to `ENC(base64(nonce || ciphertext || tag))`. */
export async function encrypt(key: Uint8Array, plaintext: string): Promise<string> {
  const cryptoKey = await importAesKey(key);
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  const tail = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, tagLength: 128 },
      cryptoKey,
      new TextEncoder().encode(plaintext),
    ),
  );
  const sealed = new Uint8Array(NONCE_BYTES + tail.length);
  sealed.set(nonce, 0);
  sealed.set(tail, NONCE_BYTES);
  return ENC_PREFIX + bytesToBase64(sealed) + ENC_SUFFIX;
}

/** Decrypts an `ENC(...)` value back to UTF-8 text. */
export async function decrypt(key: Uint8Array, value: string): Promise<string> {
  const v = value.trim();
  if (!v.startsWith(ENC_PREFIX) || !v.endsWith(ENC_SUFFIX) || v.length <= ENC_PREFIX.length + ENC_SUFFIX.length) {
    throw new CryptoError("密文格式不正确：必须是 ENC(...) 形式");
  }
  const payload = v.slice(ENC_PREFIX.length, v.length - ENC_SUFFIX.length).trim();
  const raw = base64ToBytes(payload, false, true);
  if (!raw) throw new CryptoError("密文不是合法的 base64");
  if (raw.length < NONCE_BYTES + TAG_BYTES) throw new CryptoError("密文太短");
  const cryptoKey = await importAesKey(key);
  try {
    const iv = new Uint8Array(raw.subarray(0, NONCE_BYTES));
    const data = new Uint8Array(raw.subarray(NONCE_BYTES));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv, tagLength: 128 }, cryptoKey, data);
    return new TextDecoder().decode(plain);
  } catch {
    throw new CryptoError("密文认证失败：密钥不匹配或密文已损坏");
  }
}
