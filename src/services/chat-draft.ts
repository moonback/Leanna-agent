const DRAFT_STORAGE_KEY = "leanna.chat-draft.v1";

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function resolveStorage(storage?: DraftStorage): DraftStorage | undefined {
  if (storage) return storage;
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function readChatDraft(storage?: DraftStorage): string {
  try {
    return resolveStorage(storage)?.getItem(DRAFT_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function persistChatDraft(draft: string, storage?: DraftStorage): void {
  try {
    const target = resolveStorage(storage);
    if (!target) return;
    if (draft) target.setItem(DRAFT_STORAGE_KEY, draft);
    else target.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Draft persistence is best-effort; typing and sending must remain available.
  }
}
