import { mockIPC } from "@tauri-apps/api/mocks";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";

import { AppProviders, createQueryClient } from "@/app/App";
import { routes } from "@/app/router";
import type { SystemStatus } from "@/types/system";

const STATUS: SystemStatus = {
  appVersion: "0.1.0",
  databasePath: "C:\\data\\leanna.db",
  databaseSizeBytes: 4096,
  schemaVersion: 1,
  agentCount: 3,
  username: "tester",
  os: "windows",
  arch: "x86_64",
};

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AppProviders client={createQueryClient()}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return router;
}

describe("Leanna shell", () => {
  beforeEach(() => {
    localStorage.removeItem("leanna.chat-conversations.v1");
    localStorage.removeItem("leanna.home-chat.v1");
    localStorage.removeItem("leanna.chat-draft.v1");
    mockIPC((cmd) => {
      if (cmd === "get_system_status") return STATUS;
      if (cmd === "get_dashboard_summary") return { activeAgents: 1, completedRuns: 2, failedRuns: 0, runningRuns: 0, totalExecutionMs: 1200, recentRuns: [] };
      if (cmd === "openrouter_get_status") return { configured: false, defaultModel: null };
      if (cmd === "agents_list") return [];
      if (cmd === "gemini_live_status") return { configured: false };
      if (cmd === "get_usage_summary") return { requests: 2, promptTokens: 1000, completionTokens: 500, costUsd: 0.25 };
      if (cmd === "settings_get") return {};
      if (cmd === "global_search") return [];
      if (cmd === "security_pending_approvals") return [];
      if (cmd === "database_backup_list") return [];
      if (cmd === "database_backup_list") return [];
      throw new Error(`unexpected command ${cmd}`);
    });
  });

  it("renders the sidebar with every module", () => {
    renderAt("/");
    const nav = screen.getByRole("navigation", { name: "Navigation principale" });
    for (const label of ["Tableau de bord", "Chat", "Agents", "Modèles", "Skills", "Outils", "Sécurité", "Activité", "Mémoire", "Paramètres"]) {
      expect(within(nav).getByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("opens the dedicated chat page from its route", async () => {
    renderAt("/chat");
    expect(await screen.findByRole("heading", { name: "Leanna", level: 3 })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Que souhaitez-vous faire ?" })).toBeInTheDocument();
  });

  it("creates and switches conversations without losing their drafts", async () => {
    renderAt("/chat");
    const user = userEvent.setup();
    const composer = await screen.findByPlaceholderText("Envoyer un message à Leanna…");

    await user.type(composer, "Brouillon du premier chat");
    await user.click(screen.getByRole("button", { name: "Créer une conversation" }));
    expect(composer).toHaveValue("");

    const conversationNav = screen.getByRole("navigation", { name: "Conversations" });
    const conversationTabs = within(conversationNav).getAllByRole("button", { name: "Nouvelle conversation" });
    expect(conversationTabs).toHaveLength(2);
    // The recent-first sort puts the newly created (active) conversation first.
    const previousConversation = conversationTabs.find((tab) => tab.getAttribute("aria-current") !== "page");
    expect(previousConversation).toBeDefined();

    await user.click(previousConversation!);
    expect(composer).toHaveValue("Brouillon du premier chat");
  });

  it("renames, searches, sorts, and deletes conversations with confirmation", async () => {
    renderAt("/chat");
    const user = userEvent.setup();
    const composer = await screen.findByPlaceholderText("Envoyer un message à Leanna…");
    await user.type(composer, "Texte à retrouver dans la conversation");
    await user.click(screen.getByRole("button", { name: "Créer une conversation" }));
    const nav = screen.getByRole("navigation", { name: "Conversations" });
    await user.click(within(nav).getAllByRole("button", { name: "Renommer Nouvelle conversation" })[0]!);
    const renameInput = screen.getByRole("textbox", { name: "Nouveau titre de conversation" });
    await user.clear(renameInput);
    await user.type(renameInput, "Projet   Alpha");
    await user.click(screen.getByRole("button", { name: "Enregistrer le titre" }));
    expect(within(nav).getByRole("button", { name: "Projet Alpha" })).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: "Rechercher une conversation" }), "Alpha");
    expect(within(nav).getByRole("button", { name: "Projet Alpha" })).toBeInTheDocument();
    expect(within(nav).queryByRole("button", { name: "Nouvelle conversation" })).not.toBeInTheDocument();
    await user.clear(screen.getByRole("textbox", { name: "Rechercher une conversation" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Trier les conversations" }), "title");
    expect(within(nav).getAllByRole("button", { name: /^(Nouvelle conversation|Projet Alpha)$/ }).map((button) => button.textContent)).toEqual(["Nouvelle conversation", "Projet Alpha"]);

    await user.click(screen.getByRole("button", { name: "Supprimer Projet Alpha" }));
    expect(screen.getByText("Supprimer ?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirmer la suppression" }));
    expect(within(nav).queryByRole("button", { name: "Projet Alpha" })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Envoyer un message à Leanna…")).toBeInTheDocument();
  });

  it("keeps the chat workspace out of the dashboard", async () => {
    renderAt("/");
    expect(screen.queryByRole("heading", { name: "Que souhaitez-vous faire ?" })).not.toBeInTheDocument();
  });

  it("shows the real agent count from the backend", async () => {
    renderAt("/");
    const card = (await screen.findByText("Agents configurés")).closest("[data-slot=card]");
    expect(card).not.toBeNull();
    expect(await within(card as HTMLElement).findByText("3")).toBeInTheDocument();
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();
  });

  it("shows real token and cost totals", async () => {
    renderAt("/");
    expect(await screen.findByText("1.5k")).toBeInTheDocument();
    expect(screen.getByText("$0.25")).toBeInTheDocument();
  });

  it("renders the implemented agents page", async () => {
    renderAt("/agents");
    expect(await screen.findByRole("heading", { name: "Agents", level: 2 })).toBeInTheDocument();
  });

  it("shows storage information in settings", async () => {
    renderAt("/settings");
    expect(await screen.findByText("C:\\data\\leanna.db")).toBeInTheDocument();
    expect(screen.getByText("4.0 Ko")).toBeInTheDocument();
  });

  it("translates the settings page when English is selected", async () => {
    mockIPC((cmd) => {
      if (cmd === "settings_get") return { "general.language": "en" };
      if (cmd === "get_system_status") return STATUS;
      if (cmd === "openrouter_get_status") return { configured: false, defaultModel: null };
      if (cmd === "gemini_live_status") return { configured: false };
      if (cmd === "database_backup_list") return [];
      if (cmd === "security_pending_approvals") return [];
      throw new Error(`unexpected command ${cmd}`);
    });
    renderAt("/settings");
    expect(await screen.findByRole("heading", { name: "Settings", level: 2 })).toBeInTheDocument();
    expect(await screen.findByText("Appearance and language")).toBeInTheDocument();
    expect(screen.getByText("Global network policy")).toBeInTheDocument();
  });

  it("surfaces backend errors instead of fake data", async () => {
    mockIPC(() => {
      throw { code: "database", message: "database error: disk I/O" };
    });
    renderAt("/");
    const alerts = await screen.findAllByRole("alert", {}, { timeout: 4000 });
    expect(alerts.some((a) => a.textContent?.includes("disk I/O"))).toBe(true);
  });

  it("searches local entities and opens the matching module", async () => {
    mockIPC((cmd) => {
      if (cmd === "global_search") return [{
        id: "agent-1", category: "agent", title: "Orion",
        subtitle: "Agent", snippet: "Agent de recherche",
        route: "/agents", agentId: null,
      }];
      if (cmd === "settings_get") return {};
      if (cmd === "get_system_status") return STATUS;
      if (cmd === "openrouter_get_status") return { configured: false, defaultModel: null };
      if (cmd === "security_pending_approvals") return [];
      if (cmd === "agents_list" || cmd === "teams_list" || cmd === "openrouter_list_models") return [];
      throw new Error(`unexpected command ${cmd}`);
    });
    const router = renderAt("/settings");
    const user = userEvent.setup();
    await user.type(screen.getByRole("combobox", { name: "Recherche globale" }), "orion");
    await user.click(await screen.findByRole("option", { name: /Orion/ }));
    expect(router.state.location.pathname).toBe("/agents");
  });

  it("global search navigates to a module", async () => {
    const router = renderAt("/");
    const user = userEvent.setup();
    await user.type(screen.getByRole("combobox", { name: "Recherche globale" }), "secu");
    await user.keyboard("{Enter}");
    expect(router.state.location.pathname).toBe("/security");
  });
});
