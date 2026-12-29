//! The toolbox's key library. Saved keys live in their own Keychain item — a
//! separate service from the account-login vault (see credentials.rs) — so reading
//! or saving them never unlocks the vault, and the vault's data stays untouched.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Separate Keychain service so the toolbox's keys never share an item with the
/// account logins (`credentials::SERVICE` / `vault`).
const SERVICE: &str = "com.mozm.webmanager.toolbox";
/// Keychain account name of the item holding the saved keys.
const ACCOUNT: &str = "keys";

const KEY_BYTES: usize = 32;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SavedKey {
    pub id: Uuid,
    pub name: String,
    /// The 32-byte key as 64 lowercase hex characters.
    pub key: String,
}

/// A key as listed in the UI: only its id and name, never the secret.
#[derive(Clone, Debug, Serialize)]
pub struct KeySummary {
    pub id: Uuid,
    pub name: String,
}

impl SavedKey {
    fn summary(&self) -> KeySummary {
        KeySummary { id: self.id, name: self.name.clone() }
    }
}

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

fn load() -> Result<Vec<SavedKey>, String> {
    match entry()?.get_password() {
        Ok(text) => serde_json::from_str(&text).map_err(|e| format!("钥匙串里的密钥无法读取：{e}")),
        Err(keyring::Error::NoEntry) => Ok(Vec::new()),
        Err(e) => Err(format!("读取钥匙串失败：{e}")),
    }
}

/// Replaces the stored keys; an empty list removes the item.
fn save(keys: &[SavedKey]) -> Result<(), String> {
    if keys.is_empty() {
        return match entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("写入钥匙串失败：{e}")),
        };
    }
    let text = serde_json::to_string(keys).map_err(|e| e.to_string())?;
    entry()?.set_password(&text).map_err(|e| format!("写入钥匙串失败：{e}"))
}

/// Accepts a 32-byte key as 64 hex characters and returns it in lowercase hex.
/// The UI converts hex / base64 input to hex before saving.
fn normalize_key(value: &str) -> Result<String, String> {
    let value = value.trim();
    if value.len() != KEY_BYTES * 2 || !value.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(format!("密钥必须是 {KEY_BYTES} 字节的 64 位 hex"));
    }
    Ok(value.to_ascii_lowercase())
}

pub fn list() -> Result<Vec<KeySummary>, String> {
    Ok(load()?.iter().map(SavedKey::summary).collect())
}

pub fn add(name: &str, key: &str) -> Result<KeySummary, String> {
    let key = normalize_key(key)?;
    let name = name.trim();
    let saved = SavedKey {
        id: Uuid::new_v4(),
        name: if name.is_empty() { "未命名密钥".to_string() } else { name.to_string() },
        key,
    };
    let mut keys = load()?;
    keys.push(saved.clone());
    save(&keys)?;
    Ok(saved.summary())
}

pub fn rename(id: Uuid, name: &str) -> Result<(), String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("名称不能为空".into());
    }
    let mut keys = load()?;
    let saved = keys.iter_mut().find(|k| k.id == id).ok_or("密钥不存在")?;
    saved.name = name.to_string();
    save(&keys)
}

pub fn delete(id: Uuid) -> Result<(), String> {
    let mut keys = load()?;
    let before = keys.len();
    keys.retain(|k| k.id != id);
    if keys.len() == before {
        return Err("密钥不存在".into());
    }
    save(&keys)
}

/// Returns the key including its value. Called only when the user explicitly asks
/// to show it or to use it in the AES tool.
pub fn get(id: Uuid) -> Result<SavedKey, String> {
    load()?.into_iter().find(|k| k.id == id).ok_or_else(|| "密钥不存在".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_key_accepts_64_hex_chars_in_either_case() {
        let upper = "AB".repeat(32);
        assert_eq!(normalize_key(&upper).unwrap(), "ab".repeat(32));
        let mixed = format!("  {}  ", "aB".repeat(32));
        assert_eq!(normalize_key(&mixed).unwrap(), "ab".repeat(32));
    }

    #[test]
    fn normalize_key_rejects_anything_else() {
        assert!(normalize_key("").is_err());
        assert!(normalize_key(&"zz".repeat(32)).is_err());
        assert!(normalize_key(&"ab".repeat(31)).is_err());
        assert!(normalize_key(&"ab".repeat(33)).is_err());
        // base64 input is converted to hex by the UI, not accepted here.
        assert!(normalize_key("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=").is_err());
    }

    #[test]
    fn saved_key_serializes_for_the_ui() {
        let saved = SavedKey { id: Uuid::nil(), name: "测试".into(), key: "ab".repeat(32) };
        let v = serde_json::to_value(&saved).unwrap();
        assert_eq!(v["id"], "00000000-0000-0000-0000-000000000000");
        assert_eq!(v["name"], "测试");
        assert_eq!(v["key"], "ab".repeat(32));
        let summary = serde_json::to_value(saved.summary()).unwrap();
        assert!(summary.get("key").is_none());
        assert_eq!(summary["name"], "测试");
    }
}
