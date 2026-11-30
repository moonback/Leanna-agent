//! Playwright browser boundary. Browser execution is delegated to the fixed, application-owned
//! scripts/browser.cjs sidecar; model-provided input is JSON data and never executable code.
use serde_json::Value;
use crate::core::error::{AppError,AppResult};

pub fn validate_action_batch(actions:&[Value], interactive:bool)->AppResult<()> {
    if actions.is_empty() || actions.len()>20 { return Err(AppError::Validation("Une session navigateur doit contenir de 1 à 20 actions.".into())); }
    for action in actions {
        let kind=action.get("type").and_then(Value::as_str).unwrap_or("");
        let allowed=if interactive { ["goto","click","fill","scroll","read"].contains(&kind) } else { ["goto","read","search"].contains(&kind) };
        if !allowed { return Err(AppError::Validation("Action navigateur non autorisée.".into())); }
        if kind=="click" || kind=="fill" {
            if action.get("selector").and_then(Value::as_str).map_or(true,|s|s.is_empty()||s.len()>500) {
                return Err(AppError::Validation("Sélecteur navigateur invalide.".into()));
            }
        }
        if kind=="fill" && action.get("value").and_then(Value::as_str).map_or(true,|s|s.len()>10_000) {
            return Err(AppError::Validation("Valeur de saisie invalide.".into()));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn read_only_mode_rejects_mutations() {
        assert!(validate_action_batch(&[serde_json::json!({"type":"read"})],false).is_ok());
        assert!(validate_action_batch(&[serde_json::json!({"type":"click","selector":"button"})],false).is_err());
    }
    #[test] fn interactive_actions_are_bounded() {
        assert!(validate_action_batch(&[serde_json::json!({"type":"fill","selector":"#q","value":"hello"})],true).is_ok());
        assert!(validate_action_batch(&[serde_json::json!({"type":"fill","selector":"#q","value":"x".repeat(10001)})],true).is_err());
    }
}
