import { parseChatHistory, serializeChatHistory } from "./chat-persistence";

describe("chat history persistence", () => {
  it("returns an empty history for missing, malformed, or non-array data", () => {
    expect(parseChatHistory(null)).toEqual([]);
    expect(parseChatHistory("{")).toEqual([]);
    expect(parseChatHistory(JSON.stringify({ messages: [] }))).toEqual([]);
  });

  it("filters invalid records and keeps valid legacy messages", () => {
    const history = parseChatHistory(JSON.stringify([
      null,
      { id: "bad", role: "system", content: "x", createdAt: "now" },
      { id: "user-1", role: "user", content: "Bonjour", createdAt: "2026-01-01T00:00:00Z" },
      { id: "assistant-1", role: "assistant", content: "Salut", createdAt: "2026-01-01T00:00:01Z" },
    ]));
    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({ id: "user-1", status: "completed" });
    expect(history[1]).toMatchObject({ id: "assistant-1", status: "completed" });
  });

  it.each(["pending", "streaming"] as const)("recovers a persisted %s assistant message as interrupted", (status) => {
    const history = parseChatHistory(JSON.stringify([
      { id: "assistant-1", role: "assistant", content: "Réponse partielle", createdAt: "2026-01-01T00:00:00Z", status, requestId: "req-1" },
    ]));
    expect(history[0]).toMatchObject({
      status: "failed",
      content: "Réponse partielle",
      requestId: "req-1",
      error: { category: "runtime" },
    });
  });

  it("preserves terminal statuses and limits history to the latest 100 entries", () => {
    const entries = Array.from({ length: 105 }, (_, index) => ({
      id: String(index), role: "assistant", content: "x", createdAt: "2026-01-01T00:00:00Z", status: "cancelled",
    }));
    const history = parseChatHistory(JSON.stringify(entries));
    expect(history).toHaveLength(100);
    expect(history[0].id).toBe("5");
    expect(history[0].status).toBe("cancelled");
  });

  it("serializes only the latest 100 entries", () => {
    const entries = Array.from({ length: 101 }, (_, index) => ({
      id: String(index), role: "user" as const, content: "x", createdAt: "2026-01-01T00:00:00Z", status: "completed" as const,
    }));
    expect(JSON.parse(serializeChatHistory(entries))).toHaveLength(100);
  });
});
