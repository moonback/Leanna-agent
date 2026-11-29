import { appendChatDelta, classifyChatError, settleChatMessage, transitionChatRequest, isTerminalChatRequest, type ChatMessageLifecycle } from "./chat-lifecycle";

function message(overrides: Partial<ChatMessageLifecycle> = {}): ChatMessageLifecycle {
  return { id: "assistant-1", requestId: "request-1", content: "", status: "pending", ...overrides };
}

describe("chat request lifecycle", () => {
  it("moves from idle through startup to active", () => {
    expect(transitionChatRequest("idle", "starting")).toBe("starting");
    expect(transitionChatRequest("starting", "active")).toBe("active");
  });

  it("records cancellation requested before the runtime provides an execution id", () => {
    expect(transitionChatRequest("starting", "cancellation_requested")).toBe("cancellation_requested");
  });

  it("allows a rejected cancellation to return to active", () => {
    expect(transitionChatRequest("cancellation_requested", "active")).toBe("active");
  });

  it.each(["completed", "cancelled", "failed"] as const)("accepts %s as a terminal request state", (state) => {
    expect(transitionChatRequest("active", state)).toBe(state);
    expect(isTerminalChatRequest(state)).toBe(true);
  });

  it("does not allow a terminal request to become active again", () => {
    expect(transitionChatRequest("cancelled", "active")).toBe("cancelled");
    expect(transitionChatRequest("failed", "completed")).toBe("failed");
  });

  it("allows a new request to start after a terminal request", () => {
    expect(transitionChatRequest("completed", "starting")).toBe("starting");
  });

  it("ignores transitions that are not part of the lifecycle", () => {
    expect(transitionChatRequest("idle", "completed")).toBe("idle");
    expect(transitionChatRequest("starting", "idle")).toBe("starting");
  });
});

describe("chat message lifecycle", () => {
  it("moves a pending response to streaming when a delta arrives", () => {
    const next = appendChatDelta(message(), "request-1", "Bonjour");
    expect(next).toMatchObject({ content: "Bonjour", status: "streaming" });
  });

  it("appends multiple deltas in order without losing previous content", () => {
    const first = appendChatDelta(message(), "request-1", "Bon");
    const second = appendChatDelta(first, "request-1", "jour");
    expect(second).toMatchObject({ content: "Bonjour", status: "streaming" });
  });

  it("ignores deltas from another request", () => {
    const current = message({ content: "Réponse actuelle", status: "streaming" });
    expect(appendChatDelta(current, "stale-request", "tardif")).toBe(current);
  });

  it("isolates interleaved requests so a delta only changes its matching response", () => {
    const first = message({ id: "assistant-1", requestId: "request-1" });
    const second = message({ id: "assistant-2", requestId: "request-2" });
    const next = [
      appendChatDelta(first, "request-2", "mauvais"),
      appendChatDelta(second, "request-2", "réponse B"),
    ];
    expect(next[0]).toBe(first);
    expect(next[1]).toMatchObject({ content: "réponse B", status: "streaming" });
  });

  it("does not mutate a terminal response when a late delta arrives", () => {
    const current = message({ content: "Terminé", status: "completed" });
    expect(appendChatDelta(current, "request-1", "tardif")).toBe(current);
  });

  it("settles an empty response as completed", () => {
    const next = settleChatMessage(message(), "request-1", "completed", { finishReason: "stop" });
    expect(next).toMatchObject({ content: "", status: "completed", finishReason: "stop" });
  });

  it("preserves partial content when a request fails after streaming", () => {
    const partial = appendChatDelta(message(), "request-1", "Début de réponse");
    const error = classifyChatError(new Error("network connection lost"));
    const failed = settleChatMessage(partial, "request-1", "failed", { error });
    expect(failed).toMatchObject({
      content: "Début de réponse",
      status: "failed",
      error: { category: "network" },
    });
  });

  it("settles a request that fails before its first delta", () => {
    const error = classifyChatError(new Error("HTTP 401 unauthorized"));
    const failed = settleChatMessage(message(), "request-1", "failed", { error });
    expect(failed).toMatchObject({ content: "", status: "failed", error: { category: "authentication" } });
  });

  it("does not let a late terminal event overwrite an already settled response", () => {
    const current = message({ content: "Partiel", status: "cancelled" });
    expect(settleChatMessage(current, "request-1", "failed")).toBe(current);
  });

  it("ignores a terminal event belonging to another request", () => {
    const current = message({ content: "Réponse actuelle", status: "streaming" });
    expect(settleChatMessage(current, "stale-request", "completed")).toBe(current);
  });

  it("keeps a cancellation terminal when a late delta arrives", () => {
    const cancelled = settleChatMessage(message(), "request-1", "cancelled");
    expect(appendChatDelta(cancelled, "request-1", "tardif")).toBe(cancelled);
  });

  it("classifies common provider errors and masks credential-like values", () => {
    expect(classifyChatError(new Error("HTTP 429 rate limit")).category).toBe("quota");
    expect(classifyChatError({ code: "authentication", message: "provider request rejected" }).category).toBe("authentication");
    const error = classifyChatError(new Error("request failed sk-or-v1-abcdefghijklmnop"));
    expect(error.technicalMessage).not.toContain("sk-or-v1-abcdefghijklmnop");
  });
});
