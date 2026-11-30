import { parseChatHistory, type ChatHistoryEntry } from "@/services/chat-persistence";

export const CHAT_CONVERSATIONS_STORAGE_KEY = "leanna.chat-conversations.v1";
export const LEGACY_CHAT_HISTORY_STORAGE_KEY = "leanna.home-chat.v1";

export interface ChatConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  draft: string;
  messages: ChatHistoryEntry[];
}

interface ChatStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface PersistedChatConversations {
  version: 1;
  conversations: ChatConversation[];
}

const MAX_CONVERSATIONS = 100;
const MAX_TITLE_LENGTH = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeStorage(storage?: ChatStorage): ChatStorage | null {
  if (storage) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function deriveChatConversationTitle(messages: ChatHistoryEntry[]): string {
  const firstUserMessage = messages.find((message) => message.role === "user")?.content.trim();
  return firstUserMessage
    ? firstUserMessage.replace(/\\s+/g, " ").slice(0, MAX_TITLE_LENGTH)
    : "Nouvelle conversation";
}

export function createChatConversation(
  messages: ChatHistoryEntry[] = [],
  draft = "",
  now = new Date().toISOString(),
): ChatConversation {
  const title = deriveChatConversationTitle(messages);
  return {
    id: crypto.randomUUID(),
    title,
    createdAt: messages[0]?.createdAt ?? now,
    updatedAt: messages.at(-1)?.createdAt ?? now,
    draft,
    messages: messages.slice(-100),
  };
}

export function parseChatConversations(raw: string | null): ChatConversation[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.conversations)) return [];

  const seen = new Set<string>();
  const conversations: ChatConversation[] = [];
  for (const item of value.conversations) {
    if (
      !isRecord(item)
      || typeof item.id !== "string"
      || item.id.length === 0
      || seen.has(item.id)
      || typeof item.title !== "string"
      || typeof item.createdAt !== "string"
      || typeof item.updatedAt !== "string"
      || !Array.isArray(item.messages)
      || (item.draft !== undefined && typeof item.draft !== "string")
    ) continue;

    seen.add(item.id);
    conversations.push({
      id: item.id,
      title: item.title.trim().slice(0, MAX_TITLE_LENGTH) || "Nouvelle conversation",
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      draft: typeof item.draft === "string" ? item.draft : "",
      messages: parseChatHistory(JSON.stringify(item.messages)),
    });
  }

  return conversations.slice(-MAX_CONVERSATIONS);
}

export function serializeChatConversations(conversations: ChatConversation[]): string {
  const payload: PersistedChatConversations = {
    version: 1,
    conversations: conversations.slice(-MAX_CONVERSATIONS).map((conversation) => ({
      ...conversation,
      title: conversation.title.trim().slice(0, MAX_TITLE_LENGTH) || "Nouvelle conversation",
      messages: conversation.messages.slice(-100),
    })),
  };
  return JSON.stringify(payload);
}

/** Loads versioned conversations, migrating the previous single-history key once. */
export function readChatConversations(storage?: ChatStorage): ChatConversation[] {
  const target = safeStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(CHAT_CONVERSATIONS_STORAGE_KEY);
    if (raw) return parseChatConversations(raw);

    const legacy = parseChatHistory(target.getItem(LEGACY_CHAT_HISTORY_STORAGE_KEY));
    if (!legacy.length) return [];

    const migrated = createChatConversation(legacy);
    target.setItem(CHAT_CONVERSATIONS_STORAGE_KEY, serializeChatConversations([migrated]));
    return [migrated];
  } catch {
    return [];
  }
}

export function persistChatConversations(
  conversations: ChatConversation[],
  storage?: ChatStorage,
): boolean {
  const target = safeStorage(storage);
  if (!target) return false;
  try {
    target.setItem(CHAT_CONVERSATIONS_STORAGE_KEY, serializeChatConversations(conversations));
    return true;
  } catch {
    return false;
  }
}
