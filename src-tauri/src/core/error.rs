use serde::{Serialize, Serializer};

/// Central application error. Messages must never contain secrets:
/// they are serialized to the frontend and may be written to audit logs.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("migration error: {0}")]
    Migration(#[from] sqlx::migrate::MigrateError),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("tauri error: {0}")]
    Tauri(#[from] tauri::Error),
    #[error("validation error: {0}")]
    Validation(String),
    #[error("not found: {0}")]
    NotFound(String),
    #[error("{0}")]
    NotConfigured(String),
    /// Credential store failure. The message never includes the secret itself.
    #[error("secret store error: {0}")]
    Secret(String),
    #[error("{message}")]
    Provider { kind: ProviderErrorKind, message: String },
}

/// Classification of AI provider failures, exposed to the frontend as the error `code`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProviderErrorKind {
    BadRequest,
    Unauthorized,
    PaymentRequired,
    Forbidden,
    Timeout,
    RateLimited,
    Upstream,
    Network,
    InvalidResponse,
    StreamInterrupted,
}

impl ProviderErrorKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::BadRequest => "provider_bad_request",
            Self::Unauthorized => "provider_unauthorized",
            Self::PaymentRequired => "provider_payment_required",
            Self::Forbidden => "provider_forbidden",
            Self::Timeout => "provider_timeout",
            Self::RateLimited => "provider_rate_limited",
            Self::Upstream => "provider_upstream",
            Self::Network => "provider_network",
            Self::InvalidResponse => "provider_invalid_response",
            Self::StreamInterrupted => "provider_stream_interrupted",
        }
    }
}

impl AppError {
    pub fn provider(kind: ProviderErrorKind, message: impl Into<String>) -> Self {
        AppError::Provider { kind, message: message.into() }
    }

    pub fn code(&self) -> &'static str {
        match self {
            AppError::Database(_) => "database",
            AppError::Migration(_) => "migration",
            AppError::Io(_) => "io",
            AppError::Tauri(_) => "tauri",
            AppError::Validation(_) => "validation",
            AppError::NotFound(_) => "not_found",
            AppError::NotConfigured(_) => "not_configured",
            AppError::Secret(_) => "secret",
            AppError::Provider { kind, .. } => kind.as_str(),
        }
    }
}

/// Serialized as `{ code, message }` so the frontend can branch on `code`.
impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("AppError", 2)?;
        s.serialize_field("code", self.code())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        let json = serde_json::to_value(AppError::Validation("name is empty".into())).unwrap();
        assert_eq!(json["code"], "validation");
        assert_eq!(json["message"], "validation error: name is empty");
    }

    #[test]
    fn provider_errors_expose_their_kind_as_code() {
        let json =
            serde_json::to_value(AppError::provider(ProviderErrorKind::RateLimited, "slow down")).unwrap();
        assert_eq!(json["code"], "provider_rate_limited");
        assert_eq!(json["message"], "slow down");
    }
}
