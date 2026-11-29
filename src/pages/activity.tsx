import {useState} from "react";
import {useTranslation} from "@/lib/i18n";
import {useQuery} from "@tanstack/react-query";
import {Card} from "@/components/ui/card";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {security} from "@/services/security";
import {useAgents} from "@/hooks/use-agents";

export function ActivityPage(){
 const {t}=useTranslation();
 const agents=useAgents();
 const [agentId,setAgentId]=useState("");
 const [risk,setRisk]=useState("");
 const [outcome,setOutcome]=useState("");
 const [eventType,setEventType]=useState("");
 const [fromDate,setFromDate]=useState("");
 const [toDate,setToDate]=useState("");
 const [runId,setRunId]=useState("");
 const logs=useQuery({queryKey:["activity",agentId,risk,outcome,eventType,fromDate,toDate],queryFn:()=>security.activity({agentId:agentId||null,fromDate:fromDate?fromDate+"T00:00:00.000Z":null,toDate:toDate?toDate+"T23:59:59.999Z":null,eventType:eventType||null,riskLevel:risk||null,outcome:outcome||null}),refetchInterval:5000});
 const timeline=useQuery({queryKey:["activity","timeline",runId],queryFn:()=>security.timeline(runId),enabled:!!runId});
 return <div className="space-y-5"><div className="page-heading"><div><h2 className="text-xl font-semibold">{t("Activity")}</h2><p className="text-sm text-muted-foreground">{t("Journal d'audit persistant et chronologie des missions.")}</p></div></div>
  <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4"><div><Label>{t("Agent")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={agentId} onChange={e=>setAgentId(e.target.value)}><option value="">{t("Tous les agents")}</option>{(agents.data??[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div><div><Label>{t("Type d'événement")}</Label><Input className="mt-1" value={eventType} onChange={e=>setEventType(e.target.value)} placeholder="ex. tool.approval_requested"/></div>
  <div><Label>{t("Depuis")}</Label><Input className="mt-1" type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></div>
  <div><Label>{t("Jusqu'au")}</Label><Input className="mt-1" type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></div><div><Label>{t("Risque")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={risk} onChange={e=>setRisk(e.target.value)}><option value="">{t("Tous")}</option>{["low","medium","high","critical"].map(x=><option key={x}>{x}</option>)}</select></div><div><Label>{t("Résultat")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="">{t("Tous")}</option>{["success","failure","denied","info"].map(x=><option key={x}>{x}</option>)}</select></div></Card>
  <section className="space-y-2"><h3 className="font-semibold">{t("Journal d'audit")}</h3>{logs.isLoading&&<p className="text-sm text-muted-foreground">Chargement…</p>}{(logs.data??[]).map(e=><Card key={e.id} className="flex flex-wrap items-center gap-3 p-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{e.eventType}</p><p className="text-xs text-muted-foreground">{new Date(e.timestamp).toLocaleString()} · {e.agentId??"Système"} · {e.outcome}{e.riskLevel?" · "+e.riskLevel:""}</p></div>{e.runId&&<button className="text-xs text-primary underline" onClick={()=>setRunId(e.runId!)}>{t("Voir la timeline")}</button>}</Card>)}{logs.data?.length===0&&<Card className="p-5 text-center text-sm text-muted-foreground">{t("Aucun événement pour ces filtres.")}</Card>}</section>
  {runId&&<section className="space-y-2"><div className="flex items-center justify-between"><h3 className="font-semibold">Timeline · {runId.slice(0,8)}</h3><button className="text-xs underline" onClick={()=>setRunId("")}>{t("Fermer")}</button></div><Card className="space-y-3 p-4">{(timeline.data??[]).map(m=><div key={m.id} className="border-l-2 pl-3"><p className="text-xs text-muted-foreground">{m.sequence} · {m.role} · {new Date(m.timestamp).toLocaleString()}</p><p className="whitespace-pre-wrap break-words text-sm">{m.content}</p></div>)}</Card></section>}
 </div>;
}
