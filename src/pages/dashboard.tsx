import { Activity, ArrowUpRight, Bot, CheckCircle2, Coins, Hash, Timer, XCircle, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardSummary } from "@/hooks/use-dashboard";
import { useUsageSummary } from "@/hooks/use-openrouter";
import { useSystemStatus } from "@/hooks/use-system-status";
import { formatTokens, formatUsd } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";

interface Stat { label: string; icon: LucideIcon; value: string | null; hint: string; tone: string; }

function StatCard({ stat, loading }: { stat: Stat; loading: boolean }) {
  return <Card className="group relative gap-3 overflow-hidden p-4 sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs font-medium text-muted-foreground">{stat.label}</span>
      <span className={"flex size-9 shrink-0 items-center justify-center rounded-xl " + stat.tone}><stat.icon className="size-[18px]" aria-hidden /></span>
    </div>
    {loading ? <Skeleton className="h-8 w-20" /> : <p className="text-[1.7rem] font-semibold tracking-tight tabular-nums">{stat.value ?? "—"}</p>}
    <p className="text-[11px] text-muted-foreground">{stat.hint}</p>
    <div className="pointer-events-none absolute -bottom-8 -right-7 size-24 rounded-full bg-primary/5 blur-2xl transition-colors group-hover:bg-primary/10" />
  </Card>;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return "< 1 s";
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return seconds + " s";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + " min";
  const hours = Math.floor(minutes / 60);
  return hours + " h " + (minutes % 60) + " min";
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
    { label: t("Agents configurés"), icon: Bot, value: status.data ? String(status.data.agentCount) : null, hint: "Disponibles dans votre espace", tone: "bg-primary/10 text-primary" },
    { label: t("Agents actifs"), icon: Activity, value: d ? String(d.activeAgents) : null, hint: "En cours d'exécution", tone: "bg-emerald-500/10 text-emerald-400" },
    { label: t("Tâches terminées"), icon: CheckCircle2, value: d ? String(d.completedRuns) : null, hint: "Missions finalisées", tone: "bg-sky-500/10 text-sky-400" },
    { label: t("Tâches échouées"), icon: XCircle, value: d ? String(d.failedRuns) : null, hint: "À examiner si nécessaire", tone: "bg-rose-500/10 text-rose-400" },
    { label: t("Tokens consommés"), icon: Hash, value: u ? formatTokens(u.promptTokens + u.completionTokens) : null, hint: "Entrée + sortie", tone: "bg-violet-500/10 text-violet-400" },
    { label: t("Coût estimé"), icon: Coins, value: u ? formatUsd(u.costUsd) : null, hint: "Consommation OpenRouter", tone: "bg-amber-500/10 text-amber-400" },
    { label: t("Temps d'exécution"), icon: Timer, value: d ? formatDuration(d.totalExecutionMs) : null, hint: "Temps cumulé des missions", tone: "bg-cyan-500/10 text-cyan-400" },
  ];
  const loading = status.isPending || usage.isPending || dashboard.isPending;
  return <div className="space-y-6">
    <div className="page-heading">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] text-primary"><span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_currentColor]" />Centre de pilotage</div>
        <h2 className="text-xl font-semibold tracking-tight">{t("Vue d'ensemble")}</h2>
        <p className="text-sm text-muted-foreground">{t("État du runtime local, activité des agents et consommation OpenRouter.")}{" "}{t("Actualisation automatique toutes les 5 secondes.")}</p>
      </div>
      <div className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs text-emerald-400 sm:flex"><span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />Runtime local</div>
    </div>
    {status.isError && <ErrorState error={status.error} onRetry={() => void status.refetch()} />}
    {usage.isError && <ErrorState title="Consommation indisponible" error={usage.error} onRetry={() => void usage.refetch()} />}
    {dashboard.isError && <ErrorState title="Activité des agents indisponible" error={dashboard.error} onRetry={() => void dashboard.refetch()} />}
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold tracking-tight">{t("Indicateurs clés")}</h3><span className="text-[11px] text-muted-foreground">Actualisé automatiquement</span></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-4">{stats.map(stat => <StatCard key={stat.label} stat={stat} loading={loading} />)}</div>
    </section>
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2"><span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Activity className="size-4" /></span><h3 className="font-semibold">{t("Activité récente")}</h3></div>
          <p className="pl-10 text-xs text-muted-foreground">{d ? d.runningRuns + " exécution(s) en cours · 8 dernières exécutions maximum" : "Chargement de l'activité…"}</p>
        </div>
        <Link to="/agents" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-primary/5">{t("Gérer les agents")} <ArrowUpRight className="size-3.5" /></Link>
      </div>
      {dashboard.isPending ? <div className="space-y-3 p-5"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div> : d?.recentRuns.length ? (
        <div className="divide-y divide-border/60">{d.recentRuns.map(run => <div key={run.id} className="group flex flex-wrap items-start gap-3 px-5 py-4 transition-colors hover:bg-muted/20 sm:px-6">
          <span className={"mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl " + (run.status === "failed" ? "bg-rose-500/10 text-rose-400" : run.status === "running" ? "bg-emerald-500/10 text-emerald-400" : "bg-muted text-muted-foreground")}>{run.status === "failed" ? <XCircle className="size-4" /> : run.status === "running" ? <Activity className="size-4" /> : <Bot className="size-4" />}</span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">{run.agentName}</span><Badge variant={run.status === "failed" ? "destructive" : run.status === "running" ? "default" : "outline"}>{t(statusLabel(run.status))}</Badge></div>
            <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{run.mission}</p>
            <p className="text-[11px] text-muted-foreground">{new Date(run.startedAt).toLocaleString()} <span className="px-1 opacity-50">·</span> {run.modelId} <span className="px-1 opacity-50">·</span> {run.iterations} itération(s)</p>
          </div>
          <div className="ml-auto flex shrink-0 flex-col items-end gap-1 pt-0.5 text-xs tabular-nums"><span className="font-medium">{formatTokens(run.promptTokens + run.completionTokens)} tokens</span><span className="text-muted-foreground">{formatUsd(run.costUsd)}</span></div>
        </div>)}</div>
      ) : <div className="p-6"><EmptyState icon={Bot} title={t("Aucune exécution pour le moment")} description={<>{t("Créez un agent et lancez une mission pour afficher son activité ici. Configurez d'abord OpenRouter dans")} <Link to="/models" className="text-primary underline-offset-4 hover:underline">Models</Link>.</>} /></div>}
    </Card>
  </div>;
}
