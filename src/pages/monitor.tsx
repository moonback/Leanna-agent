import {useState} from "react";
import {useTranslation} from "@/lib/i18n";
import {useQuery} from "@tanstack/react-query";
import {Activity,AlertTriangle,Clock,Coins,RefreshCw} from "lucide-react";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {monitor} from "@/services/monitor";

const money=(n:number)=>"$"+n.toFixed(5);
export function MonitorPage(){
 const {t}=useTranslation();
 const [group,setGroup]=useState<"agent"|"model"|"day">("agent");
 const [fromDate,setFromDate]=useState("");
 const [toDate,setToDate]=useState("");
 const live=useQuery({queryKey:["monitor","snapshot"],queryFn:monitor.snapshot,refetchInterval:1500});
 const usage=useQuery({queryKey:["monitor","usage",group,fromDate,toDate],queryFn:()=>monitor.usage(group,fromDate?`${fromDate}T00:00:00Z`:undefined,toDate?`${toDate}T23:59:59.999Z`:undefined),refetchInterval:15000});
 const data=live.data;
 return <div className="space-y-5">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{t("Execution Monitor")}</h2><p className="text-sm text-muted-foreground">État des missions, appels outils et consommation. Actualisation automatique.</p></div><Button variant="outline" size="sm" onClick={()=>{void live.refetch();void usage.refetch();}}><RefreshCw/> Actualiser</Button></div>
  <div className="grid gap-3 sm:grid-cols-3"><Card className="gap-1 p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Activity className="size-4"/> Exécutions actives</div><p className="text-2xl font-semibold tabular-nums">{data?.active.length??"—"}</p></Card><Card className="gap-1 p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock className="size-4"/> Approbations en attente</div><p className="text-2xl font-semibold tabular-nums">{data?.pendingApprovals??"—"}</p></Card><Card className="gap-1 p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground"><AlertTriangle className="size-4"/> Erreurs · 24 h</div><p className="text-2xl font-semibold tabular-nums">{data?.recentErrors??"—"}</p></Card></div>
  <section className="space-y-3"><div className="flex items-center justify-between"><h3 className="font-semibold">{t("Agents et missions en cours")}</h3><Badge variant="outline">Live · 1,5 s</Badge></div>
   {live.isError&&<p className="text-sm text-destructive">Erreur de suivi : {String(live.error)}</p>}
   {(data?.active??[]).map(run=><Card key={run.runId} className="gap-3 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><div className="font-medium">{run.agentName}</div><div className="text-xs text-muted-foreground">{run.modelId}</div></div><Badge variant={run.status==="running"?"default":"secondary"}>{run.status}</Badge></div><p className="text-sm">{run.mission}</p><div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-6"><div>{run.currentStep}</div><div>{Math.floor(run.elapsedMs/1000)} s écoulées</div><div>{run.iterations} itération(s)</div><div>{run.aiCalls} appel(s) IA</div><div>{run.promptTokens+run.completionTokens} tokens</div><div>{money(run.costUsd)} · {run.toolCalls} outil(s)</div></div>{(run.latestTool||run.pendingApprovals>0)&&<div className="flex flex-wrap gap-2 text-xs"><span>Dernier outil : {run.latestTool??"—"}</span>{run.pendingApprovals>0&&<Badge variant="outline">{run.pendingApprovals} approbation(s)</Badge>}</div>}{run.latestError&&<p className="text-xs text-destructive">{run.latestError}</p>}<p className="text-[11px] text-muted-foreground">Démarrée : {new Date(run.startedAt).toLocaleString()}</p></Card>)}
   {live.isSuccess&&data?.active.length===0&&<Card className="p-7 text-center text-sm text-muted-foreground">{t("Aucune exécution active.")}</Card>}
  </section>
  <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{t("Statistiques et coûts")}</h3><p className="text-xs text-muted-foreground">Agrégats basés sur les données de consommation enregistrées.</p></div><div className="flex flex-wrap items-center gap-2"><input aria-label="Date de début" type="date" className="h-9 rounded-md border bg-background px-2 text-xs" value={fromDate} onChange={e=>setFromDate(e.target.value)}/><input aria-label="Date de fin" type="date" className="h-9 rounded-md border bg-background px-2 text-xs" value={toDate} onChange={e=>setToDate(e.target.value)}/><Coins className="size-4 text-muted-foreground"/><select className="h-9 rounded-md border bg-background px-3 text-sm" value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="agent">Par agent</option><option value="model">Par modèle</option><option value="day">Par jour</option></select></div></div>
   {usage.isError&&<p className="text-sm text-destructive">Erreur statistiques : {String(usage.error)}</p>}
   <Card className="overflow-hidden p-0"><div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-3 border-b px-4 py-2 text-xs font-medium text-muted-foreground"><span>{group==="agent"?"Agent":group==="model"?"Modèle":"Jour"}</span><span>Requêtes</span><span>Tokens</span><span>Coût</span></div>{(usage.data??[]).map(row=><div key={row.groupKey} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-3 border-b px-4 py-3 text-xs last:border-0"><span className="truncate" title={row.groupKey}>{row.groupKey}</span><span className="tabular-nums">{row.requests}</span><span className="tabular-nums">{row.promptTokens+row.completionTokens}</span><span className="tabular-nums">{money(row.costUsd)}</span></div>)}{usage.isSuccess&&usage.data.length===0&&<p className="p-6 text-center text-sm text-muted-foreground">Aucune consommation enregistrée sur cette période.</p>}</Card>
  </section>
 </div>;
}
