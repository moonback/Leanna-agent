import { useState } from "react";
import { Activity, ShieldCheck } from "lucide-react";
import { useTranslation } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { security } from "@/services/security";
import { useAgents } from "@/hooks/use-agents";

export function ActivityPage() {
  const { t } = useTranslation();
  const agents = useAgents();
  const [agentId, setAgentId] = useState("");
  const [risk, setRisk] = useState("");
  const [outcome, setOutcome] = useState("");
  const [eventType, setEventType] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [runId, setRunId] = useState("");
  const logs = useQuery({
    queryKey: ["activity", agentId, risk, outcome, eventType, fromDate, toDate],
    queryFn: () => security.activity({
      agentId: agentId || null,
      fromDate: fromDate ? fromDate + "T00:00:00.000Z" : null,
      toDate: toDate ? toDate + "T23:59:59.999Z" : null,
      eventType: eventType || null,
      riskLevel: risk || null,
      outcome: outcome || null,
    }),
    refetchInterval: 5000,
  });
  const timeline = useQuery({
    queryKey: ["activity", "timeline", runId],
    queryFn: () => security.timeline(runId),
    enabled: !!runId,
  });

  return (
    <div className="space-y-5">
      <div className="page-heading">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-primary">
            <span className="size-1.5 rounded-full bg-primary shadow-[0_0_10px_currentColor]" />
            Traçabilité & sécurité
          </div>
          <h2 className="text-xl font-semibold">{t("Activity")}</h2>
          <p className="text-sm text-muted-foreground">{t("Journal d'audit persistant et chronologie des missions.")}</p>
        </div>
        <Badge variant="outline" className="hidden gap-1.5 sm:inline-flex">
          <Activity className="size-3" /> Actualisation · 5 s
        </Badge>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><Label>{t("Agent")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={agentId} onChange={e => setAgentId(e.target.value)}><option value="">{t("Tous les agents")}</option>{(agents.data ?? []).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div><Label>{t("Type d'événement")}</Label><Input className="mt-1" value={eventType} onChange={e => setEventType(e.target.value)} placeholder="ex. tool.approval_requested" /></div>
        <div><Label>{t("Depuis")}</Label><Input className="mt-1" type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></div>
        <div><Label>{t("Jusqu'au")}</Label><Input className="mt-1" type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></div>
        <div><Label>{t("Risque")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={risk} onChange={e => setRisk(e.target.value)}><option value="">{t("Tous")}</option>{["low", "medium", "high", "critical"].map(x => <option key={x}>{x}</option>)}</select></div>
        <div><Label>{t("Résultat")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={outcome} onChange={e => setOutcome(e.target.value)}><option value="">{t("Tous")}</option>{["success", "failure", "denied", "info"].map(x => <option key={x}>{x}</option>)}</select></div>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div><h3 className="text-sm font-semibold tracking-tight">{t("Journal d'audit")}</h3><p className="mt-1 text-xs text-muted-foreground">Événements enregistrés par le runtime.</p></div>
          {logs.data && <Badge variant="secondary">{logs.data.length} événement(s)</Badge>}
        </div>
        {logs.isError && <ErrorState error={logs.error} />}
        {logs.isLoading && <div className="space-y-2"><Skeleton className="h-[68px] w-full" /><Skeleton className="h-[68px] w-full" /><Skeleton className="h-[68px] w-full" /></div>}
        {(logs.data ?? []).map(e => (
          <Card key={e.id} className="group flex flex-wrap items-center gap-3 p-3 transition-colors hover:border-primary/25 sm:p-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Activity className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-medium">{e.eventType}</p>
              <p className="mt-1 text-xs text-muted-foreground">{new Date(e.timestamp).toLocaleString()} · {e.agentId ?? "Système"}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={e.outcome === "failure" || e.outcome === "denied" ? "destructive" : "outline"}>{e.outcome}</Badge>
              {e.riskLevel && <Badge variant={e.riskLevel === "critical" || e.riskLevel === "high" ? "destructive" : "secondary"}>{e.riskLevel}</Badge>}
              {e.runId && <button className="rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10" onClick={() => setRunId(e.runId!)}>{t("Voir la timeline")}</button>}
            </div>
          </Card>
        ))}
        {logs.isSuccess && logs.data.length === 0 && (
          <EmptyState icon={ShieldCheck} title={t("Aucun événement à afficher")} description={t("Aucune activité ne correspond aux filtres sélectionnés. Le journal se met à jour automatiquement.")} />
        )}
      </section>

      {runId && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Timeline · {runId.slice(0, 8)}</h3><p className="mt-1 text-xs text-muted-foreground">Chronologie détaillée de cette mission.</p></div><button className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setRunId("")}>{t("Fermer")}</button></div>
          {timeline.isError && <ErrorState error={timeline.error} />}
          {timeline.isLoading && <Card className="space-y-3 p-4"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></Card>}
          {timeline.isSuccess && (
            <Card className="space-y-3 p-4">
              {timeline.data.length === 0 ? <EmptyState icon={Activity} title="Aucune étape détaillée" description="Cette mission ne contient pas encore d'événement dans sa chronologie." /> : timeline.data.map(m => (
                <div key={m.id} className="relative border-l-2 border-primary/25 py-1 pl-4 before:absolute before:-left-[5px] before:top-2 before:size-2 before:rounded-full before:bg-primary/70">
                  <p className="text-[11px] text-muted-foreground">{m.sequence} · {m.role} · {new Date(m.timestamp).toLocaleString()}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{m.content}</p>
                </div>
              ))}
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
