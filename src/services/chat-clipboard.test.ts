import { copyChatMessage } from "./chat-clipboard";

describe("chat message clipboard", () => {
  it("copies the complete message without changing its formatting", async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
    const message = "Ligne 1\n\n- élément A\n- élément B";

    await copyChatMessage(message, clipboard);

    expect(clipboard.writeText).toHaveBeenCalledWith(message);
  });

  it("rejects when the Clipboard API is unavailable", async () => {
    await expect(copyChatMessage("message", {} as Pick<Clipboard, "writeText">))
      .rejects.toThrow("Clipboard API is unavailable");
  });

  it("propagates clipboard permission or runtime errors", async () => {
    const clipboard = { writeText: vi.fn().mockRejectedValue(new Error("permission denied")) };

    await expect(copyChatMessage("message", clipboard)).rejects.toThrow("permission denied");
  });
});
