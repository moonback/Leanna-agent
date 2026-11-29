import { invoke, isTauri } from "@tauri-apps/api/core";

/** Error shape produced by the Rust `AppError` serializer. */
export interface BackendError {
  code: string;
  message: string;
}

export class IpcError extends Error {
  readonly code: string;
  constructor({ code, message }: BackendError) {
    super(message);
    this.name = "IpcError";
    this.code = code;
  }
}

function isBackendError(value: unknown): value is BackendError {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as BackendError).code === "string" &&
    typeof (value as BackendError).message === "string"
  );
}

/**
 * Single entry point to the Rust backend. The frontend never touches the
 * filesystem, the database or secrets directly: everything goes through here.
 */
export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri() && !import.meta.env.VITEST) {
    throw new IpcError({
      code: "no_runtime",
      message: "Le runtime Leanna est indisponible : lancez l'application via Tauri.",
    });
  }
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    if (isBackendError(err)) throw new IpcError(err);
    throw new IpcError({ code: "ipc", message: String(err) });
  }
}
