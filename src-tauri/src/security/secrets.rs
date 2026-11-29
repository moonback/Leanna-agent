//! Secrets live in the Windows Credential Manager (DPAPI-protected, per user).
//! They never touch SQLite, logs, the frontend or error messages.

use keyring::Entry;

use crate::core::error::{AppError, AppResult};

const SERVICE: &str = "com.leanna.desktop";
pub const OPENROUTER_API_KEY: &str = "openrouter-api-key";
pub const GEMINI_API_KEY: &str = "gemini-live-api-key";

fn entry(name: &str) -> AppResult<Entry> {
    Entry::new(SERVICE, name).map_err(map_err)
}

// keyring errors describe the failure, not the secret value.
fn map_err(e: keyring::Error) -> AppError {
    AppError::Secret(e.to_string())
}

pub fn get(name: &str) -> AppResult<Option<String>> {
    match entry(name)?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(map_err(e)),
    }
}

pub fn set(name: &str, value: &str) -> AppResult<()> {
    entry(name)?.set_password(value).map_err(map_err)
}

/// Deleting a missing secret is not an error.
pub fn delete(name: &str) -> AppResult<()> {
    match entry(name)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(map_err(e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Round-trips through the real Windows Credential Manager under a test-only name.
    #[test]
    fn credential_manager_round_trip() {
        let name = format!("test-{}", uuid::Uuid::new_v4());
        assert_eq!(get(&name).unwrap(), None);
        set(&name, "sk-or-test-value").unwrap();
        assert_eq!(get(&name).unwrap().as_deref(), Some("sk-or-test-value"));
        delete(&name).unwrap();
        assert_eq!(get(&name).unwrap(), None);
        delete(&name).unwrap();
    }
}
