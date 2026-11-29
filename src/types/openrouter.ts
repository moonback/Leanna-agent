/** Mirrors `openrouter::types::Model`. Prices are USD per token (null = unknown/variable). */
export interface Model {
  id: string;
  name: string;
  provider: string;
  description: string;
  created: number | null;
  contextLength: number | null;
  maxCompletionTokens: number | null;
  promptPrice: number | null;
  completionPrice: number | null;
  inputModalities: string[];
  outputModalities: string[];
  supportedParameters: string[];
  isModerated: boolean;
  isFree: boolean;
  isFavorite: boolean;
  isDefault: boolean;
}

/** Non-secret account metadata returned by OpenRouter `GET /key`. */
export interface KeyInfo {
  label: string | null;
  usage: number | null;
  limit: number | null;
  limitRemaining: number | null;
  isFreeTier: boolean | null;
}

export interface OpenRouterStatus {
  configured: boolean;
  defaultModel: string | null;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number | null;
}

export interface ChatResult {
  content: string;
  finishReason: string | null;
  usage: Usage | null;
  costUsd: number | null;
  costEstimated: boolean;
  cancelled: boolean;
}

export type ChatStreamEvent = { type: "delta"; text: string };

export interface UsageSummary {
  requests: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
}
