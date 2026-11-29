import {useState} from "react";
import {useTranslation} from "@/lib/i18n";
import {Copy,Play,Pause,Square,Plus,Trash2,Edit3,History} from "lucide-react";
import {toast} from "sonner";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {useModels} from "@/hooks/use-openrouter";
import {useAgents,useAgentHistory,useAgentMutations} from "@/hooks/use-agents";
import {agents as api} from "@/services/agents";
import type {Agent,AgentInput,RunEvent} from "@/types/agents";
const blank=(modelId:string):AgentInput=>({name:"Nouvel agent",description:"",systemPrompt:"Tu es un agent utile, précis et prudent. Décompose la mission en étapes et indique clairement quand elle est terminée.",modelId,temperature:0.7,maxTokens:4096,timeoutSecs:300,maxIterations:5,budgetUsd:1});
export function AgentsPage(){
 const {t}=useTranslation();
 const list=useAgents(),models=useModels(),mutations=useAgentMutations();
 const [editing,setEditing]=useState<Agent|null>(null),[draft,setDraft]=useState<AgentInput|null>(null);
 const [mission,setMission]=useState(""),[selected,setSelected]=useState<string|null>(null),[runId,setRunId]=useState<string|null>(null);
 const [live,setLive]=useState(""),[step,setStep]=useState("En attente"),[usage,setUsage]=useState({promptTokens:0,completionTokens:0,costUsd:0});
 const history=useAgentHistory(selected);
 const begin=(agent?:Agent)=>{setEditing(agent??null);setDraft(agent?{name:agent.name,description:agent.description,systemPrompt:agent.systemPrompt,modelId:agent.modelId,temperature:agent.temperature,maxTokens:agent.maxTokens,timeoutSecs:agent.timeoutSecs,maxIterations:agent.maxIterations,budgetUsd:agent.budgetUsd}:blank(models.data?.find(m=>m.isDefault)?.id??models.data?.[0]?.id??""));};
 const save=()=>{if(!draft||!draft.modelId){toast.error(t("Choisissez un modèle dans Models"));return;}if(editing)mutations.update.mutate({id:editing.id,input:draft},{onSuccess:()=>setDraft(null)});else mutations.create.mutate(draft,{onSuccess:()=>setDraft(null)});};
 const start=async(agent:Agent)=>{if(!mission.trim()){toast.error(t("Saisissez une mission"));return;}setSelected(agent.id);setRunId(null);setLive("");setStep("Démarrage");setUsage({promptTokens:0,completionTokens:0,costUsd:0});try{await api.run(agent.id,mission,(e:RunEvent)=>{if(e.type==="step"){setRunId(e.runId);setStep(e.message);}if(e.type==="delta")setLive(v=>v+e.text);if(e.type==="usage")setUsage({promptTokens:e.promptTokens,completionTokens:e.completionTokens,costUsd:e.costUsd});if(e.type==="finished"){setStep(e.status);setRunId(null);void list.refetch();void history.refetch();if(e.error)toast.error(e.error);}});setMission("");}catch(e){toast.error("Exécution impossible",{description:String(e)});}finally{void list.refetch();}};
 return <div className="space-y-6">
  <div className="flex items-start justify-between"><div><h2 className="text-xl font-semibold">{t("Agents")}</h2><p className="text-sm text-muted-foreground">{t("Configurez des agents, leurs permissions et leurs outils depuis Tools.")}</p></div><Button onClick={()=>begin()}><Plus/> {t("Nouvel agent")}</Button></div>
  {list.isError&&<p className="text-sm text-destructive">Impossible de charger les agents : {String(list.error)}</p>}
  {draft&&<Card className="space-y-4 p-5"><div className="flex justify-between"><h3 className="font-semibold">{editing?"Modifier l'agent":"Créer un agent"}</h3><Button variant="ghost" onClick={()=>setDraft(null)}>Fermer</Button></div>
   <div className="grid gap-3 md:grid-cols-2"><div><Label>{t("Nom")}</Label><Input value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></div><div><Label>{t("Modèle")}</Label><select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={draft.modelId} onChange={e=>setDraft({...draft,modelId:e.target.value})}>{(models.data??[]).map(m=><option key={m.id} value={m.id}>{m.name} · {m.id}</option>)}</select></div></div>
   <div><Label>{t("Description")}</Label><Input value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></div>
   <div><Label>{t("Instructions système")}</Label><Textarea rows={5} value={draft.systemPrompt} onChange={e=>setDraft({...draft,systemPrompt:e.target.value})}/></div>
   <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{([["Température","temperature",0,2,.1],["Tokens max.","maxTokens",1,100000,1],["Timeout (s)","timeoutSecs",1,86400,1],["Itérations max.","maxIterations",1,50,1],["Budget ($)","budgetUsd",0,1000,.1]] as const).map(([label,key,min,max,step])=><div key={key}><Label>{label}</Label><Input type="number" min={min} max={max} step={step} value={draft[key]} onChange={e=>setDraft({...draft,[key]:Number(e.target.value)})}/></div>)}</div>
   <p className="text-xs text-muted-foreground">Toutes les permissions restent refusées par défaut. Aucun outil n'est exposé au runtime de cette phase.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setDraft(null)}>Annuler</Button><Button onClick={save} disabled={mutations.create.isPending||mutations.update.isPending}>Enregistrer</Button></div>
  </Card>}
  <div className="grid gap-3">{(list.data??[]).map(a=><Card key={a.id} className="gap-3 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2"><h3 className="font-medium">{a.name}</h3><Badge variant={a.status==="running"?"default":"outline"}>{a.status}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{a.description||a.modelId}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{a.modelId} · {a.maxIterations} itérations · ${a.budgetUsd.toFixed(2)}</p></div><div className="flex flex-wrap gap-1"><Button size="sm" variant="ghost" onClick={()=>begin(a)}><Edit3/> {t("Modifier")}</Button><Button size="sm" variant="ghost" onClick={()=>mutations.duplicate.mutate(a.id)}><Copy/> {t("Dupliquer")}</Button><Button size="sm" variant="ghost" onClick={()=>{setSelected(a.id);void history.refetch();}}><History/> {t("Historique")}</Button><Button size="sm" variant="ghost" onClick={()=>{if(confirm("Supprimer cet agent et son historique ?"))mutations.remove.mutate(a.id);}}><Trash2/></Button></div></div>
   <div className="flex flex-col gap-2 sm:flex-row"><Input className="flex-1" placeholder={t("Décrivez la mission à exécuter…")} value={selected===a.id?mission:undefined} onChange={e=>{setSelected(a.id);setMission(e.target.value);}}/><Button size="sm" onClick={()=>start(a)} disabled={a.status==="running"}><Play/> {t("Lancer")}</Button></div>
   {selected===a.id&&<div className="space-y-2 rounded-md border bg-muted/30 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-medium">{step}</span><span className="text-xs text-muted-foreground">{usage.promptTokens+usage.completionTokens} tokens · ${usage.costUsd.toFixed(5)}</span></div>{runId&&<div className="flex gap-2">{step==="En pause"?<Button size="sm" variant="outline" onClick={()=>api.resume(runId).then(()=>setStep("Reprise"))}><Play/> Reprendre</Button>:<Button size="sm" variant="outline" onClick={()=>api.pause(runId).then(()=>setStep("En pause"))}><Pause/> Pause</Button>}<Button size="sm" variant="destructive" onClick={()=>api.stop(runId).then(()=>setStep("Arrêt demandé"))}><Square/> Arrêter</Button></div>}<pre className="max-h-56 overflow-auto whitespace-pre-wrap text-xs">{live||"En attente de la réponse du modèle…"}</pre></div>}
  </Card>)}</div>
  {list.data?.length===0&&<Card className="p-8 text-center text-sm text-muted-foreground">Aucun agent. Créez votre premier agent pour démarrer.</Card>}
  {selected&&<Card className="space-y-3 p-4"><h3 className="font-semibold">{t("Historique des exécutions")}</h3>{(history.data??[]).length===0?<p className="text-sm text-muted-foreground">Aucune exécution enregistrée.</p>:history.data?.map(r=><div key={r.id} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm"><div><Badge variant="outline">{r.status}</Badge> <span>{r.mission}</span><p className="text-xs text-muted-foreground">{r.startedAt} · {r.iterations} itérations · {r.promptTokens+r.completionTokens} tokens</p></div><span className="font-mono text-xs">${r.costUsd.toFixed(5)}</span></div>)}</Card>}
 </div>;
}
