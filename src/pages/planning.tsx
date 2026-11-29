import {useEffect,useMemo,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Activity,AlertTriangle,CheckCircle2,Clock,RefreshCw,ShieldAlert,Workflow} from "lucide-react";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {useAgents} from "@/hooks/use-agents";
import {agents} from "@/services/agents";
import {security} from "@/services/security";

type ToolCall={id?:string;function?:{name?:string;arguments?:string}};
type TimelineMessage={id:string;sequence:number;role:string;content:string;timestamp:string;toolCalls?:string|null;toolCallId?:string|null;name?:string|null};
type GraphNode={id:string;title:string;description:string;kind:"mission"|"step"|"tool";status:"completed"|"running"|"blocked"|"failed"|"waiting";depth:number;timestamp?:string;dependsOn?:string};

function parseObject(value:string):Record<string,unknown>|null{try{const parsed=JSON.parse(value);return parsed&&typeof parsed==="object"?parsed as Record<string,unknown>:null;}catch{return null;}}
function short(value:string,max=180){const normalized=value.replace(/\s+/g," ").trim();return normalized.length>max?normalized.slice(0,max-1)+"…":normalized;}
function buildGraph(messages:TimelineMessage[],runStatus:string):GraphNode[]{
 const ordered=[...messages].sort((a,b)=>a.sequence-b.sequence);
 const mission=ordered.find(message=>message.role==="user");
 const nodes:GraphNode[]=[{id:"mission",title:"Mission",description:short(mission?.content??"Mission sans description",220),kind:"mission",status:"completed",depth:0,timestamp:mission?.timestamp}];
 const toolResults=new Map(ordered.filter(message=>message.role==="tool"&&message.toolCallId).map(message=>[message.toolCallId!,message]));
 let previousStep="mission";
 let stepNumber=0;
 for(const message of ordered.filter(item=>item.role==="assistant")){
  const calls=message.toolCalls?parseObjectArray(message.toolCalls):[];
  if(message.content.trim()||calls.length){
   stepNumber+=1;
   const stepId="step-"+message.id;
   const isLast=message.id===ordered.filter(item=>item.role==="assistant").map(item=>item.id).slice(-1)[0];
   nodes.push({id:stepId,title:"Étape "+stepNumber,description:short(message.content||"Décision et orchestration des outils",180),kind:"step",status:isLast&&runStatus==="running"?"running":isLast&&runStatus==="failed"?"failed":"completed",depth:1,timestamp:message.timestamp,dependsOn:previousStep});
   previousStep=stepId;
   for(const call of calls){
    const result=call.id?toolResults.get(call.id):undefined;
    const parsed=result?parseObject(result.content):null;
    const error=typeof parsed?.error==="string"?parsed.error:"";
    const blocked=error.toLocaleLowerCase().includes("approbation manuelle requise")||error.toLocaleLowerCase().includes("pending approval");
    const status:GraphNode["status"]=blocked?"blocked":error?"failed":result?"completed":runStatus==="running"?"running":"waiting";
    nodes.push({id:"tool-"+(call.id??nodes.length),title:call.function?.name??"Outil",description:blocked?"En attente d'une approbation":error?short(error,160):result?short(result.content,160):short(call.function?.arguments??"Appel en cours",160),kind:"tool",status,depth:2,timestamp:result?.timestamp??message.timestamp,dependsOn:stepId});
   }
  }
 }
 if(nodes.length===1&&runStatus==="running")nodes.push({id:"step-live",title:"Analyse en cours",description:"Le modèle prépare la première étape.",kind:"step",status:"running",depth:1});
 return nodes;
}
function parseObjectArray(value:string):ToolCall[]{try{const parsed=JSON.parse(value);return Array.isArray(parsed)?parsed as ToolCall[]:[];}catch{return[];}}
const statusLabel:Record<GraphNode["status"],string>={completed:"Terminée",running:"En cours",blocked:"Bloquée",failed:"Échec",waiting:"En attente"};
const statusClass:Record<GraphNode["status"],string>={completed:"border-emerald-500/40 bg-emerald-500/5",running:"border-primary/50 bg-primary/5",blocked:"border-amber-500/50 bg-amber-500/5",failed:"border-destructive/50 bg-destructive/5",waiting:"border-border bg-muted/30"};

export function PlanningPage(){
 const agentsQuery=useAgents();
 const [agentId,setAgentId]=useState("");
 const [runId,setRunId]=useState("");
 const history=useQuery({queryKey:["planning","history",agentId],queryFn:()=>agents.history(agentId),enabled:!!agentId,refetchInterval:2500});
 const timeline=useQuery({queryKey:["planning","timeline",runId],queryFn:()=>security.timeline(runId),enabled:!!runId,refetchInterval:1500});
 const runs=history.data??[];
 useEffect(()=>{if(!agentId&&agentsQuery.data?.length)setAgentId(agentsQuery.data[0]?.id??"");},[agentId,agentsQuery.data]);
 useEffect(()=>{if(runs.length&&(!runId||!runs.some(run=>run.id===runId)))setRunId(runs[0]?.id??"");if(!runs.length)setRunId("");},[runs,runId]);
 const selectedRun=runs.find(run=>run.id===runId);
 const graph=useMemo(()=>buildGraph((timeline.data??[]) as TimelineMessage[],selectedRun?.status??"unknown"),[timeline.data,selectedRun?.status]);
 const actionable=graph.filter(node=>node.kind!=="mission");
 const completed=actionable.filter(node=>node.status==="completed").length;
 const progress=selectedRun?.status==="completed"?100:actionable.length?Math.min(99,Math.round(completed/actionable.length*100)):0;
 const blocked=graph.filter(node=>node.status==="blocked"||node.status==="failed");
 const agentName=agentsQuery.data?.find(agent=>agent.id===agentId)?.name??"Agent";
 return <div className="space-y-5">
  <div className="page-heading"><div><div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><Workflow className="size-3.5"/>Planification visuelle</div><h2 className="text-xl font-semibold">Graphe des missions</h2><p className="text-sm text-muted-foreground">Étapes observées, dépendances d'exécution, blocages et progression.</p></div><Button size="sm" variant="outline" onClick={()=>{void history.refetch();void timeline.refetch();}} disabled={history.isFetching||timeline.isFetching}><RefreshCw/> Actualiser</Button></div>
  <Card className="grid gap-3 p-4 sm:grid-cols-2"><div><label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="planning-agent">Agent</label><select id="planning-agent" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={agentId} onChange={event=>{setAgentId(event.target.value);setRunId("");}}><option value="">Sélectionner un agent</option>{(agentsQuery.data??[]).map(agent=><option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></div><div><label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="planning-run">Mission</label><select id="planning-run" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={runId} onChange={event=>setRunId(event.target.value)} disabled={!runs.length}><option value="">Sélectionner une mission</option>{runs.map(run=><option key={run.id} value={run.id}>{run.status.toUpperCase()} · {short(run.mission,65)} · {new Date(run.startedAt).toLocaleString()}</option>)}</select></div></Card>
  {agentsQuery.isError&&<p role="alert" className="text-sm text-destructive">Chargement des agents impossible : {String(agentsQuery.error)}</p>}
  {history.isError&&<p role="alert" className="text-sm text-destructive">Chargement de l'historique impossible : {String(history.error)}</p>}
  {!agentId&&<Card className="p-8 text-center text-sm text-muted-foreground">Créez ou sélectionnez un agent pour afficher ses missions.</Card>}
  {agentId&&history.isSuccess&&!runs.length&&<Card className="p-8 text-center text-sm text-muted-foreground">Aucune mission enregistrée pour {agentName}.</Card>}
  {selectedRun&&<><div className="grid gap-3 sm:grid-cols-4"><Card className="gap-1 p-3"><span className="text-xs text-muted-foreground">État</span><div><Badge variant={selectedRun.status==="completed"?"default":selectedRun.status==="failed"?"destructive":"outline"}>{selectedRun.status}</Badge></div></Card><Card className="gap-1 p-3"><span className="text-xs text-muted-foreground">Progression des étapes</span><p className="text-2xl font-semibold tabular-nums">{progress}%</p></Card><Card className="gap-1 p-3"><span className="text-xs text-muted-foreground">Étapes / outils</span><p className="text-2xl font-semibold tabular-nums">{actionable.length}</p></Card><Card className="gap-1 p-3"><span className="text-xs text-muted-foreground">Blocages</span><p className="text-2xl font-semibold tabular-nums">{blocked.length}</p></Card></div>
   <Card className="space-y-3 p-4"><div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">{agentName} · Graphe d'exécution</h3><p className="text-xs text-muted-foreground">Mission démarrée le {new Date(selectedRun.startedAt).toLocaleString()}</p></div><Badge variant="outline"><Activity className="mr-1 size-3"/> {selectedRun.iterations} itération(s)</Badge></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{width:progress+"%"}}/></div>
    {timeline.isLoading&&<p className="text-sm text-muted-foreground">Chargement de la chronologie…</p>}
    {timeline.isError&&<p role="alert" className="text-sm text-destructive">Impossible de charger le graphe : {String(timeline.error)}</p>}
    {timeline.isSuccess&&<div className="space-y-2">{graph.map((node,index)=><div key={node.id} className={node.depth===2?"ml-5 border-l-2 border-dashed pl-4 sm:ml-10":""}><div className={"flex items-start gap-3 rounded-lg border p-3 "+statusClass[node.status]}><div className="mt-0.5 shrink-0">{node.status==="completed"?<CheckCircle2 className="size-4 text-emerald-600"/>:node.status==="blocked"?<ShieldAlert className="size-4 text-amber-600"/>:node.status==="failed"?<AlertTriangle className="size-4 text-destructive"/>:node.status==="running"?<Activity className="size-4 text-primary"/>:<Clock className="size-4 text-muted-foreground"/>}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-medium">{node.title}</span><Badge variant="outline">{statusLabel[node.status]}</Badge>{node.kind==="tool"&&<Badge variant="secondary">Outil</Badge>}</div><p className="mt-1 break-words text-xs text-muted-foreground">{node.description}</p>{node.dependsOn&&<p className="mt-1 text-[10px] text-muted-foreground">Dépend de : {node.dependsOn==="mission"?"Mission":node.dependsOn.startsWith("step-")?"Étape précédente":"Étape"}</p>}{node.timestamp&&<p className="mt-1 text-[10px] text-muted-foreground">{new Date(node.timestamp).toLocaleTimeString()}</p>}</div></div>{index<graph.length-1&&node.depth!==2&&<div className="ml-5 h-3 border-l border-dashed border-muted-foreground/50"/>}</div>)}</div>}
    {!timeline.isLoading&&timeline.isSuccess&&graph.length===1&&<p className="text-sm text-muted-foreground">Aucune étape détaillée n'est encore disponible.</p>}
    <div className="flex flex-wrap gap-3 border-t pt-3 text-xs text-muted-foreground"><span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-emerald-600"/> Terminée</span><span className="flex items-center gap-1"><Activity className="size-3 text-primary"/> En cours</span><span className="flex items-center gap-1"><ShieldAlert className="size-3 text-amber-600"/> Bloquée</span><span className="flex items-center gap-1"><AlertTriangle className="size-3 text-destructive"/> Échec</span></div>
   </Card>
   {blocked.length>0&&<Card className="border-amber-500/40 p-4"><div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 text-amber-600"/><div><h3 className="text-sm font-semibold">Points nécessitant une intervention</h3>{blocked.map(node=><p key={node.id} className="mt-1 text-xs text-muted-foreground">{node.title} : {node.description}</p>)}</div></div></Card>}
   <p className="text-xs text-muted-foreground">Le graphe est reconstruit à partir des messages et appels d'outils réellement enregistrés. Les liens représentent l'ordre d'exécution observé ; ils ne prétendent pas représenter des dépendances prédictives que le runtime n'a pas déclarées.</p>
  </>}
 </div>;
}
