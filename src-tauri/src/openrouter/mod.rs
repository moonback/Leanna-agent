//! OpenRouter provider (the only AI provider of the MVP). All network calls happen here,
//! in Rust: the WebView's CSP forbids it from reaching the Internet.

pub mod client;
pub mod sse;
pub mod types;

pub use client::OpenRouterClient;
