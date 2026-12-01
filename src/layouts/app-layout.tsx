import { Bell, CircleDot, Database, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { NavLink, Outlet, useLocation } from "react-router";

import { findNavItem, NAV_ITEMS } from "@/app/navigation";
import { GlobalSearch } from "@/components/global-search";
import { VoiceAssistant } from "@/components/voice-assistant";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOpenRouterStatus } from "@/hooks/use-openrouter";
import { useSystemStatus } from "@/hooks/use-system-status";
import { security } from "@/services/security";
import { settings } from "@/services/settings";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";

const NAV_GROUPS = [
  { label: "ESPACE DE TRAVAIL", paths: ["/", "/chat", "/agents", "/planning"] },
  { label: "RESSOURCES", paths: ["/models", "/skills", "/tools", "/memory"] },
  { label: "SUPERVISION", paths: ["/activity", "/monitor", "/security"] },
  { label: "CONFIGURATION", paths: ["/settings"] },
];

function Logo() {
  return (
    <div className="flex items-center gap-3 px-2">
      <div className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#a78bfa] via-[#7c6cff] to-[#3978e8] text-base font-bold text-white shadow-[0_6px_22px_-8px_rgba(124,108,255,.72)] ring-1 ring-white/20">
        <span className="absolute inset-[1px] rounded-[10px] border border-white/20" />
        <span className="relative">L</span>
      </div>
      <div className="min-w-0">
        <span className="block text-[15px] font-semibold tracking-tight text-foreground">Leanna</span>
        <span className="block text-[9px] font-medium uppercase tracking-[.2em] text-muted-foreground">Agent workspace</span>
      </div>
    </div>
  );
}

function StatusRow({ label, ok, value }: { label: string; ok: boolean | null; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5 font-medium">
        <span className={cn("size-1.5 shrink-0 rounded-full", ok === null ? "bg-muted-foreground/50" : ok ? "bg-success shadow-[0_0_8px_var(--success)]" : "bg-destructive")} aria-hidden />
        <span className="truncate">{value}</span>
      </span>
    </div>
  );
}

function Sidebar() {
  const { t } = useTranslation();
  const status = useSystemStatus();
  const ai = useOpenRouterStatus();
  const systemOk = status.isSuccess ? true : status.isError ? false : null;
  const aiOk = ai.isError ? false : ai.data ? ai.data.configured : null;
  return (
    <aside className="app-sidebar flex w-[252px] shrink-0 flex-col border-r bg-sidebar">
      <div className="flex h-[68px] items-center border-b px-4"><Logo /></div>
      <nav className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-label={t("Navigation principale")}>
        {NAV_GROUPS.map(group => {
          const items = NAV_ITEMS.filter(item => group.paths.includes(item.path));
          return (
            <section key={group.label} className="space-y-1">
              <p className="nav-group-label">{group.label}</p>
              {items.map(item => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === "/"}
                  aria-label={t(item.label)}
                  title={t(item.label)}
                  className={({ isActive }) => cn(
                    "nav-link group relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13px] text-muted-foreground transition-all duration-200 hover:bg-accent/70 hover:text-foreground",
                    isActive && "nav-link-active bg-primary/10 font-medium text-foreground",
                  )}
                >
                  <item.icon className="size-[17px] shrink-0 transition-transform duration-200 group-hover:scale-105" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{t(item.label)}</span>
                  <ChevronRight className="nav-chevron size-3.5 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-50" aria-hidden />
                </NavLink>
              ))}
            </section>
          );
        })}
      </nav>
      <div className="space-y-2.5 border-t">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[9px] font-semibold uppercase tracking-[.15em] text-muted-foreground">État du système</span>
          <span className="size-1.5 rounded-full bg-success shadow-[0_0_8px_var(--success)]" aria-hidden />
        </div>
        <StatusRow label="Runtime" ok={systemOk} value={systemOk === null ? "Vérification…" : systemOk ? "Opérationnel" : "Erreur"} />
        <StatusRow label="OpenRouter" ok={aiOk} value={ai.isError ? "Erreur" : ai.data ? (ai.data.configured ? "Connecté" : "Non configuré") : "Vérification…"} />
        <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-[10px] text-muted-foreground">
          <span className="min-w-0 truncate" title={status.data?.username ?? undefined}>{status.data?.username ?? "Utilisateur local"}</span>
          <span className="shrink-0 font-mono">v{status.data?.appVersion ?? "—"}</span>
        </div>
      </div>
    </aside>
  );
}

function Header() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const item = findNavItem(pathname);
  const status = useSystemStatus();
  const ai = useOpenRouterStatus();
  const configured = ai.data?.configured ?? false;
  const pendingApprovals = useQuery({ queryKey: ["security", "pending"], queryFn: security.pending, refetchInterval: 5000 });
  const preferences = useQuery({ queryKey: ["settings"], queryFn: settings.get });
  const notificationsEnabled = preferences.data?.["notifications.enabled"] !== false;
  const initial = (status.data?.username ?? "?").charAt(0).toUpperCase();
  return (
    <header className="app-header flex h-[62px] shrink-0 items-center gap-3 border-b">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="hidden text-[11px] text-muted-foreground sm:inline">Leanna</span>
          <ChevronRight className="hidden size-3 text-muted-foreground/50 sm:block" />
          <h1 className="truncate text-[13px] font-semibold">{item ? t(item.label) : "Leanna"}</h1>
        </div>
      </div>
      <GlobalSearch />
      <VoiceAssistant />
      {notificationsEnabled && (
        <NavLink to="/security" aria-label={`${t("Approbations en attente")} : ${pendingApprovals.data?.length ?? 0}`} className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground">
          <Bell className="size-4" aria-hidden />
          {!!pendingApprovals.data?.length && <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 text-white">{pendingApprovals.data.length > 99 ? "99+" : pendingApprovals.data.length}</span>}
        </NavLink>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="hidden shrink-0 items-center gap-1.5 px-2.5 py-1 text-[10px] font-medium sm:inline-flex">
            <CircleDot className={cn("size-3", configured ? "text-success" : "text-muted-foreground")} aria-hidden />
            {configured ? t("IA prête") : t("IA hors ligne")}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>{configured ? `OpenRouter configuré · modèle : ${ai.data?.defaultModel ?? "aucun"}` : "Aucune clé OpenRouter configurée"}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="hidden shrink-0 items-center gap-1.5 px-2.5 py-1 text-[10px] font-medium md:inline-flex">
            <Database className="size-3" aria-hidden />
            {status.data?.schemaVersion != null ? `SQLite v${status.data.schemaVersion}` : "SQLite"}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>{t("Base SQLite locale")}</TooltipContent>
      </Tooltip>
      <div className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-border bg-gradient-to-br from-primary/10 to-primary/[.03] text-xs font-semibold shadow-inner" title={`Profil local : ${status.data?.username ?? "inconnu"}`} aria-label={t("Profil local")}>
        {initial}
      </div>
    </header>
  );
}

export function AppLayout() {
  const { pathname } = useLocation();
  return (
    <div className="flex h-full min-w-0">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div key={pathname} className="page-enter mx-auto" data-page={pathname}><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
