import {
  CHAT_CONVERSATIONS_STORAGE_KEY,
  LEGACY_CHAT_HISTORY_STORAGE_KEY,
  createChatConversation,
  parseChatConversations,
  persistChatConversations,
  readChatConversations,
  serializeChatConversations,
} from "./chat-conversations";
import type { ChatHistoryEntry } from "./chat-persistence";

const message = (id: string, role: "user" | "assistant", content: string): ChatHistoryEntry => ({
  id,
  role,
  content,
  createdAt: "2026-11-30T08:00:00.000Z",
  status: "completed",
});

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
    values,
  };
}

describe("chat conversations persistence", () => {
  it("creates a titled conversation from its first user message", () => {
    const conversation = createChatConversation([message("1", "user", "  Préparer   le projet  ")], "", "2026-11-30T08:00:00.000Z");
    expect(conversation).toMatchObject({
      title: "Préparer le projet",
      createdAt: "2026-11-30T08:00:00.000Z",
      messages: [{ id: "1" }],
    });
    expect(conversation.id).toBeTruthy();
  });

  it("uses a neutral title for an empty conversation", () => {
    expect(createChatConversation([], "", "2026-11-30T08:00:00.000Z").title).toBe("Nouvelle conversation");
  });

  it("parses only valid versioned conversation records and limits their count", () => {
    const conversations = Array.from({ length: 105 }, (_, index) => ({
      id: `conversation-${index}`,
      title: `Conversation ${index}`,
      createdAt: "2026-11-30T08:00:00.000Z",
      updatedAt: "2026-11-30T08:00:00.000Z",
      draft: "",
      messages: [message(`message-${index}`, "user", "Bonjour")],
    }));
    const parsed = parseChatConversations(JSON.stringify({ version: 1, conversations: [null, ...conversations] }));
    expect(parsed).toHaveLength(100);
    expect(parsed[0]?.id).toBe("conversation-5");
  });

  it("ignores duplicate conversation identifiers", () => {
    const duplicate = {
      id: "same-id",
      title: "Conversation",
      createdAt: "2026-11-30T08:00:00.000Z",
      updatedAt: "2026-11-30T08:00:00.000Z",
      draft: "",
      messages: [],
    };
    expect(parseChatConversations(JSON.stringify({ version: 1, conversations: [duplicate, duplicate] }))).toHaveLength(1);
  });

  it("rejects malformed or unsupported storage versions", () => {
    expect(parseChatConversations(null)).toEqual([]);
    expect(parseChatConversations("{")).toEqual([]);
    expect(parseChatConversations(JSON.stringify({ version: 2, conversations: [] }))).toEqual([]);
  });

  it("migrates the legacy single history without deleting its source", () => {
    const storage = createStorage({
      [LEGACY_CHAT_HISTORY_STORAGE_KEY]: JSON.stringify([message("legacy-1", "user", "Ancien message")]),
    });
    const conversations = readChatConversations(storage);
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({
      title: "Ancien message",
      messages: [{ id: "legacy-1", content: "Ancien message" }],
    });
    expect(storage.setItem).toHaveBeenCalledWith(
      CHAT_CONVERSATIONS_STORAGE_KEY,
      expect.stringContaining('"version":1'),
    );
    expect(storage.values.has(LEGACY_CHAT_HISTORY_STORAGE_KEY)).toBe(true);
  });

  it("prefers an existing versioned store over the legacy history", () => {
    const saved = createChatConversation([message("new-1", "user", "Nouveau")]);
    const storage = createStorage({
      [CHAT_CONVERSATIONS_STORAGE_KEY]: serializeChatConversations([saved]),
      [LEGACY_CHAT_HISTORY_STORAGE_KEY]: JSON.stringify([message("old-1", "user", "Ancien")]),
    });
    expect(readChatConversations(storage)).toEqual([saved]);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("persists conversations and reports storage failures", () => {
    const storage = createStorage();
    const conversation = createChatConversation();
    expect(persistChatConversations([conversation], storage)).toBe(true);
    expect(JSON.parse(storage.values.get(CHAT_CONVERSATIONS_STORAGE_KEY) ?? "{}")).toMatchObject({
      version: 1,
      conversations: [{ id: conversation.id }],
    });

    const unavailable = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(persistChatConversations([conversation], unavailable)).toBe(false);
  });

  it("returns an empty list when storage access throws", () => {
    const storage = { getItem: () => { throw new Error("blocked"); }, setItem: () => undefined };
    expect(readChatConversations(storage)).toEqual([]);
  });
  
  it("persists renamed titles, deletion, and preserves remaining conversations", () => {
    const first = createChatConversation([message("1", "user", "Alpha")], "", "2026-11-30T08:00:00.000Z");
    const second = createChatConversation([message("2", "user", "Beta")], "", "2026-11-30T09:00:00.000Z");
    const renamed = { ...first, title: "Projet Alpha" };
    const storage = createStorage();
    expect(persistChatConversations([renamed, second], storage)).toBe(true);
    const restored = readChatConversations(storage);
    expect(restored.map((conversation) => conversation.title)).toEqual(["Projet Alpha", "Beta"]);
    expect(restored.filter((conversation) => conversation.id !== first.id)).toHaveLength(1);
  });

  it("keeps activity timestamps and search-relevant message content in persisted records", () => {
    const conversation = createChatConversation([message("1", "user", "Recherche locale")], "", "2026-11-30T08:00:00.000Z");
    const restored = parseChatConversations(serializeChatConversations([conversation]));
    expect(restored[0]).toMatchObject({
      updatedAt: "2026-11-30T08:00:00.000Z",
      messages: [{ content: "Recherche locale" }],
    });
  });
});
