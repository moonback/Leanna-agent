//! OpenRouter wire types (snake_case, lenient) and the shapes sent to the frontend (camelCase).
//! Unknown fields are ignored and most fields are optional: the catalog evolves often.

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Deserialize)]
pub struct DataEnvelope<T> {
    pub data: T,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ApiModel {
    pub id: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub created: Option<i64>,
    #[serde(default)]
    pub context_length: Option<u64>,
    #[serde(default)]
    pub pricing: Option<ApiPricing>,
    #[serde(default)]
    pub architecture: Option<ApiArchitecture>,
    #[serde(default)]
    pub top_provider: Option<ApiTopProvider>,
    #[serde(default)]
    pub supported_parameters: Option<Vec<String>>,
}

/// Prices are documented as USD-per-token strings; numbers are accepted too.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct ApiPricing {
    #[serde(default)]
    pub prompt: Option<Value>,
    #[serde(default)]
    pub completion: Option<Value>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ApiArchitecture {
    #[serde(default)]
    pub input_modalities: Option<Vec<String>>,
    #[serde(default)]
    pub output_modalities: Option<Vec<String>>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct ApiTopProvider {
    #[serde(default)]
    pub max_completion_tokens: Option<u64>,
    #[serde(default)]
    pub is_moderated: Option<bool>,
}

/// Parses a per-token price. Negative values mean "variable" (router models) → unknown.
pub fn parse_price(v: Option<&Value>) -> Option<f64> {
    let p = match v? {
        Value::String(s) => s.trim().parse::<f64>().ok()?,
        Value::Number(n) => n.as_f64()?,
        _ => return None,
    };
    (p.is_finite() && p >= 0.0).then_some(p)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Model {
    pub id: String,
    pub name: String,
    /// Prefix of the id (`anthropic/…` → `anthropic`).
    pub provider: String,
    pub description: String,
    pub created: Option<i64>,
    pub context_length: Option<u64>,
    pub max_completion_tokens: Option<u64>,
    /// USD per token; None when unknown or variable.
    pub prompt_price: Option<f64>,
    pub completion_price: Option<f64>,
    pub input_modalities: Vec<String>,
    pub output_modalities: Vec<String>,
    pub supported_parameters: Vec<String>,
    pub is_moderated: bool,
    pub is_free: bool,
    pub is_favorite: bool,
    pub is_default: bool,
}

impl From<&ApiModel> for Model {
    fn from(m: &ApiModel) -> Self {
        let pricing = m.pricing.clone().unwrap_or_default();
        let arch = m.architecture.clone().unwrap_or_default();
        let top = m.top_provider.clone().unwrap_or_default();
        let prompt_price = parse_price(pricing.prompt.as_ref());
        let completion_price = parse_price(pricing.completion.as_ref());
        Model {
            id: m.id.clone(),
            name: m.name.clone().filter(|n| !n.is_empty()).unwrap_or_else(|| m.id.clone()),
            provider: m.id.split('/').next().unwrap_or_default().to_string(),
            description: m.description.clone().unwrap_or_default(),
            created: m.created,
            context_length: m.context_length,
            max_completion_tokens: top.max_completion_tokens,
            prompt_price,
            completion_price,
            input_modalities: arch.input_modalities.unwrap_or_default(),
            output_modalities: arch.output_modalities.unwrap_or_default(),
            supported_parameters: m.supported_parameters.clone().unwrap_or_default(),
            is_moderated: top.is_moderated.unwrap_or(false),
            is_free: prompt_price == Some(0.0) && completion_price == Some(0.0),
            is_favorite: false,
            is_default: false,
        }
    }
}

impl Model {
    /// Fallback cost estimate when OpenRouter does not report `usage.cost`.
    pub fn estimate_cost(&self, usage: &Usage) -> Option<f64> {
        Some(
            self.prompt_price? * usage.prompt_tokens as f64
                + self.completion_price? * usage.completion_tokens as f64,
        )
    }
}

/// `GET /key` payload. Only non-secret account metadata.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all(serialize = "camelCase"))]
pub struct KeyInfo {
    #[serde(default)]
    pub label: Option<String>,
    #[serde(default)]
    pub usage: Option<f64>,
    #[serde(default)]
    pub limit: Option<f64>,
    #[serde(default)]
    pub limit_remaining: Option<f64>,
    #[serde(default)]
    pub is_free_tier: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_calls: Option<Vec<ToolCall>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_call_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ToolCall {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub function: ToolCallFunction,
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ToolCallFunction {
    pub name: String,
    pub arguments: String,
}
#[derive(Debug, Clone, Deserialize)]
pub struct ToolCallDelta {
    pub index: usize,
    #[serde(default)]
    pub id: Option<String>,
    #[serde(rename = "type", default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub function: Option<ToolCallFunctionDelta>,
}
#[derive(Debug, Clone, Deserialize)]
pub struct ToolCallFunctionDelta {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub arguments: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ChatRequest<'a> {
    pub model: &'a str,
    pub messages: &'a [ChatMessage],
    #[serde(skip_serializing_if = "Option::is_none")]
    pub temperature: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_tokens: Option<u32>,
    pub stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tools: Option<&'a [crate::tools::registry::ToolDefinition]>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool_choice: Option<&'a str>,
}

#[derive(Debug, Clone, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all(serialize = "camelCase"))]
pub struct Usage {
    #[serde(default)]
    pub prompt_tokens: u64,
    #[serde(default)]
    pub completion_tokens: u64,
    #[serde(default)]
    pub total_tokens: u64,
    /// OpenRouter credits (1 credit = 1 USD).
    #[serde(default)]
    pub cost: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct ChatChunk {
    #[serde(default)]
    pub choices: Vec<ChunkChoice>,
    #[serde(default)]
    pub usage: Option<Usage>,
    #[serde(default)]
    pub error: Option<ApiError>,
}

#[derive(Debug, Deserialize)]
pub struct ChunkChoice {
    #[serde(default)]
    pub delta: Option<Delta>,
    #[serde(default)]
    pub finish_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct Delta {
    #[serde(default)]
    pub content: Option<String>,
    #[serde(default)]
    pub tool_calls: Option<Vec<ToolCallDelta>>,
}

/// `{ "error": { "code", "message", "metadata" } }` — used for HTTP errors and mid-stream errors.
#[derive(Debug, Deserialize)]
pub struct ApiError {
    #[serde(default)]
    pub code: Option<Value>,
    #[serde(default)]
    pub message: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ErrorBody {
    pub error: ApiError,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatOutcome {
    pub content: String,
    pub finish_reason: Option<String>,
    pub usage: Option<Usage>,
    pub cancelled: bool,
    #[serde(default)]
    pub tool_calls: Vec<ToolCall>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn converts_catalog_entry() {
        let api: ApiModel = serde_json::from_value(json!({
            "id": "acme/fast-1",
            "name": "Acme: Fast 1",
            "context_length": 128000,
            "pricing": { "prompt": "0.000001", "completion": "0.000002", "request": "0" },
            "architecture": { "input_modalities": ["text", "image"], "output_modalities": ["text"] },
            "top_provider": { "max_completion_tokens": 8192, "is_moderated": true },
            "supported_parameters": ["tools", "temperature"],
            "some_future_field": { "x": 1 }
        }))
        .unwrap();
        let m = Model::from(&api);
        assert_eq!(m.provider, "acme");
        assert_eq!(m.prompt_price, Some(0.000001));
        assert_eq!(m.input_modalities, vec!["text", "image"]);
        assert!(!m.is_free && m.is_moderated);
        let usage = Usage { prompt_tokens: 1000, completion_tokens: 500, ..Default::default() };
        assert!((m.estimate_cost(&usage).unwrap() - 0.002).abs() < 1e-12);
    }

    #[test]
    fn tolerates_sparse_entries_and_variable_pricing() {
        let api: ApiModel = serde_json::from_value(json!({
            "id": "openrouter/auto",
            "name": null,
            "pricing": { "prompt": "-1", "completion": "-1" },
            "supported_parameters": null
        }))
        .unwrap();
        let m = Model::from(&api);
        assert_eq!(m.name, "openrouter/auto");
        assert_eq!(m.prompt_price, None);
        assert!(!m.is_free);
        assert!(m.estimate_cost(&Usage::default()).is_none());
    }

    #[test]
    fn free_models_are_flagged() {
        let api: ApiModel =
            serde_json::from_value(json!({"id": "x/y:free", "pricing": {"prompt": "0", "completion": 0}})).unwrap();
        assert!(Model::from(&api).is_free);
    }
}
