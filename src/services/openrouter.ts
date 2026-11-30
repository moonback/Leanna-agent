import { Channel } from "@tauri-apps/api/core";

import { call } from "@/services/ipc";
import type {
  ChatMessage,
  ChatResult,
  ChatStreamEvent,
  KeyInfo,
  Model,
  OpenRouterStatus,
  UsageSummary,
} from "@/types/openrouter";

export const openrouter = {
  status: () => call<OpenRouterStatus>("openrouter_get_status"),
  /** The key goes straight to Rust, which validates it and stores it in the Credential Manager. */
  saveKey: (apiKey: string) => call<KeyInfo>("openrouter_save_api_key", { apiKey }),
  deleteKey: () => call<void>("openrouter_delete_api_key"),
  testConnection: () => call<KeyInfo>("openrouter_test_connection"),
  listModels: (refresh = false) => call<Model[]>("openrouter_list_models", { refresh }),
  setFavorite: (modelId: string, favorite: boolean) =>
    call<void>("models_set_favorite", { modelId, favorite }),
  setDefault: (modelId: string | null) => call<void>("models_set_default", { modelId }),
  usageSummary: () => call<UsageSummary>("get_usage_summary"),
  cancelChat: (requestId: string) => call<boolean>("openrouter_cancel_chat", { requestId }),

  agentChat(params: {
    requestId: string;
    model: string;
    messages: ChatMessage[];
    temperature?: number;
    maxTokens?: number;
    onDelta: (text: string) => void;
  }): Promise<ChatResult> {
    const onEvent = new Channel<ChatStreamEvent>();
    onEvent.onmessage = (event) => { if (event.type === "delta") params.onDelta(event.text); };
    return call<ChatResult>("leanna_agent_chat", { requestId: params.requestId, model: params.model, messages: params.messages, temperature: params.temperature, maxTokens: params.maxTokens, onEvent });
  },
  chat(params: {
    requestId: string;
    model: string;
    messages: ChatMessage[];
    temperature?: number;
    maxTokens?: number;
    onDelta: (text: string) => void;
  }): Promise<ChatResult> {
    const onEvent = new Channel<ChatStreamEvent>();
    onEvent.onmessage = (event) => {
      if (event.type === "delta") params.onDelta(event.text);
    };
    return call<ChatResult>("openrouter_chat", {
      requestId: params.requestId,
      model: params.model,
      messages: params.messages,
      temperature: params.temperature,
      maxTokens: params.maxTokens,
      onEvent,
    });
  },
};
