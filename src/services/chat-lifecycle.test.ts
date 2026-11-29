import { appendChatDelta, classifyChatError, settleChatMessage, type ChatMessageLifecycle } from "./chat-lifecycle";

function message(overrides: Partial<ChatMessageLifecycle> = {}): ChatMessageLifecycle {
  return { id: "assistant-1", requestId: "request-1", content: "", status: "pending", ...overrides };
}

describe("chat message lifecycle", () => {
  it("moves a pending response to streaming when a delta arrives", () => {
    const next = appendChatDelta(message(), "request-1", "Bonjour");
    expect(next).toMatchObject({ content: "Bonjour", status: "streaming" });
  });

  it("ignores deltas from another request", () => {
    const current = message({ content: "Réponse actuelle", status: "streaming" });
    expect(appendChatDelta(current, "stale-request", "tardif")).toBe(current);
  });

  it("does not mutate a terminal response when a late delta arrives", () => {
    const current = message({ content: "Terminé", status: "completed" });
    expect(appendChatDelta(current, "request-1", "tardif")).toBe(current);
  });

  it("settles an empty response as completed", () => {
    const next = settleChatMessage(message(), "request-1", "completed", { finishReason: "stop" });
    expect(next).toMatchObject({ content: "", status: "completed", finishReason: "stop" });
  });

  it("does not let a late terminal event overwrite an already settled response", () => {
    const current = message({ content: "Partiel", status: "cancelled" });
    expect(settleChatMessage(current, "request-1", "failed")).toBe(current);
  });

  it("classifies common provider errors and masks credential-like values", () => {
    expect(classifyChatError(new Error("HTTP 429 rate limit")).category).toBe("quota");
    expect(classifyChatError({ code: "authentication", message: "provider request rejected" }).category).toBe("authentication");
    const error = classifyChatError(new Error("request failed sk-or-v1-abcdefghijklmnop"));
    expect(error.technicalMessage).not.toContain("sk-or-v1-abcdefghijklmnop");
  });
});
