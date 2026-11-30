import {useEffect,useMemo,useState} from "react";
import {useLocation} from "react-router";
import {useTranslation} from "@/lib/i18n";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {BrainCircuit,Pencil,Plus,Search,Trash2} from "lucide-react";
import {EmptyState} from "@/components/empty-state";
import {toast} from "sonner";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {agents} from "@/services/agents";
import {memory,type MemoryEntry,type MemoryInput,type MemoryKind} from "@/services/memory";

const kinds: {value:MemoryKind;label:string}[]=[
 {value:"conversation",label:"Conversation"},{value:"mission",label:"Mission"},
 {value:"persistent",label:"Persistante"},{value:"structured",label:"Structurée"},
];
const blank=():MemoryInput=>({kind:"persistent",key:"",content:"",runId:null});

export function MemoryPage(){
 const {t}=useTranslation();
 const location=useLocation();
 const searchResult=(location.state as {globalSearchResult?:{id:string;agentId:string|null;category:string}}|null)?.globalSearchResult;
 const selectedMemoryId=searchResult?.category==="memory"?searchResult.id:null;
 const qc=useQueryClient();
 const agentList=useQuery({queryKey:["agents"],queryFn:agents.list});
 const [agentId,setAgentId]=useState("");
 const activeAgent=agentId||searchResult?.agentId||agentList.data?.[0]?.id||"";
 useEffect(()=>{if(searchResult?.category==="memory"&&searchResult.agentId)setAgentId(searchResult.agentId);},[searchResult?.agentId,searchResult?.category]);
 const [query,setQuery]=useState("");
 const [kind,setKind]=useState<MemoryKind|"all">("all");
 const [draft,setDraft]=useState<MemoryInput|null>(null);
 const [editing,setEditing]=useState<MemoryEntry|null>(null);
 const memories=useQuery({
  queryKey:["memory",activeAgent,kind,query],
  queryFn:()=>query.trim()?memory.search(activeAgent,query,kind==="all"?undefined:kind):memory.list(activeAgent,kind==="all"?undefined:kind),
  enabled:!!activeAgent,refetchInterval:10000,
 });
 useEffect(()=>{if(selectedMemoryId&&memories.data?.some(entry=>entry.id===selectedMemoryId)){document.getElementById("global-search-selected")?.scrollIntoView({block:"center",behavior:"smooth"});}},[selectedMemoryId,memories.data]);
 const refresh=()=>qc.invalidateQueries({queryKey:["memory",activeAgent]});
 const create=useMutation({mutationFn:(v:MemoryInput)=>memory.create(activeAgent,v),onSuccess:()=>{setDraft(null);void refresh();toast.success(t("Mémoire créée"))},onError:e=>toast.error("Création impossible",{description:String(e)})});
 const update=useMutation({mutationFn:(v:{id:string;input:MemoryInput})=>memory.update(activeAgent,v.id,v.input),onSuccess:()=>{setDraft(null);setEditing(null);void refresh();toast.success(t("Mémoire modifiée"))},onError:e=>toast.error("Modification impossible",{description:String(e)})});
 const remove=useMutation({mutationFn:(id:string)=>memory.remove(activeAgent,id),onSuccess:()=>{void refresh();toast.success(t("Mémoire supprimée"))},onError:e=>toast.error("Suppression impossible",{description:String(e)})});
 const startEdit=(entry:MemoryEntry)=>{setEditing(entry);setDraft({kind:entry.kind,key:entry.key,content:entry.content,runId:entry.runId});};
 const counts=useMemo(()=>({total:memories.data?.length??0,persistent:memories.data?.filter(x=>x.kind==="persistent").length??0}),[memories.data]);
 const save=()=>{if(!draft)return;const value={...draft,key:draft.key?.trim()||null,runId:draft.runId?.trim()||null};if(editing)update.mutate({id:editing.id,input:value});else create.mutate(value);};
 return <div className="space-y-5">
  <div className="page-heading"><div><div className="mb-2 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-primary"><BrainCircuit className="size-3.5"/> Connaissance locale</div><h2 className="text-xl font-semibold tracking-tight">{t("Mémoire locale")}</h2><p className="text-sm text-muted-foreground">{t("Chaque mémoire est isolée par agent. Recherche textuelle locale, sans index vectoriel.")}</p></div><Button onClick={()=>{setEditing(null);setDraft(blank());}} disabled={!activeAgent}><Plus/> {t("Ajouter une mémoire")}</Button></div>
  {agentList.isError&&<p className="text-sm text-destructive">Impossible de charger les agents : {String(agentList.error)}</p>}
  <Card className="flex flex-wrap items-end gap-3 p-4">
   <div className="min-w-52 flex-1 space-y-1"><Label>{t("Agent")}</Label><select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={activeAgent} onChange={e=>{setAgentId(e.target.value);setDraft(null);setEditing(null);}}>{(agentList.data??[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
   <div className="min-w-48 flex-1 space-y-1"><Label>{t("Type")}</Label><select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={kind} onChange={e=>setKind(e.target.value as MemoryKind|"all")}><option value="all">{t("Tous les types")}</option>{kinds.map(k=><option key={k.value} value={k.value}>{k.label}</option>)}</select></div>
   <div className="min-w-52 flex-[2] space-y-1"><Label>{t("Rechercher")}</Label><div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground"/><Input className="pl-9" placeholder={t("Texte ou clé…")} value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
   <div className="text-xs text-muted-foreground">{counts.total} résultat(s) · {counts.persistent} persistante(s)</div>
  </Card>
  <Dialog open={!!draft} onOpenChange={open=>{if(!open){setDraft(null);setEditing(null);}}}><DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editing?"Modifier la mémoire":"Nouvelle mémoire"}</DialogTitle><DialogDescription>Cette entrée sera conservée localement et associée à l’agent sélectionné.</DialogDescription></DialogHeader>{draft&&<div className="space-y-4">
   <div className="grid gap-3 md:grid-cols-2"><div className="space-y-1"><Label>{t("Type")}</Label><select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as MemoryKind})}>{kinds.map(k=><option key={k.value} value={k.value}>{k.label}</option>)}</select></div><div className="space-y-1"><Label>{t("Clé (facultative)")}</Label><Input value={draft.key??""} onChange={e=>setDraft({...draft,key:e.target.value})} placeholder="ex. préférences_projet"/></div></div>
   <div className="space-y-1"><Label>{t("Contenu")}</Label><Textarea rows={6} value={draft.content} onChange={e=>setDraft({...draft,content:e.target.value})} placeholder={t("Informations à conserver pour cet agent…")}/></div>
  </div>}<DialogFooter><Button variant="outline" onClick={()=>{setDraft(null);setEditing(null);}}>Annuler</Button><Button onClick={save} disabled={!draft?.content.trim()||create.isPending||update.isPending}>Enregistrer</Button></DialogFooter></DialogContent></Dialog>
  {memories.isError&&<p className="text-sm text-destructive">Impossible de charger la mémoire : {String(memories.error)}</p>}
  <div className="space-y-3">{(memories.data??[]).map(entry=><Card key={entry.id} id={selectedMemoryId===entry.id?"global-search-selected":undefined} className={`gap-3 p-4 ${selectedMemoryId===entry.id?"ring-2 ring-primary":""}`}><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Badge variant="secondary">{kinds.find(k=>k.value===entry.kind)?.label??entry.kind}</Badge>{entry.key&&<span className="font-mono text-xs text-muted-foreground">{entry.key}</span>}</div><div className="flex gap-1"><Button size="icon-sm" variant="ghost" aria-label="Modifier" onClick={()=>startEdit(entry)}><Pencil/></Button><Button size="icon-sm" variant="ghost" aria-label="Supprimer" onClick={()=>{if(confirm(t("Supprimer définitivement cette mémoire ?")))remove.mutate(entry.id);}}><Trash2/></Button></div></div><p className="whitespace-pre-wrap break-words text-sm">{entry.content}</p><p className="text-[11px] text-muted-foreground">Modifiée le {new Date(entry.updatedAt).toLocaleString()}</p></Card>)}</div>
  {activeAgent&&memories.data?.length===0&&<EmptyState icon={BrainCircuit} title={t("Aucune mémoire pour cet agent.")} description={t("Ajoutez une entrée ou modifiez vos filtres pour retrouver les informations enregistrées.")}/>}
  {!activeAgent&&<EmptyState icon={BrainCircuit} title="Aucun agent disponible" description="Créez un agent pour commencer à stocker des mémoires."/>}
 </div>;
}
