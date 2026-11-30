export async function copyChatMessage(
  message: string,
  clipboard?: Pick<Clipboard, "writeText">,
): Promise<void> {
  const target = clipboard ?? (typeof navigator === "undefined" ? undefined : navigator.clipboard);
  if (!target?.writeText) {
    throw new Error("Clipboard API is unavailable");
  }
  await target.writeText(message);
}
