import type { ReactNode } from "react";
import { createHashRouter, type RouteObject } from "react-router";

import { NAV_ITEMS } from "@/app/navigation";
import { AppLayout } from "@/layouts/app-layout";
import { DashboardPage } from "@/pages/dashboard";
import { AgentsPage } from "@/pages/agents";
import { ModelsPage } from "@/pages/models";
import { PlannedPage } from "@/pages/planned";
import { RouteErrorPage } from "@/pages/route-error";
import { SettingsPage } from "@/pages/settings";
import { ToolsPage } from "@/pages/tools";
import { SecurityPage } from "@/pages/security";
import { ActivityPage } from "@/pages/activity";
import { MemoryPage } from "@/pages/memory";
import { MonitorPage } from "@/pages/monitor";

const IMPLEMENTED: Record<string, ReactNode> = {
  "/": <DashboardPage />,
  "/models": <ModelsPage />,
  "/agents": <AgentsPage />,
  "/tools": <ToolsPage />,
  "/security": <SecurityPage />,
  "/activity": <ActivityPage />,
  "/memory": <MemoryPage />,
  "/monitor": <MonitorPage />,
  "/settings": <SettingsPage />,
};

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: NAV_ITEMS.map((item) => ({
      ...(item.path === "/" ? { index: true } : { path: item.path.slice(1) }),
      element: IMPLEMENTED[item.path] ?? <PlannedPage item={item} />,
    })),
  },
];

// Hash routing: the bundled app is served from a custom protocol, so deep links
// must not depend on server-side path rewriting.
export const router = createHashRouter(routes);
