import {useState} from "react";
import {useTranslation} from "@/lib/i18n";
import {useQuery} from "@tanstack/react-query";
import {Activity,AlertTriangle,Clock,RefreshCw,Radio,Workflow,Zap,CheckCircle2} from "lucide-react";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {monitor} from "@/services/monitor";

const money=(n:number)=>"$"+n.toFixed(5);
function Metric({icon:Icon,label,value,detail,tone}:{icon:typeof Activity;label:string;value:string|number;detail:string;tone:string}){
 return <Card className="gap-3 p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{label}</span><span className={"flex size-9 items-center justify-center rounded-xl "+tone}><Icon className="size-[18px]"/></span></div><p className="text-2xl font-semibold tracking-tight tabular-nums">{value}</p><p className="text-[11px] text-muted-foreground">{detail}</p></Card>;
}
export function MonitorPage(){
 const {t}=useTranslation();
 const [group,setGroup]=useState<"agent"|"model"|"day">("agent");
 const [fromDate,setFromDate]=useState("");
 const [toDate,setToDate]=useState("");
 const live=useQuery({queryKey:["monitor","snapshot"],queryFn:monitor.snapshot,refetchInterval:1500});
 const usage=useQuery({queryKey:["monitor","usage",group,fromDate,toDate],queryFn:()=>monitor.usage(group,fromDate?fromDate+"T00:00:00Z":undefined,toDate?toDate+"T23:59:59.999Z":undefined),refetchInterval:15000});
 const data=live.data;
 return <div className="space-y-6">
  <div className="page-heading"><div className="space-y-2"><div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] text-primary"><Radio className="size-3.5"/> Supervision temps réel</div><h2 className="text-xl font-semibold tracking-tight">{t("Execution Monitor")}</h2><p className="text-sm text-muted-foreground">État des missions, appels outils et consommation. Actualisation automatique.</p></div><Button variant="outline" size="sm" onClick={()=>{void live.refetch();void usage.refetch();}} disabled={live.isFetching&&usage.isFetching}><RefreshCw className={"mr-1 size-4 "+(live.isFetching||usage.isFetching?"animate-spin":"")}/> Actualiser</Button></div>
  <div className="grid gap-3 sm:grid-cols-3">
   <Metric icon={Activity} label="Exécutions actives" value={data?.active.length??"—"} detail="Missions actuellement lancées" tone="bg-emerald-500/10 text-emerald-400"/>
   <Metric icon={Clock} label="Approbations en attente" value={data?.pendingApprovals??"—"} detail="Actions nécessitant une validation" tone="bg-amber-500/10 text-amber-400"/>
   <Metric icon={AlertTriangle} label="Erreurs · 24 h" value={data?.recentErrors??"—"} detail="Événements récents à examiner" tone="bg-rose-500/10 text-rose-400"/>
  </div>
  <section className="space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{t("Agents et missions en cours")}</h3><p className="mt-1 text-xs text-muted-foreground">Détails opérationnels des exécutions actives.</p></div><Badge variant="outline" className="gap-1.5"><span className="size-1.5 animate-pulse rounded-full bg-emerald-400"/> Live · 1,5 s</Badge></div>
   {live.isError&&<p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">Erreur de suivi : {String(live.error)}</p>}
   {(data?.active??[]).map(run=><Card key={run.runId} className="gap-4 p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Workflow className="size-5"/></span><div className="min-w-0"><div className="truncate font-semibold">{run.agentName}</div><div className="truncate text-xs text-muted-foreground">{run.modelId}</div></div></div><Badge variant={run.status==="running"?"default":"secondary"}>{run.status}</Badge></div>
    <div className="rounded-xl border border-border/60 bg-muted/20 px-3 py-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Mission</p><p className="mt-1 text-sm leading-relaxed">{run.mission}</p></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{[{label:"Étape",value:run.currentStep},{label:"Durée",value:Math.floor(run.elapsedMs/1000)+" s"},{label:"Itérations",value:String(run.iterations)},{label:"Appels IA",value:String(run.aiCalls)},{label:"Tokens",value:(run.promptTokens+run.completionTokens).toLocaleString()},{label:"Coût · outils",value:money(run.costUsd)+" · "+run.toolCalls}].map(item=><div key={item.label} className="min-w-0 rounded-lg bg-muted/35 px-3 py-2"><p className="text-[10px] text-muted-foreground">{item.label}</p><p className="mt-1 truncate text-xs font-semibold tabular-nums" title={item.value}>{item.value}</p></div>)}</div>
    {(run.latestTool||run.pendingApprovals>0)&&<div className="flex flex-wrap items-center gap-2 text-xs"><Zap className="size-3.5 text-primary"/>{run.latestTool&&<span className="text-muted-foreground">Dernier outil : <strong className="font-medium text-foreground">{run.latestTool}</strong></span>}{run.pendingApprovals>0&&<Badge variant="outline">{run.pendingApprovals} approbation(s)</Badge>}</div>}
    {run.latestError&&<p className="rounded-lg bg-destructive/5 p-2 text-xs text-destructive">{run.latestError}</p>}
    <p className="text-[11px] text-muted-foreground">Démarrée le {new Date(run.startedAt).toLocaleString()}</p>
   </Card>)}
   {live.isSuccess&&data?.active.length===0&&<Card className="flex flex-col items-center gap-2 p-8 text-center"><span className="flex size-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400"><CheckCircle2 className="size-5"/></span><p className="font-medium">{t("Aucune exécution active.")}</p><p className="text-xs text-muted-foreground">Les nouvelles missions apparaîtront ici dès leur démarrage.</p></Card>}
  </section>
  <section className="space-y-3">
   <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-semibold">{t("Statistiques et coûts")}</h3><p className="mt-1 text-xs text-muted-foreground">Agrégats basés sur les données de consommation enregistrées.</p></div><div className="flex flex-wrap items-center gap-2"><input aria-label="Date de début" type="date" className="h-9 rounded-lg border bg-background px-2 text-xs" value={fromDate} onChange={e=>setFromDate(e.target.value)}/><input aria-label="Date de fin" type="date" className="h-9 rounded-lg border bg-background px-2 text-xs" value={toDate} onChange={e=>setToDate(e.target.value)}/><select aria-label="Regrouper les statistiques" className="h-9 rounded-lg border bg-background px-3 text-sm" value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="agent">Par agent</option><option value="model">Par modèle</option><option value="day">Par jour</option></select></div></div>
   {usage.isError&&<p role="alert" className="text-sm text-destructive">Erreur statistiques : {String(usage.error)}</p>}
   <Card className="gap-0 overflow-hidden p-0">
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-3 border-b bg-muted/25 px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:px-5"><span>{group==="agent"?"Agent":group==="model"?"Modèle":"Jour"}</span><span>Requêtes</span><span>Tokens</span><span>Coût</span></div>
    {(usage.data??[]).map(row=><div key={row.groupKey} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-3 border-b border-border/50 px-4 py-3 text-xs last:border-0 sm:px-5"><span className="truncate font-medium" title={row.groupKey}>{row.groupKey}</span><span className="tabular-nums text-muted-foreground">{row.requests}</span><span className="tabular-nums text-muted-foreground">{(row.promptTokens+row.completionTokens).toLocaleString()}</span><span className="font-semibold tabular-nums">{money(row.costUsd)}</span></div>)}
    {usage.isSuccess&&usage.data.length===0&&<p className="p-8 text-center text-sm text-muted-foreground">Aucune consommation enregistrée sur cette période.</p>}
    {usage.isPending&&<div className="p-8 text-center text-sm text-muted-foreground">Chargement des statistiques…</div>}
   </Card>
  </section>
 </div>;
}
