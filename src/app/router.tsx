import { lazy, Suspense, type ReactNode } from "react";
import { createHashRouter, type RouteObject } from "react-router";

import { NAV_ITEMS } from "@/app/navigation";
import { AppLayout } from "@/layouts/app-layout";
import { PlannedPage } from "@/pages/planned";
import { RouteErrorPage } from "@/pages/route-error";
import { useTranslation } from "@/lib/i18n";

const DashboardPage = lazy(() => import("@/pages/dashboard").then((m) => ({ default: m.DashboardPage })));
const ChatPage = lazy(() => import("@/pages/chat").then((m) => ({ default: m.ChatPage })));
const AgentsPage = lazy(() => import("@/pages/agents").then((m) => ({ default: m.AgentsPage })));
const ModelsPage = lazy(() => import("@/pages/models").then((m) => ({ default: m.ModelsPage })));
const SkillsPage = lazy(() => import("@/pages/skills").then((m) => ({ default: m.SkillsPage })));
const ToolsPage = lazy(() => import("@/pages/tools").then((m) => ({ default: m.ToolsPage })));
const SecurityPage = lazy(() => import("@/pages/security").then((m) => ({ default: m.SecurityPage })));
const ActivityPage = lazy(() => import("@/pages/activity").then((m) => ({ default: m.ActivityPage })));
const MemoryPage = lazy(() => import("@/pages/memory").then((m) => ({ default: m.MemoryPage })));
const MonitorPage = lazy(() => import("@/pages/monitor").then((m) => ({ default: m.MonitorPage })));
const PlanningPage = lazy(() => import("@/pages/planning").then((m) => ({ default: m.PlanningPage })));
const SettingsPage = lazy(() => import("@/pages/settings").then((m) => ({ default: m.SettingsPage })));

function PageLoading() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite" className="flex min-h-48 items-center justify-center">
      <span className="text-sm text-muted-foreground">{t("Chargement du module…")}</span>
    </div>
  );
}

function loadPage(page: ReactNode) {
  return <Suspense fallback={<PageLoading />}>{page}</Suspense>;
}

const IMPLEMENTED: Record<string, ReactNode> = {
  "/": loadPage(<DashboardPage />),
  "/chat": loadPage(<ChatPage />),
  "/models": loadPage(<ModelsPage />),
  "/agents": loadPage(<AgentsPage />),
  "/tools": loadPage(<ToolsPage />),
  "/skills": loadPage(<SkillsPage />),
  "/security": loadPage(<SecurityPage />),
  "/activity": loadPage(<ActivityPage />),
  "/memory": loadPage(<MemoryPage />),
  "/monitor": loadPage(<MonitorPage />),
  "/planning": loadPage(<PlanningPage />),
  "/settings": loadPage(<SettingsPage />),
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
