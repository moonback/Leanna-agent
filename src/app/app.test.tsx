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
    mockIPC((cmd) => {
      if (cmd === "get_system_status") return STATUS;
      throw new Error(`unexpected command ${cmd}`);
    });
  });

  it("renders the sidebar with every module", () => {
    renderAt("/");
    const nav = screen.getByRole("navigation", { name: "Navigation principale" });
    for (const label of ["Dashboard", "Agents", "Models", "Tools", "Security", "Activity", "Memory", "Settings"]) {
      expect(within(nav).getByRole("link", { name: label })).toBeInTheDocument();
    }
  });

  it("shows the real agent count from the backend", async () => {
    renderAt("/");
    const card = (await screen.findByText("Agents configurés")).closest("[data-slot=card]");
    expect(card).not.toBeNull();
    expect(await within(card as HTMLElement).findByText("3")).toBeInTheDocument();
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();
  });

  it("labels unimplemented modules with their phase", () => {
    renderAt("/models");
    expect(screen.getByText(/Disponible en Phase 2/)).toBeInTheDocument();
  });

  it("shows storage information in settings", async () => {
    renderAt("/settings");
    expect(await screen.findByText("C:\\data\\leanna.db")).toBeInTheDocument();
    expect(screen.getByText("4.0 Ko")).toBeInTheDocument();
  });

  it("surfaces backend errors instead of fake data", async () => {
    mockIPC(() => {
      throw { code: "database", message: "database error: disk I/O" };
    });
    renderAt("/");
    expect(await screen.findByRole("alert", {}, { timeout: 4000 })).toHaveTextContent("disk I/O");
  });

  it("global search navigates to a module", async () => {
    const router = renderAt("/");
    const user = userEvent.setup();
    await user.type(screen.getByRole("combobox", { name: "Recherche globale" }), "secu");
    await user.keyboard("{Enter}");
    expect(router.state.location.pathname).toBe("/security");
  });
});
