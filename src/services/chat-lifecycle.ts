export type ChatMessageStatus = "pending" | "streaming" | "completed" | "cancelled" | "failed";

export type ChatRequestState = "idle" | "starting" | "active" | "cancellation_requested" | "completed" | "cancelled" | "failed";

export interface ChatMessageLifecycle {
  id: string;
  requestId?: string;
  content: string;
  status: ChatMessageStatus;
  error?: ChatRequestError;
  finishReason?: string | null;
  runId?: string;
}

export type ChatErrorCategory = "authentication" | "quota" | "model" | "network" | "timeout" | "runtime" | "unknown";

export interface ChatRequestError {
  category: ChatErrorCategory;
  message: string;
  technicalMessage: string;
}

const terminalStatuses = new Set<ChatMessageStatus>(["completed", "cancelled", "failed"]);
const terminalRequestStates = new Set<ChatRequestState>(["completed", "cancelled", "failed"]);

const requestTransitions: Record<ChatRequestState, readonly ChatRequestState[]> = {
  idle: ["starting"],
  starting: ["active", "cancellation_requested", "completed", "cancelled", "failed"],
  active: ["cancellation_requested", "completed", "cancelled", "failed"],
  cancellation_requested: ["active", "completed", "cancelled", "failed"],
  completed: ["starting", "idle"],
  cancelled: ["starting", "idle"],
  failed: ["starting", "idle"],
};

/** Validate request-level transitions independently from individual message deltas. */
export function transitionChatRequest(current: ChatRequestState, next: ChatRequestState): ChatRequestState {
  return requestTransitions[current].includes(next) ? next : current;
}

export function isTerminalChatRequest(state: ChatRequestState): boolean {
  return terminalRequestStates.has(state);
}

export function isTerminalChatStatus(status: ChatMessageStatus): boolean {
  return terminalStatuses.has(status);
}

/** Apply a delta only to the matching, still-active response. */
export function appendChatDelta<T extends ChatMessageLifecycle>(
  message: T,
  requestId: string,
  delta: string,
): T {
  if (message.requestId !== requestId || isTerminalChatStatus(message.status)) return message;
  return { ...message, content: message.content + delta, status: "streaming" };
}

/** A terminal event is accepted once and cannot overwrite a later request. */
export function settleChatMessage<T extends ChatMessageLifecycle>(
  message: T,
  requestId: string,
  status: Extract<ChatMessageStatus, "completed" | "cancelled" | "failed">,
  metadata: { finishReason?: string | null; error?: ChatRequestError } = {},
): T {
  if (message.requestId !== requestId || isTerminalChatStatus(message.status)) return message;
  return { ...message, status, ...metadata };
}

export function classifyChatError(error: unknown): ChatRequestError {
  const raw = error instanceof Error ? error.message : String(error);
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";
  const normalized = `${code} ${raw}`.toLowerCase();
  let category: ChatErrorCategory = "unknown";
  let message = "La requête n'a pas pu aboutir.";

  if (/auth|unauthorized|forbidden|api.?key|401|403/.test(normalized)) {
    category = "authentication";
    message = "Authentification refusée. Vérifiez la configuration OpenRouter.";
  } else if (/quota|rate.?limit|429|budget|credit/.test(normalized)) {
    category = "quota";
    message = "Limite ou quota atteint. Réessayez plus tard ou vérifiez votre compte.";
  } else if (/model|404|not found/.test(normalized)) {
    category = "model";
    message = "Le modèle demandé est indisponible. Choisissez un autre modèle.";
  } else if (/timeout|timed out|deadline/.test(normalized)) {
    category = "timeout";
    message = "La requête a dépassé le délai autorisé.";
  } else if (/network|fetch|connection|offline|dns/.test(normalized)) {
    category = "network";
    message = "Connexion impossible. Vérifiez votre réseau puis réessayez.";
  } else if (/agent|runtime|ipc|tauri/.test(normalized)) {
    category = "runtime";
    message = "Le runtime n'a pas pu exécuter la demande.";
  }

  const technicalMessage = raw.replace(/(?:sk-or-v1-|sk-)[A-Za-z0-9_-]{12,}/g, "[secret masqué]");
  return { category, message, technicalMessage };
}
