use std::time::Duration;

use futures_util::StreamExt;
use reqwest::header::RETRY_AFTER;
use reqwest::{Client, Method, RequestBuilder, Response};
use serde::de::DeserializeOwned;
use tokio_util::sync::CancellationToken;

use super::sse::SseDecoder;
use super::types::{ApiModel, ChatChunk, ChatOutcome, ChatRequest, DataEnvelope, ErrorBody, KeyInfo};
use crate::core::error::{AppError, AppResult, ProviderErrorKind as Kind};

pub const DEFAULT_BASE_URL: &str = "https://openrouter.ai/api/v1";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const FIRST_BYTE_TIMEOUT: Duration = Duration::from_secs(60);
const IDLE_TIMEOUT: Duration = Duration::from_secs(90);
const MAX_DETAIL_CHARS: usize = 300;

pub struct OpenRouterClient {
    http: Client,
    base_url: String,
}

impl OpenRouterClient {
    pub fn new(base_url: impl Into<String>) -> AppResult<Self> {
        let http = Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .user_agent(concat!("Leanna/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(transport_error)?;
        Ok(Self { http, base_url: base_url.into().trim_end_matches('/').to_string() })
    }

    fn request(&self, method: Method, path: &str, key: Option<&str>) -> RequestBuilder {
        let rb = self
            .http
            .request(method, format!("{}{}", self.base_url, path))
            .header("X-OpenRouter-Title", "Leanna");
        match key {
            Some(k) => rb.bearer_auth(k),
            None => rb,
        }
    }

    async fn send_json<T: DeserializeOwned>(rb: RequestBuilder) -> AppResult<T> {
        let resp = rb.timeout(REQUEST_TIMEOUT).send().await.map_err(transport_error)?;
        let bytes = check_status(resp).await?.bytes().await.map_err(transport_error)?;
        serde_json::from_slice(&bytes).map_err(|e| {
            AppError::provider(Kind::InvalidResponse, format!("Réponse OpenRouter illisible : {e}"))
        })
    }

    /// Validates a key and returns its non-secret account metadata (`GET /key`).
    pub async fn key_info(&self, key: &str) -> AppResult<KeyInfo> {
        let env: DataEnvelope<KeyInfo> =
            Self::send_json(self.request(Method::GET, "/key", Some(key))).await?;
        Ok(env.data)
    }

    /// Full model catalog (`GET /models`). Public endpoint, key optional.
    pub async fn list_models(&self, key: Option<&str>) -> AppResult<Vec<ApiModel>> {
        let env: DataEnvelope<Vec<ApiModel>> =
            Self::send_json(self.request(Method::GET, "/models", key)).await?;
        Ok(env.data)
    }

    /// Streams a chat completion. `on_delta` receives each text fragment.
    /// Cancelling returns `Ok` with `cancelled = true` and the partial content;
    /// dropping the connection is how OpenRouter cancels upstream generation.
    pub async fn chat_stream(
        &self,
        key: &str,
        req: &ChatRequest<'_>,
        cancel: &CancellationToken,
        mut on_delta: impl FnMut(&str),
    ) -> AppResult<ChatOutcome> {
        let mut out = ChatOutcome::default();
        let send = self.request(Method::POST, "/chat/completions", Some(key)).json(req).send();
        let resp = tokio::select! {
            _ = cancel.cancelled() => {
                out.cancelled = true;
                return Ok(out);
            }
            r = tokio::time::timeout(FIRST_BYTE_TIMEOUT, send) => r
                .map_err(|_| AppError::provider(Kind::Timeout, "OpenRouter n'a pas répondu dans les 60 s."))?
                .map_err(transport_error)?,
        };
        let mut stream = check_status(resp).await?.bytes_stream();
        let mut decoder = SseDecoder::default();
        loop {
            let next = tokio::select! {
                _ = cancel.cancelled() => {
                    out.cancelled = true;
                    return Ok(out);
                }
                n = tokio::time::timeout(IDLE_TIMEOUT, stream.next()) => n.map_err(|_| {
                    AppError::provider(Kind::Timeout, "Aucune donnée reçue d'OpenRouter depuis 90 s.")
                })?,
            };
            let events = match next {
                Some(Ok(bytes)) => decoder.feed(&bytes),
                Some(Err(e)) => {
                    return Err(AppError::provider(
                        Kind::StreamInterrupted,
                        format!("Flux interrompu : {}", e.without_url()),
                    ))
                }
                None => {
                    if let Some(tail) = decoder.finish() {
                        if apply_event(&tail, &mut out, &mut on_delta)? {
                            return Ok(out);
                        }
                    }
                    return if out.finish_reason.is_some() {
                        Ok(out)
                    } else {
                        Err(AppError::provider(
                            Kind::StreamInterrupted,
                            "Le flux s'est terminé avant la fin de la réponse.",
                        ))
                    };
                }
            };
            for event in events {
                // A delta callback may synchronously request cancellation. Check between
                // decoded SSE events as one network chunk can contain several events.
                if cancel.is_cancelled() {
                    out.cancelled = true;
                    return Ok(out);
                }
                if apply_event(&event, &mut out, &mut on_delta)? {
                    return Ok(out);
                }
            }
        }
    }
}

/// Applies one SSE `data` payload. Returns `true` on `[DONE]`.
pub fn apply_event(data: &str, out: &mut ChatOutcome, on_delta: &mut impl FnMut(&str)) -> AppResult<bool> {
    if data.trim() == "[DONE]" {
        if out.tool_calls.iter().any(|c|c.id.is_empty()||c.function.name.is_empty()||c.kind!="function") {
            return Err(AppError::provider(Kind::InvalidResponse, "Appel d'outil incomplet ou invalide."));
        }
        return Ok(true);
    }
    let chunk: ChatChunk = serde_json::from_str(data).map_err(|e| {
        AppError::provider(Kind::InvalidResponse, format!("Fragment de flux invalide : {e}"))
    })?;
    if let Some(err) = chunk.error {
        let status = err.code.as_ref().and_then(|c| c.as_u64()).unwrap_or(502) as u16;
        return Err(status_error(status, err.message.as_deref().unwrap_or(""), None));
    }
    for choice in chunk.choices {
        if let Some(delta) = choice.delta {
            if let Some(text) = delta.content.filter(|t| !t.is_empty()) {
                out.content.push_str(&text);
                on_delta(&text);
            }
            for part in delta.tool_calls.unwrap_or_default() {
                if part.index >= 16 {
                    return Err(AppError::provider(Kind::InvalidResponse, "Trop d'appels d'outils dans une réponse."));
                }
                if out.tool_calls.len() <= part.index {
                    out.tool_calls.resize_with(part.index + 1, || super::types::ToolCall {
                        id: String::new(), kind: "function".into(),
                        function: super::types::ToolCallFunction { name: String::new(), arguments: String::new() },
                    });
                }
                let call = &mut out.tool_calls[part.index];
                if let Some(id) = part.id { call.id.push_str(&id); }
                if let Some(kind) = part.kind { call.kind = kind; }
                if let Some(function) = part.function {
                    if let Some(name) = function.name { call.function.name.push_str(&name); }
                    if let Some(arguments) = function.arguments { call.function.arguments.push_str(&arguments); }
                }
                if call.id.len()>128 || call.function.name.len()>128 || call.function.arguments.len()>65536 {
                    return Err(AppError::provider(Kind::InvalidResponse, "Appel d'outil trop volumineux."));
                }
            }
        }
        if choice.finish_reason.is_some() { out.finish_reason = choice.finish_reason; }
    }
    if chunk.usage.is_some() {
        out.usage = chunk.usage;
    }
    if out.finish_reason.as_deref()==Some("tool_calls") && (out.tool_calls.is_empty() || out.tool_calls.iter().any(|c|c.id.is_empty()||c.function.name.is_empty()||c.kind!="function")) {
        return Err(AppError::provider(Kind::InvalidResponse, "Appel d'outil incomplet ou invalide."));
    }
    Ok(false)
}

fn transport_error(e: reqwest::Error) -> AppError {
    let e = e.without_url();
    if e.is_timeout() {
        AppError::provider(Kind::Timeout, "Délai dépassé en contactant OpenRouter.")
    } else if e.is_connect() {
        AppError::provider(
            Kind::Network,
            "Impossible de joindre OpenRouter : vérifiez votre connexion Internet.",
        )
    } else {
        AppError::provider(Kind::Network, format!("Erreur réseau : {e}"))
    }
}

async fn check_status(resp: Response) -> AppResult<Response> {
    let status = resp.status();
    if status.is_success() {
        return Ok(resp);
    }
    let retry_after = resp
        .headers()
        .get(RETRY_AFTER)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<u64>().ok());
    let body = resp.text().await.unwrap_or_default();
    let detail = serde_json::from_str::<ErrorBody>(&body)
        .ok()
        .and_then(|b| b.error.message)
        .unwrap_or_default();
    Err(status_error(status.as_u16(), &detail, retry_after))
}

/// Maps an HTTP (or mid-stream) status to a user-facing French message.
pub fn status_error(status: u16, detail: &str, retry_after: Option<u64>) -> AppError {
    let (kind, base) = match status {
        400 => (Kind::BadRequest, "Requête refusée par OpenRouter (paramètres invalides)."),
        401 => (Kind::Unauthorized, "Clé API OpenRouter invalide ou révoquée."),
        402 => (Kind::PaymentRequired, "Crédits OpenRouter insuffisants."),
        403 => (Kind::Forbidden, "Requête interdite par OpenRouter (modération ou limite de budget)."),
        408 => (Kind::Timeout, "OpenRouter a interrompu la requête (délai dépassé)."),
        429 => (Kind::RateLimited, "Limite de requêtes OpenRouter atteinte."),
        500..=599 => (Kind::Upstream, "Le fournisseur du modèle est indisponible ou a renvoyé une erreur."),
        _ => (Kind::InvalidResponse, "Réponse inattendue d'OpenRouter."),
    };
    let mut msg = format!("{base} (HTTP {status})");
    if let Some(s) = retry_after {
        msg.push_str(&format!(" Réessayez dans {s} s."));
    }
    let detail: String = detail.chars().take(MAX_DETAIL_CHARS).collect();
    if !detail.trim().is_empty() {
        msg.push_str(&format!(" Détail : {}", detail.trim()));
    }
    AppError::provider(kind, msg)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::openrouter::types::ChatMessage;
    use wiremock::matchers::{header, method, path};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    const KEY: &str = "sk-or-v1-test";

    async fn server() -> (MockServer, OpenRouterClient) {
        let s = MockServer::start().await;
        let c = OpenRouterClient::new(s.uri()).unwrap();
        (s, c)
    }

    fn msgs() -> Vec<ChatMessage> {
        vec![ChatMessage { role: "user".into(), content: "hi".into(), tool_calls: None, tool_call_id: None, name: None }]
    }

    fn req(m: &[ChatMessage]) -> ChatRequest<'_> {
        ChatRequest { model: "acme/m", messages: m, temperature: Some(0.2), max_tokens: None, stream: true, tools: None, tool_choice: None }
    }

    fn sse(body: &str) -> ResponseTemplate {
        ResponseTemplate::new(200).set_body_raw(body.as_bytes().to_vec(), "text/event-stream")
    }

    fn code(e: &AppError) -> &'static str {
        e.code()
    }

    #[tokio::test]
    async fn lists_models() {
        let (s, c) = server().await;
        Mock::given(method("GET"))
            .and(path("/models"))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "data": [{ "id": "a/b", "name": "B" }, { "id": "c/d" }]
            })))
            .mount(&s)
            .await;
        let models = c.list_models(None).await.unwrap();
        assert_eq!(models.len(), 2);
        assert_eq!(models[1].id, "c/d");
    }

    #[tokio::test]
    async fn key_info_sends_bearer_and_parses() {
        let (s, c) = server().await;
        Mock::given(method("GET"))
            .and(path("/key"))
            .and(header("authorization", format!("Bearer {KEY}").as_str()))
            .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
                "data": { "label": "sk-or-v1-abc...xyz", "usage": 1.5, "limit": null, "is_free_tier": false }
            })))
            .mount(&s)
            .await;
        let info = c.key_info(KEY).await.unwrap();
        assert_eq!(info.usage, Some(1.5));
        assert_eq!(info.limit, None);
    }

    #[tokio::test]
    async fn maps_http_errors() {
        let (s, c) = server().await;
        for (status, expected) in [
            (401, "provider_unauthorized"),
            (402, "provider_payment_required"),
            (500, "provider_upstream"),
        ] {
            s.reset().await;
            Mock::given(method("GET"))
                .and(path("/key"))
                .respond_with(ResponseTemplate::new(status).set_body_json(serde_json::json!({
                    "error": { "code": status, "message": "upstream says no" }
                })))
                .mount(&s)
                .await;
            let err = c.key_info(KEY).await.unwrap_err();
            assert_eq!(code(&err), expected);
            assert!(err.to_string().contains("upstream says no"));
            assert!(!err.to_string().contains(KEY), "secret leaked into error");
        }
    }

    #[tokio::test]
    async fn rate_limit_reports_retry_after() {
        let (s, c) = server().await;
        Mock::given(method("GET"))
            .and(path("/models"))
            .respond_with(ResponseTemplate::new(429).insert_header("Retry-After", "12"))
            .mount(&s)
            .await;
        let err = c.list_models(None).await.unwrap_err();
        assert_eq!(code(&err), "provider_rate_limited");
        assert!(err.to_string().contains("12 s"));
    }

    #[tokio::test]
    async fn invalid_json_is_reported() {
        let (s, c) = server().await;
        Mock::given(method("GET"))
            .and(path("/models"))
            .respond_with(ResponseTemplate::new(200).set_body_string("<html>oops</html>"))
            .mount(&s)
            .await;
        assert_eq!(code(&c.list_models(None).await.unwrap_err()), "provider_invalid_response");
    }

    #[tokio::test]
    async fn network_failure_is_reported() {
        let c = OpenRouterClient::new("http://127.0.0.1:9").unwrap();
        assert_eq!(code(&c.list_models(None).await.unwrap_err()), "provider_network");
    }

    #[tokio::test]
    async fn streams_content_and_usage() {
        let (s, c) = server().await;
        let body = concat!(
            ": OPENROUTER PROCESSING\n\n",
            "data: {\"choices\":[{\"delta\":{\"role\":\"assistant\",\"content\":\"Bon\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"jour\"},\"finish_reason\":null}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"\"},\"finish_reason\":\"stop\"}]}\n\n",
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}],\"usage\":{\"prompt_tokens\":5,\"completion_tokens\":2,\"total_tokens\":7,\"cost\":0.0001}}\n\n",
            "data: [DONE]\n\n",
        );
        Mock::given(method("POST")).and(path("/chat/completions")).respond_with(sse(body)).mount(&s).await;
        let m = msgs();
        let mut deltas = Vec::new();
        let out = c
            .chat_stream(KEY, &req(&m), &CancellationToken::new(), |d| deltas.push(d.to_string()))
            .await
            .unwrap();
        assert_eq!(deltas, vec!["Bon", "jour"]);
        assert_eq!(out.content, "Bonjour");
        assert_eq!(out.finish_reason.as_deref(), Some("stop"));
        let u = out.usage.unwrap();
        assert_eq!((u.prompt_tokens, u.completion_tokens, u.cost), (5, 2, Some(0.0001)));
        assert!(!out.cancelled);
    }

    #[test]
    fn accumulates_streamed_tool_call_fragments() {
        let mut out=ChatOutcome::default();
        let first=serde_json::json!({"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"calculator","arguments":"{\"expression\":"}}]}}]}).to_string();
        let second=serde_json::json!({"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\"1+2\"}"}}]},"finish_reason":"tool_calls"}]}).to_string();
        apply_event(&first,&mut out,&mut |_|{}).unwrap();
        apply_event(&second,&mut out,&mut |_|{}).unwrap();
        assert_eq!(out.tool_calls.len(),1);
        assert_eq!(out.tool_calls[0].id,"call_1");
        assert_eq!(out.tool_calls[0].function.name,"calculator");
        assert_eq!(out.tool_calls[0].function.arguments,r#"{"expression":"1+2"}"#);
        assert_eq!(out.finish_reason.as_deref(),Some("tool_calls"));
    }

    #[tokio::test]
    async fn mid_stream_error_is_raised() {
        let (s, c) = server().await;
        let body = concat!(
            "data: {\"choices\":[{\"delta\":{\"content\":\"par\"}}]}\n\n",
            "data: {\"error\":{\"code\":502,\"message\":\"provider crashed\"},\"choices\":[{\"delta\":{\"content\":\"\"},\"finish_reason\":\"error\"}]}\n\n",
        );
        Mock::given(method("POST")).and(path("/chat/completions")).respond_with(sse(body)).mount(&s).await;
        let m = msgs();
        let err = c.chat_stream(KEY, &req(&m), &CancellationToken::new(), |_| {}).await.unwrap_err();
        assert_eq!(code(&err), "provider_upstream");
        assert!(err.to_string().contains("provider crashed"));
    }

    #[tokio::test]
    async fn truncated_stream_is_an_error() {
        let (s, c) = server().await;
        let body = "data: {\"choices\":[{\"delta\":{\"content\":\"half\"}}]}\n\n";
        Mock::given(method("POST")).and(path("/chat/completions")).respond_with(sse(body)).mount(&s).await;
        let m = msgs();
        let err = c.chat_stream(KEY, &req(&m), &CancellationToken::new(), |_| {}).await.unwrap_err();
        assert_eq!(code(&err), "provider_stream_interrupted");
    }

    #[tokio::test]
    async fn cancellation_stops_the_request() {
        let (s, c) = server().await;
        Mock::given(method("POST"))
            .and(path("/chat/completions"))
            .respond_with(sse("data: [DONE]\n\n").set_delay(Duration::from_secs(30)))
            .mount(&s)
            .await;
        let m = msgs();
        let token = CancellationToken::new();
        let t2 = token.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(100)).await;
            t2.cancel();
        });
        let started = std::time::Instant::now();
        let out = c.chat_stream(KEY, &req(&m), &token, |_| {}).await.unwrap();
        assert!(out.cancelled);
        assert!(started.elapsed() < Duration::from_secs(5));
    }
}
