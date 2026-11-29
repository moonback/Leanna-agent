import { mockIPC } from "@tauri-apps/api/mocks";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

import { AppProviders, createQueryClient } from "@/app/App";
import { selectModels } from "@/features/models/model-catalog";
import { ModelsPage } from "@/pages/models";
import type { Model } from "@/types/openrouter";

function model(over: Partial<Model> & { id: string }): Model {
  return {
    name: over.id,
    provider: over.id.split("/")[0] ?? "",
    description: "",
    created: 0,
    contextLength: 8000,
    maxCompletionTokens: null,
    promptPrice: 0.000001,
    completionPrice: 0.000002,
    inputModalities: ["text"],
    outputModalities: ["text"],
    supportedParameters: [],
    isModerated: false,
    isFree: false,
    isFavorite: false,
    isDefault: false,
    ...over,
  };
}

const CATALOG: Model[] = [
  model({ id: "acme/alpha", name: "Alpha", supportedParameters: ["tools"] }),
  model({ id: "acme/beta-free", name: "Beta", isFree: true, promptPrice: 0, completionPrice: 0 }),
  model({ id: "zeta/vision", name: "Vision Z", inputModalities: ["text", "image"], isFavorite: true }),
];

describe("selectModels", () => {
  it("searches by name or id, filters and keeps the default first", () => {
    const withDefault = CATALOG.map((m) => (m.id === "zeta/vision" ? { ...m, isDefault: true } : m));
    expect(selectModels(withDefault, "", new Set(), "name").map((m) => m.id)[0]).toBe("zeta/vision");
    expect(selectModels(CATALOG, "BETA", new Set(), "name").map((m) => m.id)).toEqual(["acme/beta-free"]);
    expect(selectModels(CATALOG, "", new Set(["free"]), "name")).toHaveLength(1);
    expect(selectModels(CATALOG, "", new Set(["vision", "favorites"]), "name").map((m) => m.id)).toEqual(["zeta/vision"]);
    expect(selectModels(CATALOG, "", new Set(["tools"]), "name").map((m) => m.id)).toEqual(["acme/alpha"]);
    expect(selectModels(CATALOG, "", new Set(), "price")[0]?.id).toBe("acme/beta-free");
  });
});

describe("Models page", () => {
  const calls: { cmd: string; args: unknown }[] = [];
  let configured = false;

  beforeEach(() => {
    calls.length = 0;
    configured = false;
    mockIPC((cmd, args) => {
      calls.push({ cmd, args });
      switch (cmd) {
        case "openrouter_get_status":
          return { configured, defaultModel: null };
        case "openrouter_list_models":
          return CATALOG;
        case "openrouter_save_api_key":
          configured = true;
          return { label: "sk-or-v1-abc...xyz", usage: 0, limit: null, limitRemaining: null, isFreeTier: false };
        case "models_set_favorite":
        case "models_set_default":
          return null;
        default:
          throw new Error(`unexpected command ${cmd}`);
      }
    });
  });

  function renderPage() {
    render(
      <AppProviders client={createQueryClient()}>
        <MemoryRouter>
          <ModelsPage />
        </MemoryRouter>
      </AppProviders>,
    );
  }

  it("lists the catalog fetched from the backend", async () => {
    renderPage();
    const list = await screen.findByRole("list", { name: "Modèles OpenRouter" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("3 / 3 modèles", { exact: false })).toBeInTheDocument();
  });

  it("sends the key to the backend and clears the field", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /Gérer la clé API OpenRouter/ }));
    const input = await screen.findByLabelText("Clé API");
    await user.type(input, "sk-or-v1-0123456789abcdef");
    await user.click(screen.getByRole("button", { name: /Vérifier et enregistrer/ }));
    await waitFor(() => expect(calls.some((c) => c.cmd === "openrouter_save_api_key")).toBe(true));
    expect(calls.find((c) => c.cmd === "openrouter_save_api_key")?.args).toEqual({ apiKey: "sk-or-v1-0123456789abcdef" });
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByText("Configurée")).toBeInTheDocument());
    expect(screen.getByLabelText("Remplacer la clé")).toHaveValue("");
  });

  it("toggles a favorite and sets the default model", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Ajouter Alpha aux favoris" }));
    expect(calls.find((c) => c.cmd === "models_set_favorite")?.args).toEqual({ modelId: "acme/alpha", favorite: true });
    const row = screen.getByText("acme/alpha").closest("li") as HTMLElement;
    await user.click(within(row).getByRole("button", { name: "Par défaut" }));
    await waitFor(() =>
      expect(calls.find((c) => c.cmd === "models_set_default")?.args).toEqual({ modelId: "acme/alpha" }),
    );
  });

  it("filters with the search box", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("list", { name: "Modèles OpenRouter" });
    await user.type(screen.getByLabelText("Rechercher un modèle"), "vision");
    expect(within(screen.getByRole("list", { name: "Modèles OpenRouter" })).getAllByRole("listitem")).toHaveLength(1);
  });
});
