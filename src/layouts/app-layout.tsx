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

function Logo() {
  return (
    <div className="flex items-center gap-3 px-2">
      <div className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#a78bfa] via-[#7c6cff] to-[#3978e8] text-base font-bold text-white shadow-[0_6px_22px_-8px_rgba(124,108,255,.85)] ring-1 ring-white/20">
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
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            "size-1.5 rounded-full",
            ok === null ? "bg-muted-foreground/50" : ok ? "bg-success shadow-[0_0_8px_var(--success)]" : "bg-destructive",
          )}
          aria-hidden
        />
        {value}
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
    <aside className="app-sidebar flex w-60 shrink-0 flex-col border-r bg-sidebar">
      <div className="flex h-16 items-center border-b px-4">
        <Logo />
      </div>
      <nav className="flex-1 space-y-1 p-3" aria-label={t("Navigation principale")}>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/"}
            aria-label={t(item.label)}
            title={t(item.label)}
            className={({ isActive }) =>
              cn(
                "nav-link group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-all duration-200 hover:bg-accent/70 hover:text-foreground",
                isActive && "nav-link-active bg-primary/10 font-medium text-foreground",
              )
            }
          >
            <item.icon className="size-[18px] shrink-0 transition-transform duration-200 group-hover:scale-105" aria-hidden />
            <span className="flex-1 max-[760px]:sr-only">{t(item.label)}</span>
            <ChevronRight className="nav-chevron size-3.5 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-60" aria-hidden />
          </NavLink>
        ))}
      </nav>
      <div className="space-y-3 border-t p-4">
        <StatusRow
          label="Système"
          ok={systemOk}
          value={systemOk === null ? "…" : systemOk ? "Opérationnel" : "Erreur"}
        />
        <StatusRow
          label="OpenRouter"
          ok={aiOk}
          value={ai.isError ? "Erreur" : ai.data ? (ai.data.configured ? "Clé configurée" : "Non configuré") : "…"}
        />
        <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
          <span className="truncate" title={status.data?.username ?? undefined}>
            {status.data?.username ?? "Utilisateur local"}
          </span>
          <span className="font-mono">v{status.data?.appVersion ?? "—"}</span>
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
    <header className="app-header flex h-16 shrink-0 items-center gap-4 border-b px-7">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2"><span className="truncate text-xs text-muted-foreground">Leanna</span><ChevronRight className="size-3 text-muted-foreground/60" /><h1 className="truncate text-sm font-semibold">{item ? t(item.label) : "Leanna"}</h1></div>
      </div>
      <GlobalSearch />
      <VoiceAssistant />
      {notificationsEnabled && <NavLink to="/security" aria-label={`${t("Approbations en attente")} : ${pendingApprovals.data?.length ?? 0}`} className="relative inline-flex size-8 items-center justify-center rounded-md hover:bg-accent">
        <Bell className="size-4" aria-hidden />
        {!!pendingApprovals.data?.length && <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 text-destructive-foreground">{pendingApprovals.data.length > 99 ? "99+" : pendingApprovals.data.length}</span>}
      </NavLink>}
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1.5 font-normal text-muted-foreground">
            <CircleDot className={cn("size-3", configured && "text-success")} aria-hidden />
            {configured ? t("IA prête") : t("IA hors ligne")}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>
          {configured
            ? `OpenRouter configuré · modèle par défaut : ${ai.data?.defaultModel ?? "aucun"}`
            : "Aucune clé OpenRouter configurée (page Models)"}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className="gap-1.5 font-normal text-muted-foreground">
            <Database className="size-3" aria-hidden />
            {status.data?.schemaVersion != null ? `Schéma v${status.data.schemaVersion}` : "Base…"}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>{t("Base SQLite locale")}</TooltipContent>
      </Tooltip>
      <div
        className="flex size-8 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-white/10 to-white/[.03] text-xs font-semibold shadow-inner"
        title={`Profil local : ${status.data?.username ?? "inconnu"}`}
        aria-label={t("Profil local")}
      >
        {initial}
      </div>
    </header>
  );
}

export function AppLayout() {
  const { pathname } = useLocation();
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div key={pathname} className="page-enter mx-auto max-w-[1540px] p-7" data-page={pathname}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
