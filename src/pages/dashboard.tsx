import { Activity, Bot, CheckCircle2, Coins, Hash, Timer, XCircle, type LucideIcon } from "lucide-react";
import { Link } from "react-router";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSystemStatus } from "@/hooks/use-system-status";

interface Stat {
  label: string;
  icon: LucideIcon;
  /** null = metric not tracked yet (module ships in a later phase). */
  value: string | null;
}

function StatCard({ stat, loading }: { stat: Stat; loading: boolean }) {
  return (
    <Card className="gap-2 p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        {stat.label}
        <stat.icon className="size-4" aria-hidden />
      </div>
      {loading ? (
        <Skeleton className="h-7 w-16" />
      ) : (
        <p className="text-2xl font-semibold tabular-nums" title={stat.value === null ? "Non suivi avant la Phase 3" : undefined}>
          {stat.value ?? "—"}
        </p>
      )}
    </Card>
  );
}

export function DashboardPage() {
  const status = useSystemStatus();
  const agents = status.data?.agentCount;

  // Only agentCount comes from SQLite today; run metrics are recorded from Phase 3 on.
  const stats: Stat[] = [
    { label: "Agents configurés", icon: Bot, value: agents != null ? String(agents) : null },
    { label: "Agents actifs", icon: Activity, value: null },
    { label: "Tâches terminées", icon: CheckCircle2, value: null },
    { label: "Tâches échouées", icon: XCircle, value: null },
    { label: "Tokens consommés", icon: Hash, value: null },
    { label: "Coût estimé", icon: Coins, value: null },
    { label: "Temps d'exécution", icon: Timer, value: null },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">Vue d'ensemble</h2>
        <p className="text-sm text-muted-foreground">
          Statistiques issues de la base SQLite locale. « — » indique une métrique pas encore suivie.
        </p>
      </div>

      {status.isError && <ErrorState error={status.error} onRetry={() => void status.refetch()} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <StatCard key={s.label} stat={s} loading={status.isPending} />
        ))}
      </div>

      <EmptyState
        icon={Bot}
        title="Aucune exécution pour le moment"
        description={
          <>
            L'activité récente, les agents actifs, les dernières exécutions et les approbations en
            attente apparaîtront ici dès que les agents seront disponibles (Phase 3). Configurez
            d'abord OpenRouter dans <Link to="/models" className="text-primary underline-offset-4 hover:underline">Models</Link> (Phase 2).
          </>
        }
      />
    </div>
  );
}
