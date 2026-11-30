import { persistChatDraft, readChatDraft } from "./chat-draft";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: vi.fn((key: string) => values.delete(key)),
  };
}

describe("chat composer draft persistence", () => {
  it("restores a previously saved draft", () => {
    const storage = createStorage();
    storage.setItem("leanna.chat-draft.v1", "Texte non envoyé");

    expect(readChatDraft(storage)).toBe("Texte non envoyé");
  });

  it("returns an empty draft when nothing has been saved", () => {
    expect(readChatDraft(createStorage())).toBe("");
  });

  it("saves non-empty drafts without trimming user input", () => {
    const storage = createStorage();

    persistChatDraft("  garder les espaces  ", storage);

    expect(storage.getItem("leanna.chat-draft.v1")).toBe("  garder les espaces  ");
  });

  it("removes the saved draft when the composer is cleared", () => {
    const storage = createStorage();
    storage.setItem("leanna.chat-draft.v1", "À effacer");

    persistChatDraft("", storage);

    expect(storage.getItem("leanna.chat-draft.v1")).toBeNull();
    expect(storage.removeItem).toHaveBeenCalledWith("leanna.chat-draft.v1");
  });

  it("keeps the chat usable when reading storage throws", () => {
    const storage = {
      getItem: vi.fn(() => { throw new Error("storage unavailable"); }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };

    expect(readChatDraft(storage)).toBe("");
  });

  it("keeps the chat usable when writing or clearing storage throws", () => {
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => { throw new Error("quota exceeded"); }),
      removeItem: vi.fn(() => { throw new Error("storage unavailable"); }),
    };

    expect(() => persistChatDraft("brouillon", storage)).not.toThrow();
    expect(() => persistChatDraft("", storage)).not.toThrow();
  });
});
