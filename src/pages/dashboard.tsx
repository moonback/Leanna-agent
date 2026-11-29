import { Activity, Bot, CheckCircle2, Coins, Hash, Timer, XCircle, type LucideIcon } from "lucide-react";
import { Link } from "react-router";

import { EmptyState } from "@/components/empty-state";
import { ChatWorkspace } from "@/components/chat-workspace";
import { ErrorState } from "@/components/error-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardSummary } from "@/hooks/use-dashboard";
import { useUsageSummary } from "@/hooks/use-openrouter";
import { useSystemStatus } from "@/hooks/use-system-status";
import { formatTokens, formatUsd } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";

interface Stat {
  label: string;
  icon: LucideIcon;
  value: string | null;
}

function StatCard({ stat, loading }: { stat: Stat; loading: boolean }) {
  return (
    <Card className="gap-2 p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        {stat.label}
        <stat.icon className="size-4" aria-hidden />
      </div>
      {loading ? <Skeleton className="h-7 w-16" /> : (
        <p className="text-2xl font-semibold tabular-nums">{stat.value ?? "—"}</p>
      )}
    </Card>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1_000) return "< 1 s";
  const seconds = Math.floor(ms / 1_000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}

function statusLabel(status: string): string {
  switch (status) {
    case "running": return "En cours";
    case "completed": return "Terminée";
    case "failed": return "Échec";
    case "cancelled": return "Arrêtée";
    case "paused": return "En pause";
    default: return status;
  }
}

export function DashboardPage() {
  const { t } = useTranslation();
  const status = useSystemStatus();
  const usage = useUsageSummary();
  const dashboard = useDashboardSummary();
  const u = usage.data;
  const d = dashboard.data;

  const stats: Stat[] = [
    { label: t("Agents configurés"), icon: Bot, value: status.data ? String(status.data.agentCount) : null },
    { label: t("Agents actifs"), icon: Activity, value: d ? String(d.activeAgents) : null },
    { label: t("Tâches terminées"), icon: CheckCircle2, value: d ? String(d.completedRuns) : null },
    { label: t("Tâches échouées"), icon: XCircle, value: d ? String(d.failedRuns) : null },
    { label: t("Tokens consommés"), icon: Hash, value: u ? formatTokens(u.promptTokens + u.completionTokens) : null },
    { label: t("Coût estimé"), icon: Coins, value: u ? formatUsd(u.costUsd) : null },
    { label: t("Temps d'exécution"), icon: Timer, value: d ? formatDuration(d.totalExecutionMs) : null },
  ];
  const loading = status.isPending || usage.isPending || dashboard.isPending;

  return (
    <div className="space-y-6">
      <div className="page-heading"><div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{t("Vue d'ensemble")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("État du runtime local, activité des agents et consommation OpenRouter.")}{" "}
          {t("Actualisation automatique toutes les 5 secondes.")}
        </p>
      </div></div>

      {status.isError && <ErrorState error={status.error} onRetry={() => void status.refetch()} />}
      {usage.isError && <ErrorState title="Consommation indisponible" error={usage.error} onRetry={() => void usage.refetch()} />}
      {dashboard.isError && <ErrorState title="Activité des agents indisponible" error={dashboard.error} onRetry={() => void dashboard.refetch()} />}

      <ChatWorkspace />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => <StatCard key={stat.label} stat={stat} loading={loading} />)}
      </div>

      <Card className="gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold">{t("Activité récente")}</h3>
            <p className="text-xs text-muted-foreground">
              {d ? `${d.runningRuns} exécution(s) en cours · 8 dernières exécutions maximum` : "Chargement de l'activité…"}
            </p>
          </div>
          <Link to="/agents" className="text-sm text-primary underline-offset-4 hover:underline">{t("Gérer les agents")}</Link>
        </div>

        {dashboard.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : d?.recentRuns.length ? (
          <div className="divide-y">
            {d.recentRuns.map((run) => (
              <div key={run.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{run.agentName}</span>
                    <Badge variant={run.status === "failed" ? "destructive" : run.status === "running" ? "default" : "outline"}>
                      {t(statusLabel(run.status))}
                    </Badge>
                  </div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{run.mission}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(run.startedAt).toLocaleString()} · {run.modelId} · {run.iterations} itération(s)
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs text-muted-foreground">
                  <p>{formatTokens(run.promptTokens + run.completionTokens)} tokens</p>
                  <p>{formatUsd(run.costUsd)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Bot}
            title={t("Aucune exécution pour le moment")}
            description={<>{t("Créez un agent et lancez une mission pour afficher son activité ici. Configurez d'abord OpenRouter dans")} <Link to="/models" className="text-primary underline-offset-4 hover:underline">Models</Link>.</>}
          />
        )}
      </Card>
    </div>
  );
}
