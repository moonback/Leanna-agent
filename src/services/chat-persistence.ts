import type { ChatMessageLifecycle, ChatMessageStatus } from "@/services/chat-lifecycle";

export interface ChatHistoryEntry extends ChatMessageLifecycle {
  role: "user" | "assistant";
  createdAt: string;
  agentName?: string;
}

const statuses = new Set<ChatMessageStatus>(["pending", "streaming", "completed", "cancelled", "failed"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isChatRequestError(value: unknown): value is NonNullable<ChatHistoryEntry["error"]> {
  if (!isRecord(value)) return false;
  return ["authentication", "quota", "model", "network", "timeout", "runtime", "unknown"].includes(String(value.category))
    && typeof value.message === "string"
    && typeof value.technicalMessage === "string";
}

/** Parse and validate the legacy local history without allowing malformed data into the UI. */
export function parseChatHistory(raw: string | null): ChatHistoryEntry[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];

  return value.filter((item): item is Record<string, unknown> =>
    isRecord(item)
    && typeof item.id === "string"
    && (item.role === "user" || item.role === "assistant")
    && typeof item.content === "string"
    && typeof item.createdAt === "string",
  ).slice(-100).map((item) => {
    const role = item.role as ChatHistoryEntry["role"];
    const storedStatus = typeof item.status === "string" && statuses.has(item.status as ChatMessageStatus)
      ? item.status as ChatMessageStatus
      : "completed";
    const interrupted = role === "assistant" && (storedStatus === "pending" || storedStatus === "streaming");
    return {
      id: item.id as string,
      role,
      content: item.content as string,
      createdAt: item.createdAt as string,
      status: interrupted ? "failed" : role === "user" ? "completed" : storedStatus,
      ...(typeof item.requestId === "string" ? { requestId: item.requestId } : {}),
      ...(typeof item.runId === "string" ? { runId: item.runId } : {}),
      ...(typeof item.agentName === "string" ? { agentName: item.agentName } : {}),
      ...(typeof item.finishReason === "string" || item.finishReason === null ? { finishReason: item.finishReason as string | null } : {}),
      ...(interrupted ? {
        error: {
          category: "runtime" as const,
          message: "L'application s'est fermée avant la fin de cette réponse.",
          technicalMessage: "Exécution interrompue lors de la fermeture ou du rechargement de l'application.",
        },
      } : isChatRequestError(item.error)
        ? { error: item.error }
        : {}),
    };
  });
}

export function serializeChatHistory(entries: ChatHistoryEntry[]): string {
  return JSON.stringify(entries.slice(-100));
}
