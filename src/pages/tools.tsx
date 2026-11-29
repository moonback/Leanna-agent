import {useEffect,useState} from "react";
import {useTranslation} from "@/lib/i18n";
import {FolderPlus,Shield,RefreshCw,Trash2} from "lucide-react";
import {toast} from "sonner";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {useAgents} from "@/hooks/use-agents";
import {useTools} from "@/hooks/use-tools";
import {tools as toolsService,type AgentToolPermissions} from "@/services/tools";

const METHODS=["GET","POST","PUT","PATCH","DELETE"];
const empty:AgentToolPermissions={fsRead:false,fsWrite:false,fsDelete:false,networkEnabled:false,allowedDirs:[],allowedDomains:[],allowedMethods:["GET"],maxActions:50,maxIterations:10,timeoutSecs:300,budgetUsd:1,approvalMode:"manual"};
const riskLabel:Record<string,string>={low:"Faible",medium:"Modéré",high:"Élevé",critical:"Critique"};
export function ToolsPage(){
 const {t}=useTranslation();
 const agents=useAgents();
 const [agentId,setAgentId]=useState<string|null>(null);
 const api=useTools(agentId);
 const [draft,setDraft]=useState<AgentToolPermissions>(empty);
 const [folderPicking,setFolderPicking]=useState(false);
 useEffect(()=>{const firstAgent=agents.data?.[0];if(!agentId&&firstAgent)setAgentId(firstAgent.id)},[agents.data,agentId]);
 useEffect(()=>{if(api.permissions.data)setDraft(api.permissions.data)},[api.permissions.data]);
 const patch=(p:Partial<AgentToolPermissions>)=>setDraft(v=>({...v,...p}));
 const toggleMethod=(method:string)=>patch({allowedMethods:draft.allowedMethods.includes(method)?draft.allowedMethods.filter(x=>x!==method):[...draft.allowedMethods,method]});
 return <div className="space-y-6">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{t("Tools")}</h2><p className="text-sm text-muted-foreground">{t("Registre central et permissions par agent. Toute permission est refusée par défaut.")}</p></div><Button variant="outline" size="sm" onClick={()=>{void api.list.refetch();void api.permissions.refetch()}}><RefreshCw/> {t("Actualiser")}</Button></div>
  <Card className="space-y-3 p-4">
   <div><Label>{t("Agent à configurer")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm" value={agentId??""} onChange={e=>setAgentId(e.target.value||null)}><option value="">{t("Sélectionner un agent")}</option>{(agents.data??[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
   {!agents.data?.length&&<p className="text-sm text-muted-foreground">Créez un agent dans Agents pour configurer ses outils.</p>}
  </Card>
  <section className="space-y-3">
   <div><h3 className="font-semibold">{t("Registre des 7 outils")}</h3><p className="text-xs text-muted-foreground">Désactiver ici un outil le retire du catalogue présenté au modèle pour tous les agents.</p></div>
   {(api.list.data??[]).map(({descriptor:d,globalEnabled,agentEnabled})=><Card key={d.id} className="flex flex-col gap-3 p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h4 className="font-medium">{d.name}</h4><Badge variant="outline">{riskLabel[d.riskLevel]??d.riskLevel}</Badge><Badge variant="secondary">{d.timeoutMs} ms</Badge></div><p className="mt-1 text-sm text-muted-foreground">{d.description}</p><p className="mt-2 text-xs text-muted-foreground">Permissions : {d.permissions.length?d.permissions.join(", "):"aucune"} · ID : <code>{d.id}</code></p><details className="mt-2"><summary className="cursor-pointer text-xs text-muted-foreground">Schéma JSON des paramètres</summary><pre className="mt-2 max-h-40 overflow-auto rounded bg-muted p-2 text-xs">{JSON.stringify(d.parameters,null,2)}</pre></details></div>
     <div className="grid gap-2 text-sm sm:min-w-48">
      <label className="flex items-center justify-between gap-3"><span>Registre actif</span><input type="checkbox" checked={globalEnabled} onChange={e=>api.globalToggle.mutate({id:d.id,enabled:e.target.checked})}/></label>
      <label className="flex items-center justify-between gap-3"><span>Pour cet agent</span><input type="checkbox" disabled={!agentId||!globalEnabled} checked={agentEnabled} onChange={e=>agentId&&api.agentToggle.mutate({id:d.id,enabled:e.target.checked})}/></label>
     </div>
    </div>
   </Card>)}
   {api.list.isLoading&&<p className="text-sm text-muted-foreground">Chargement du registre…</p>}
  </section>
  {agentId&&<section className="space-y-3">
   <div><h3 className="font-semibold">Permissions de l'agent</h3><p className="text-xs text-muted-foreground">Les outils activés restent inutilisables tant que les permissions et dossiers correspondants ne sont pas autorisés.</p></div>
   <Card className="space-y-4 p-4">
    <div className="grid gap-3 sm:grid-cols-2">
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.fsRead} onChange={e=>patch({fsRead:e.target.checked})}/> Lecture de fichiers et recherche</label>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.fsWrite} onChange={e=>patch({fsWrite:e.target.checked})}/> Écriture de fichiers</label>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.fsDelete} onChange={e=>patch({fsDelete:e.target.checked})}/> Suppression de fichiers (réservée aux futurs outils)</label>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.networkEnabled} onChange={e=>patch({networkEnabled:e.target.checked})}/> Accès réseau HTTP</label>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
     <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><Label>{t("Dossiers autorisés pour cet agent")}</Label><Button type="button" size="sm" variant="outline" disabled={folderPicking} onClick={async()=>{setFolderPicking(true);try{const selected=await toolsService.selectFolder();if(selected){patch({allowedDirs:draft.allowedDirs.includes(selected)?draft.allowedDirs:[...draft.allowedDirs,selected]});toast.success("Dossier ajouté à la liste (enregistrez les permissions pour appliquer).");}}catch(error){toast.error("Sélection du dossier impossible",{description:String(error)});}finally{setFolderPicking(false);}}}><FolderPlus/> {folderPicking?"Ouverture…":"Ajouter un dossier"}</Button></div>
      {draft.allowedDirs.length===0?<p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Aucun dossier autorisé. L'agent ne peut pas lire ni écrire de fichiers.</p>:<ul className="space-y-2">{draft.allowedDirs.map(dir=><li key={dir} className="flex min-w-0 items-center gap-2 rounded-md border p-2"><code className="min-w-0 flex-1 break-all text-xs">{dir}</code><Button type="button" size="icon" variant="ghost" aria-label="Retirer ce dossier" onClick={()=>patch({allowedDirs:draft.allowedDirs.filter(item=>item!==dir)})}><Trash2 className="size-4"/></Button></li>)}</ul>}
      <p className="text-xs text-muted-foreground">Le sélecteur Windows ajoute uniquement des dossiers existants. Les liens symboliques et jonctions sont bloqués et les chemins sont revérifiés côté Rust à chaque opération.</p>
     </div>
     <div className="space-y-1"><Label>{t("Domaines HTTP autorisés (un domaine par ligne)")}</Label><Textarea rows={4} value={draft.allowedDomains.join("\n")} onChange={e=>patch({allowedDomains:e.target.value.split("\n").map(x=>x.trim()).filter(Boolean)})} placeholder={"api.example.com\n*.docs.example.com"}/><p className="text-xs text-muted-foreground">Les IP locales/privées et les redirections sont bloquées.</p></div>
    </div>
    <div className="space-y-2"><Label>{t("Méthodes HTTP autorisées")}</Label><div className="flex flex-wrap gap-4">{METHODS.map(m=><label key={m} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.allowedMethods.includes(m)} onChange={()=>toggleMethod(m)}/>{m}</label>)}</div></div>
    <div className="grid gap-4 sm:grid-cols-2">
     <div className="space-y-1"><Label>{t("Mode d'approbation")}</Label><select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={draft.approvalMode} onChange={e=>patch({approvalMode:e.target.value as AgentToolPermissions["approvalMode"]})}><option value="manual">Manuel — appels en attente</option><option value="auto">Automatique — exécution après permissions</option><option value="deny">Refuser tous les outils</option></select><p className="text-xs text-muted-foreground">En mode manuel, aucun outil n'est exécuté avant approbation. Les demandes en attente sont consultables dans Security.</p></div>
     <div className="space-y-1"><Label>{t("Nombre maximal d'appels par mission")}</Label><Input type="number" min={1} max={1000} value={draft.maxActions} onChange={e=>patch({maxActions:Number(e.target.value)})}/></div>
     <div className="space-y-1"><Label>{t("Itérations maximales")}</Label><Input type="number" min={1} max={50} value={draft.maxIterations} onChange={e=>patch({maxIterations:Number(e.target.value)})}/></div>
     <div className="space-y-1"><Label>{t("Timeout maximal (secondes)")}</Label><Input type="number" min={1} max={86400} value={draft.timeoutSecs} onChange={e=>patch({timeoutSecs:Number(e.target.value)})}/></div>
     <div className="space-y-1"><Label>{t("Budget maximal (USD, 0 = limite agent)")}</Label><Input type="number" min={0} step={0.01} max={10000} value={draft.budgetUsd} onChange={e=>patch({budgetUsd:Number(e.target.value)})}/></div>
    </div>
    <div className="flex justify-end"><Button onClick={()=>api.savePermissions.mutate(draft)} disabled={api.savePermissions.isPending}>{api.savePermissions.isPending?"Enregistrement…":"Enregistrer les permissions"}</Button></div>
   </Card>
  </section>}
  <Card className="space-y-2 p-4"><div className="flex items-center gap-2 font-medium"><Shield className="size-4"/> Garanties d'exécution</div><ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground"><li>Aucun shell, exécutable, eval ou chargement de code arbitraire.</li><li>Chaque appel passe par le registre, le schéma JSON, les permissions et le quota de l'agent.</li><li>Les exécutions et leurs résultats sont persistés dans SQLite.</li><li>Les requêtes HTTP utilisent une liste de domaines, un contrôle DNS/IP et aucun suivi de redirection.</li></ul></Card>
 </div>;
}
