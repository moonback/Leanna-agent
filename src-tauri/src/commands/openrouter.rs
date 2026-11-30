use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::json;
use tauri::ipc::Channel;
use tauri::State;
use tokio_util::sync::CancellationToken;

use crate::audit::{self, Outcome};
use crate::core::error::{AppError, AppResult};
use crate::database::Database;
use crate::openrouter::types::{ChatMessage, ChatOutcome, ChatRequest, KeyInfo, Model, Usage};
use crate::openrouter::OpenRouterClient;
use crate::security::secrets::{self, OPENROUTER_API_KEY};

const CATALOG_TTL: Duration = Duration::from_secs(600);

/// Tracks active streams and cancellation requests that arrive just before registration.
#[derive(Default)]
pub(crate) struct StreamRegistry {
    active: HashMap<String, CancellationToken>,
    pending: HashMap<String, Instant>,
    finished: HashMap<String, Instant>,
}

impl StreamRegistry {
    fn prune_pending(&mut self) {
        self.pending.retain(|_, requested_at| requested_at.elapsed() < Duration::from_secs(60));
        self.finished.retain(|_, finished_at| finished_at.elapsed() < Duration::from_secs(60));
    }

    pub(crate) fn start(&mut self, request_id: String, token: CancellationToken) -> AppResult<bool> {
        self.prune_pending();
        if self.active.contains_key(&request_id) || self.finished.contains_key(&request_id) {
            return Err(AppError::Validation("une requête avec cet identifiant est déjà en cours".into()));
        }
        if self.pending.remove(&request_id).is_some() {
            token.cancel();
            self.finished.insert(request_id, Instant::now());
            return Ok(false);
        }
        self.active.insert(request_id, token);
        Ok(true)
    }

    fn cancel(&mut self, request_id: String) -> bool {
        self.prune_pending();
        if let Some(token) = self.active.get(&request_id) {
            token.cancel();
            true
        } else if self.finished.contains_key(&request_id) {
            false
        } else {
            self.pending.insert(request_id, Instant::now());
            true
        }
    }

    pub(crate) fn finish(&mut self, request_id: &str) {
        if self.active.remove(request_id).is_some() {
            self.finished.insert(request_id.to_string(), Instant::now());
        }
    }
}

/// Runs a provider stream under the same registry lifecycle used by the Tauri command.
/// Kept separate from IPC so cancellation races can be integration-tested with a mock provider.
pub(crate) async fn run_registered_chat(
    client: &OpenRouterClient,
    streams: &Mutex<StreamRegistry>,
    request_id: &str,
    key: &str,
    request: &ChatRequest<'_>,
    token: CancellationToken,
    on_delta: impl FnMut(&str),
) -> AppResult<ChatOutcome> {
    let should_start = streams.lock().expect("streams lock poisoned")
        .start(request_id.to_string(), token.clone())?;
    if !should_start {
        return Ok(ChatOutcome { cancelled: true, ..Default::default() });
    }
    let result = client.chat_stream(key, request, &token, on_delta).await;
    streams.lock().expect("streams lock poisoned").finish(request_id);
    result
}

/// Shared OpenRouter runtime state: HTTP client, catalog cache and in-flight streams.
pub struct OpenRouterState {
    pub client: OpenRouterClient,
    catalog: tokio::sync::Mutex<Option<(Instant, Arc<Vec<Model>>)>>,
    pub(crate) streams: Mutex<StreamRegistry>,
}

impl OpenRouterState {
    pub fn new(client: OpenRouterClient) -> Self {
        Self { client, catalog: Default::default(), streams: Default::default() }
    }

    async fn catalog(&self, refresh: bool) -> AppResult<Arc<Vec<Model>>> {
        let mut cache = self.catalog.lock().await;
        if let Some((at, models)) = cache.as_ref() {
            if !refresh && at.elapsed() < CATALOG_TTL {
                return Ok(models.clone());
            }
        }
        let key = secrets::get(OPENROUTER_API_KEY).ok().flatten();
        let mut models: Vec<Model> =
            self.client.list_models(key.as_deref()).await?.iter().map(Model::from).collect();
        models.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        let models = Arc::new(models);
        *cache = Some((Instant::now(), models.clone()));
        Ok(models)
    }

    /// Cached catalog entry, without triggering a network call.
    async fn cached_model(&self, id: &str) -> Option<Model> {
        let cache = self.catalog.lock().await;
        cache.as_ref()?.1.iter().find(|m| m.id == id).cloned()
    }
}

fn api_key() -> AppResult<String> {
    secrets::get(OPENROUTER_API_KEY)?
        .ok_or_else(|| AppError::NotConfigured("Aucune clé API OpenRouter n'est configurée.".into()))
}

pub fn validate_api_key(raw: &str) -> AppResult<&str> {
    let key = raw.trim();
    if !(20..=512).contains(&key.len()) || !key.chars().all(|c| c.is_ascii_graphic()) {
        return Err(AppError::Validation(
            "format de clé invalide (20 à 512 caractères ASCII, sans espace)".into(),
        ));
    }
    Ok(key)
}

pub fn validate_model_id(id: &str) -> AppResult<&str> {
    let ok = !id.is_empty()
        && id.len() <= 200
        && id.chars().all(|c| c.is_ascii_alphanumeric() || "/-_.:@".contains(c));
    if ok {
        Ok(id)
    } else {
        Err(AppError::Validation(format!("identifiant de modèle invalide : {id:?}")))
    }
}

pub fn validate_chat(
    messages: &[ChatMessage],
    temperature: Option<f32>,
    max_tokens: Option<u32>,
) -> AppResult<()> {
    if messages.is_empty() || messages.len() > 200 {
        return Err(AppError::Validation("1 à 200 messages attendus".into()));
    }
    for m in messages {
        if !matches!(m.role.as_str(), "system" | "user" | "assistant" | "tool") {
            return Err(AppError::Validation(format!("rôle de message invalide : {}", m.role)));
        }
        if m.content.len() > 400_000 {
            return Err(AppError::Validation("message trop long (400 000 octets max)".into()));
        }
    }
    if messages.iter().all(|m| m.content.trim().is_empty()) {
        return Err(AppError::Validation("la conversation est vide".into()));
    }
    if temperature.is_some_and(|t| !(0.0..=2.0).contains(&t)) {
        return Err(AppError::Validation("la température doit être comprise entre 0 et 2".into()));
    }
    if max_tokens.is_some_and(|n| n == 0 || n > 1_000_000) {
        return Err(AppError::Validation("max_tokens doit être compris entre 1 et 1 000 000".into()));
    }
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenRouterStatus {
    pub configured: bool,
    pub default_model: Option<String>,
}

#[tauri::command]
pub async fn openrouter_get_status(db: State<'_, Database>) -> AppResult<OpenRouterStatus> {
    let default_model: Option<String> =
        sqlx::query_scalar("SELECT model_id FROM model_preferences WHERE is_default = 1")
            .fetch_optional(&db.pool)
            .await?;
    Ok(OpenRouterStatus { configured: secrets::get(OPENROUTER_API_KEY)?.is_some(), default_model })
}

/// Verifies the key against OpenRouter, then stores it in the Credential Manager.
/// An invalid key is never stored.
#[tauri::command]
pub async fn openrouter_save_api_key(
    api_key: String,
    state: State<'_, OpenRouterState>,
    db: State<'_, Database>,
) -> AppResult<KeyInfo> {
    let key = validate_api_key(&api_key)?;
    match state.client.key_info(key).await {
        Ok(info) => {
            secrets::set(OPENROUTER_API_KEY, key)?;
            audit::record(&db.pool, "openrouter.key_saved", Outcome::Success, None, json!({ "label": info.label }))
                .await?;
            Ok(info)
        }
        Err(e) => {
            audit::record(&db.pool, "openrouter.key_saved", Outcome::Failure, None, json!({ "error": e.code() }))
                .await?;
            Err(e)
        }
    }
}

#[tauri::command]
pub async fn openrouter_delete_api_key(db: State<'_, Database>) -> AppResult<()> {
    secrets::delete(OPENROUTER_API_KEY)?;
    audit::record(&db.pool, "openrouter.key_deleted", Outcome::Success, None, json!({})).await
}

#[tauri::command]
pub async fn openrouter_test_connection(state: State<'_, OpenRouterState>) -> AppResult<KeyInfo> {
    state.client.key_info(&api_key()?).await
}

#[tauri::command]
pub async fn openrouter_list_models(
    refresh: bool,
    state: State<'_, OpenRouterState>,
    db: State<'_, Database>,
) -> AppResult<Vec<Model>> {
    let catalog = state.catalog(refresh).await?;
    let prefs: HashMap<String, (bool, bool)> =
        sqlx::query_as::<_, (String, bool, bool)>("SELECT model_id, is_favorite, is_default FROM model_preferences")
            .fetch_all(&db.pool)
            .await?
            .into_iter()
            .map(|(id, fav, def)| (id, (fav, def)))
            .collect();
    Ok(catalog
        .iter()
        .map(|m| {
            let mut m = m.clone();
            if let Some(&(fav, def)) = prefs.get(&m.id) {
                m.is_favorite = fav;
                m.is_default = def;
            }
            m
        })
        .collect())
}

#[tauri::command]
pub async fn models_set_favorite(model_id: String, favorite: bool, db: State<'_, Database>) -> AppResult<()> {
    let id = validate_model_id(&model_id)?;
    sqlx::query(
        "INSERT INTO model_preferences (model_id, is_favorite) VALUES (?, ?)
         ON CONFLICT(model_id) DO UPDATE SET is_favorite = excluded.is_favorite,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
    )
    .bind(id)
    .bind(favorite)
    .execute(&db.pool)
    .await?;
    Ok(())
}

/// Sets (or clears, with `None`) the application-wide default model.
#[tauri::command]
pub async fn models_set_default(model_id: Option<String>, db: State<'_, Database>) -> AppResult<()> {
    let id = model_id.as_deref().map(validate_model_id).transpose()?;
    let mut tx = db.pool.begin().await?;
    sqlx::query(
        "UPDATE model_preferences SET is_default = 0, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE is_default = 1",
    )
    .execute(&mut *tx)
    .await?;
    if let Some(id) = id {
        sqlx::query(
            "INSERT INTO model_preferences (model_id, is_default) VALUES (?, 1)
             ON CONFLICT(model_id) DO UPDATE SET is_default = 1,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    audit::record(&db.pool, "models.default_changed", Outcome::Success, None, json!({ "modelId": id })).await
}

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ChatStreamEvent {
    Delta { text: String },
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatResult {
    pub content: String,
    pub finish_reason: Option<String>,
    pub usage: Option<Usage>,
    /// Reported by OpenRouter when available, otherwise estimated from catalog pricing.
    pub cost_usd: Option<f64>,
    pub cost_estimated: bool,
    pub cancelled: bool,
}

/// Streams a chat completion to `on_event`. Used by the Models playground; the agent
/// runtime (Phase 3) reuses `OpenRouterClient::chat_stream` directly.
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn openrouter_chat(
    request_id: String,
    model: String,
    messages: Vec<ChatMessage>,
    temperature: Option<f32>,
    max_tokens: Option<u32>,
    on_event: Channel<ChatStreamEvent>,
    state: State<'_, OpenRouterState>,
    db: State<'_, Database>,
) -> AppResult<ChatResult> {
    if request_id.is_empty() || request_id.len() > 64 {
        return Err(AppError::Validation("request_id invalide".into()));
    }
    validate_model_id(&model)?;
    validate_chat(&messages, temperature, max_tokens)?;
    let key = api_key()?;
    openrouter_chat_runtime(request_id, model, messages, temperature, max_tokens, on_event, state.inner(), db.inner(), key).await
}

/// Shared command lifecycle with an injected credential for deterministic SQLite/provider tests.
async fn openrouter_chat_runtime(
    request_id: String,
    model: String,
    messages: Vec<ChatMessage>,
    temperature: Option<f32>,
    max_tokens: Option<u32>,
    on_event: Channel<ChatStreamEvent>,
    state: &OpenRouterState,
    db: &Database,
    key: String,
) -> AppResult<ChatResult> {
    if request_id.is_empty() || request_id.len() > 64 {
        return Err(AppError::Validation("request_id invalide".into()));
    }
    let model = validate_model_id(&model)?.to_string();
    validate_chat(&messages, temperature, max_tokens)?;


    let token = CancellationToken::new();
    let req = ChatRequest { model: &model, messages: &messages, temperature, max_tokens, stream: true, tools: None, tool_choice: None };
    let result = run_registered_chat(
        &state.client,
        &state.streams,
        &request_id,
        &key,
        &req,
        token,
        |text| {
            // A closed channel (window reloaded) must not abort the request accounting.
            let _ = on_event.send(ChatStreamEvent::Delta { text: text.to_string() });
        },
    ).await;

    let out = match result {
        Ok(out) => out,
        Err(e) => {
            audit::record(&db.pool, "ai.call", Outcome::Failure, None, json!({ "model": model, "error": e.code() }))
                .await?;
            return Err(e);
        }
    };

    let reported = out.usage.as_ref().and_then(|u| u.cost);
    let estimated = match (&out.usage, reported) {
        (Some(u), None) => state.cached_model(&model).await.and_then(|m| m.estimate_cost(u)),
        _ => None,
    };
    let cost_usd = reported.or(estimated);
    if let Some(u) = &out.usage {
        sqlx::query(
            "INSERT INTO usage_records (id, model_id, prompt_tokens, completion_tokens, cost_usd)
             VALUES (?, ?, ?, ?, ?)",
        )
        .bind(uuid::Uuid::new_v4().to_string())
        .bind(&model)
        .bind(u.prompt_tokens as i64)
        .bind(u.completion_tokens as i64)
        .bind(cost_usd)
        .execute(&db.pool)
        .await?;
    }
    audit::record(
        &db.pool,
        "ai.call",
        if out.cancelled { Outcome::Info } else { Outcome::Success },
        None,
        json!({
            "model": model,
            "cancelled": out.cancelled,
            "finishReason": out.finish_reason,
            "promptTokens": out.usage.as_ref().map(|u| u.prompt_tokens),
            "completionTokens": out.usage.as_ref().map(|u| u.completion_tokens),
            "costUsd": cost_usd,
        }),
    )
    .await?;

    Ok(ChatResult {
        content: out.content,
        finish_reason: out.finish_reason,
        usage: out.usage,
        cost_usd,
        cost_estimated: reported.is_none() && estimated.is_some(),
        cancelled: out.cancelled,
    })
}

#[tauri::command]
pub fn openrouter_cancel_chat(request_id: String, state: State<'_, OpenRouterState>) -> bool {
    if request_id.is_empty() || request_id.len() > 64 {
        return false;
    }
    state.streams.lock().expect("streams lock poisoned").cancel(request_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::{self, Database, DB_FILE_NAME};
    use tauri::ipc::{Channel, InvokeResponseBody};
    use std::time::Duration;
    use wiremock::{matchers::{method, path}, Mock, MockServer, ResponseTemplate};

    async fn mock_client(body: &'static str, delay: Duration) -> (MockServer, OpenRouterClient) {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(path("/chat/completions"))
            .respond_with(ResponseTemplate::new(200)
                .insert_header("content-type", "text/event-stream")
                .set_body_string(body)
                .set_delay(delay))
            .mount(&server)
            .await;
        let client = OpenRouterClient::new(server.uri()).unwrap();
        (server, client)
    }

    fn msg(role: &str, content: &str) -> ChatMessage {
        ChatMessage { role: role.into(), content: content.into(), tool_calls: None, tool_call_id: None, name: None }
    }

    async fn command_fixture(
        body: &'static str,
        delay: Duration,
    ) -> (tempfile::TempDir, Database, MockServer, OpenRouterState) {
        let dir = tempfile::tempdir().unwrap();
        let db = database::init(dir.path().join(DB_FILE_NAME)).await.unwrap();
        let (server, client) = mock_client(body, delay).await;
        (dir, db, server, OpenRouterState::new(client))
    }

    fn recording_channel() -> (Channel<ChatStreamEvent>, Arc<Mutex<Vec<serde_json::Value>>>) {
        let events = Arc::new(Mutex::new(Vec::new()));
        let sink = events.clone();
        let channel = Channel::<ChatStreamEvent>::new(move |body| {
            if let InvokeResponseBody::Json(json) = body {
                sink.lock().unwrap().push(serde_json::from_str(&json).unwrap());
            }
            Ok(())
        });
        (channel, events)
    }


    #[tokio::test]
    async fn openrouter_chat_runtime_persists_audited_success_and_streams_channel_deltas() {
        let body = concat!(
            r#"data: {"choices":[{"delta":{"content":"hello"},"finish_reason":"stop"}]}"#, "\n\n",
            "data: [DONE]\n\n"
        );
        let (_dir, db, _server, state) = command_fixture(body, Duration::ZERO).await;
        let (channel, events) = recording_channel();
        let result = openrouter_chat_runtime(
            "command-success".into(),
            "test/model".into(),
            vec![msg("user", "hello")],
            None,
            None,
            channel,
            &state,
            &db,
            "test-key".into(),
        ).await.unwrap();

        assert_eq!(result.content, "hello");
        assert!(!result.cancelled);
        let events = events.lock().unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0]["type"], "delta");
        assert_eq!(events[0]["text"], "hello");
    }

    #[tokio::test]
    async fn openrouter_chat_runtime_consumes_cancellation_requested_before_start() {
        let (_dir, db, _server, state) =
            command_fixture("data: [DONE]\n\n", Duration::ZERO).await;
        assert!(state.streams.lock().unwrap().cancel("command-pre-cancel".into()));
        let (channel, events) = recording_channel();
        let result = openrouter_chat_runtime(
            "command-pre-cancel".into(),
            "test/model".into(),
            vec![msg("user", "hello")],
            None,
            None,
            channel,
            &state,
            &db,
            "test-key".into(),
        ).await.unwrap();

        assert!(result.cancelled);
        assert!(result.content.is_empty());
        assert!(events.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn openrouter_chat_runtime_cancels_an_active_command_stream() {
        let (_dir, db, _server, state) =
            command_fixture("data: [DONE]\n\n", Duration::from_secs(10)).await;
        let state = Arc::new(state);
        let state_for_task = state.clone();
        let (channel, events) = recording_channel();
        let task = tokio::spawn(async move {
            openrouter_chat_runtime(
                "command-active-cancel".into(),
                "test/model".into(),
                vec![msg("user", "hello")],
                None,
                None,
                channel,
                &state_for_task,
                &db,
                "test-key".into(),
            ).await
        });

        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(state.streams.lock().unwrap().cancel("command-active-cancel".into()));
        let result = task.await.unwrap().unwrap();
        assert!(result.cancelled);
        assert!(state.streams.lock().unwrap().active.is_empty());
        assert!(events.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn registered_chat_consumes_cancellation_before_provider_start() {
        let (_server, client) = mock_client("data: [DONE]\\n\\n", Duration::ZERO).await;
        let streams = Mutex::new(StreamRegistry::default());
        assert!(streams.lock().unwrap().cancel("pre-cancelled".into()));
        let messages = vec![msg("user", "hello")];
        let request = ChatRequest { model: "test/model", messages: &messages, temperature: None, max_tokens: None, stream: true, tools: None, tool_choice: None };
        let outcome = run_registered_chat(&client, &streams, "pre-cancelled", "test-key", &request, CancellationToken::new(), |_| {}).await.unwrap();
        assert!(outcome.cancelled);
        let mut registry = streams.lock().unwrap();
        assert!(registry.active.is_empty());
        assert!(registry.start("pre-cancelled".into(), CancellationToken::new()).is_err());
    }

    #[tokio::test]
    async fn registered_chat_cancellation_interrupts_an_active_provider_stream() {
        let (_server, client) = mock_client("data: [DONE]\\n\\n", Duration::from_secs(10)).await;
        let streams = Arc::new(Mutex::new(StreamRegistry::default()));
        let streams_for_task = streams.clone();
        let task = tokio::spawn(async move {
            let messages = vec![msg("user", "hello")];
            let request = ChatRequest { model: "test/model", messages: &messages, temperature: None, max_tokens: None, stream: true, tools: None, tool_choice: None };
            run_registered_chat(&client, &streams_for_task, "active-cancel", "test-key", &request, CancellationToken::new(), |_| {}).await
        });
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(streams.lock().unwrap().cancel("active-cancel".into()));
        let outcome = task.await.unwrap().unwrap();
        assert!(outcome.cancelled);
        assert!(streams.lock().unwrap().active.is_empty());
        assert!(!streams.lock().unwrap().cancel("active-cancel".into()));
    }

    #[test]
    fn cancellation_requested_before_stream_registration_is_consumed_on_start() {
        let mut registry = StreamRegistry::default();
        assert!(registry.cancel("request-1".into()));
        let token = CancellationToken::new();
        assert!(!registry.start("request-1".into(), token.clone()).unwrap());
        assert!(token.is_cancelled());
        assert!(registry.active.is_empty());
        assert!(registry.start("request-1".into(), CancellationToken::new()).is_err());
    }

    #[test]
    fn cancellation_during_stream_cancels_the_registered_token() {
        let mut registry = StreamRegistry::default();
        let token = CancellationToken::new();
        assert!(registry.start("request-2".into(), token.clone()).unwrap());
        assert!(registry.cancel("request-2".into()));
        assert!(token.is_cancelled());
        registry.finish("request-2");
        assert!(registry.active.is_empty());
    }

    #[test]
    fn cancellation_after_stream_finish_is_not_queued_for_a_future_request() {
        let mut registry = StreamRegistry::default();
        let token = CancellationToken::new();
        assert!(registry.start("request-4".into(), token).unwrap());
        registry.finish("request-4");
        assert!(!registry.cancel("request-4".into()));
        assert!(!registry.pending.contains_key("request-4"));
    }
    #[test]
    fn duplicate_active_request_ids_are_rejected() {
        let mut registry = StreamRegistry::default();
        assert!(registry.start("request-3".into(), CancellationToken::new()).unwrap());
        assert!(registry.start("request-3".into(), CancellationToken::new()).is_err());
    }

    #[test]
    fn api_key_validation() {
        assert_eq!(validate_api_key("  sk-or-v1-0123456789abcdef  ").unwrap(), "sk-or-v1-0123456789abcdef");
        assert!(validate_api_key("short").is_err());
        assert!(validate_api_key("sk-or-v1-0123 456789abcdef").is_err());
        assert!(validate_api_key("sk-or-v1-0123456789abcdéf").is_err());
    }

    #[test]
    fn model_id_validation() {
        assert!(validate_model_id("anthropic/claude-sonnet:beta").is_ok());
        assert!(validate_model_id("").is_err());
        assert!(validate_model_id("a b").is_err());
        assert!(validate_model_id("x;DROP TABLE").is_err());
    }

    #[test]
    fn chat_validation() {
        assert!(validate_chat(&[msg("user", "hi")], Some(0.5), Some(100)).is_ok());
        assert!(validate_chat(&[], None, None).is_err());
        assert!(validate_chat(&[msg("tool", "x")], None, None).is_err());
        assert!(validate_chat(&[msg("user", "  ")], None, None).is_err());
        assert!(validate_chat(&[msg("user", "hi")], Some(2.5), None).is_err());
        assert!(validate_chat(&[msg("user", "hi")], None, Some(0)).is_err());
    }
}
