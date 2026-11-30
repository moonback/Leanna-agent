import {useCallback,useEffect,useMemo,useState} from "react";
import {useTranslation} from "@/lib/i18n";
import {FolderPlus,Shield,RefreshCw,Trash2,FolderOpen,FileText,ChevronUp} from "lucide-react";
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
const empty:AgentToolPermissions={fsRead:false,fsWrite:false,fsCreate:false,fsModify:false,fsDelete:false,executeEnabled:false,networkEnabled:false,allowedDirs:[],allowedDomains:[],allowedMethods:["GET"],maxActions:50,maxIterations:10,timeoutSecs:300,budgetUsd:1,approvalMode:"sensitive"};
const riskLabel:Record<string,string>={low:"Faible",medium:"Modéré",high:"Élevé",critical:"Critique"};
export function ToolsPage(){
 const {t}=useTranslation();
 const agents=useAgents();
 const [agentId,setAgentId]=useState<string|null>(null);
 const api=useTools(agentId);
 const [draft,setDraft]=useState<AgentToolPermissions>(empty);
 const [folderPicking,setFolderPicking]=useState(false);
 const [explorerPath,setExplorerPath]=useState("");
 const [selectedExplorerRoot,setSelectedExplorerRoot]=useState("");
 const [explorerEntries,setExplorerEntries]=useState<Awaited<ReturnType<typeof toolsService.explorerList>>["entries"]>([]);
 const [explorerTruncated,setExplorerTruncated]=useState(false);
 const [preview,setPreview]=useState<Awaited<ReturnType<typeof toolsService.explorerPreview>>|null>(null);
 const explorerRoot=draft.allowedDirs.includes(selectedExplorerRoot)?selectedExplorerRoot:(draft.allowedDirs[0]??"");
 const loadExplorer=useCallback(async(path:string)=>{if(!agentId)return;setExplorerPath(path);setExplorerEntries([]);setPreview(null);try{const result=await toolsService.explorerList(agentId,path);setExplorerPath(result.path);setExplorerEntries(result.entries);setExplorerTruncated(result.truncated);setPreview(null);}catch(error){toast.error("Exploration impossible",{description:String(error)});}},[agentId]);
 const openPreview=useCallback(async(path:string)=>{if(!agentId)return;setPreview(null);try{setPreview(await toolsService.explorerPreview(agentId,path));}catch(error){toast.error("Aperçu impossible",{description:String(error)});}},[agentId]);

 useEffect(()=>{const firstAgent=agents.data?.[0];if(!agentId&&firstAgent)setAgentId(firstAgent.id)},[agents.data,agentId]);
 useEffect(()=>{if(api.permissions.data)setDraft(api.permissions.data)},[api.permissions.data]);
 useEffect(()=>{if(agentId&&draft.fsRead&&explorerRoot)void loadExplorer(explorerRoot);else{setExplorerPath("");setExplorerEntries([]);setPreview(null);}},[agentId,draft.fsRead,explorerRoot,loadExplorer]);
 const saved=api.permissions.data;
 const dirty=!!saved&&JSON.stringify(draft)!==JSON.stringify(saved);
 const validation=useMemo(()=>{
  const errors:string[]=[];
  if(draft.allowedMethods.length===0)errors.push("Sélectionnez au moins une méthode HTTP.");
  if(!Number.isInteger(draft.maxActions)||draft.maxActions<1||draft.maxActions>1000)errors.push("Le nombre d'appels doit être compris entre 1 et 1000.");
  if(!Number.isInteger(draft.maxIterations)||draft.maxIterations<1||draft.maxIterations>50)errors.push("Les itérations doivent être comprises entre 1 et 50.");
  if(!Number.isInteger(draft.timeoutSecs)||draft.timeoutSecs<1||draft.timeoutSecs>86400)errors.push("Le timeout doit être compris entre 1 et 86400 secondes.");
  if(!Number.isFinite(draft.budgetUsd)||draft.budgetUsd<0||draft.budgetUsd>10000)errors.push("Le budget doit être compris entre 0 et 10000 USD.");
  if(draft.allowedDomains.some(domain=>!domain||domain.includes("/")||domain.includes(":")||domain.includes(" ")||domain.includes("..")))errors.push("Un domaine autorisé est invalide.");
  return errors;
 },[draft]);
 const patch=(p:Partial<AgentToolPermissions>)=>setDraft(v=>({...v,...p}));
 const toggleMethod=(method:string)=>patch({allowedMethods:draft.allowedMethods.includes(method)?draft.allowedMethods.filter(x=>x!==method):[...draft.allowedMethods,method]});
 return <div className="space-y-7">
  <div className="page-heading"><div><div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.15em] text-primary"><Shield className="size-3.5"/> Contrôle et sécurité</div><h2 className="text-xl font-semibold tracking-tight">{t("Tools")}</h2><p className="text-sm text-muted-foreground">{t("Registre central et permissions par agent. Toute permission est refusée par défaut.")}</p></div><Button variant="outline" size="sm" onClick={()=>{void api.list.refetch();void api.permissions.refetch()}}><RefreshCw/> {t("Actualiser")}</Button></div>
  <Card className="space-y-3 p-4">
   <div><Label>{t("Agent à configurer")}</Label><select className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm" value={agentId??""} onChange={e=>setAgentId(e.target.value||null)}><option value="">{t("Sélectionner un agent")}</option>{(agents.data??[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
   {!agents.data?.length&&<p className="text-sm text-muted-foreground">Créez un agent dans Agents pour configurer ses outils.</p>}
  </Card>
  <section className="space-y-3">
   <div><h3 className="font-semibold">{t("Registre des 8 outils")}</h3><p className="text-xs text-muted-foreground">Désactiver ici un outil le retire du catalogue présenté au modèle pour tous les agents.</p></div>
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
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.fsCreate} onChange={e=>patch({fsCreate:e.target.checked})}/> Création de fichiers</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.fsModify} onChange={e=>patch({fsModify:e.target.checked})}/> Modification de fichiers existants</label>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.fsDelete} onChange={e=>patch({fsDelete:e.target.checked})}/> Suppression de fichiers</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.executeEnabled} onChange={e=>patch({executeEnabled:e.target.checked})}/> Exécution des outils</label>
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
     <div className="space-y-1"><Label>{t("Mode d'approbation")}</Label><select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={draft.approvalMode} onChange={e=>patch({approvalMode:e.target.value as AgentToolPermissions["approvalMode"]})}><option value="sensitive">Sensible — approbation des actions à risque</option><option value="manual">Manuel — approbation de chaque appel</option><option value="auto">Automatique — exécution après permissions</option><option value="deny">Refuser tous les outils</option></select><p className="text-xs text-muted-foreground">En mode sensible, les lectures à faible risque sont automatiques ; les interactions et actions à risque attendent une approbation. En mode manuel, chaque appel attend une approbation.</p></div>
     <div className="space-y-1"><Label>{t("Nombre maximal d'appels par mission")}</Label><Input type="number" min={1} max={1000} value={draft.maxActions} onChange={e=>patch({maxActions:Number(e.target.value)})}/></div>
     <div className="space-y-1"><Label>{t("Itérations maximales")}</Label><Input type="number" min={1} max={50} value={draft.maxIterations} onChange={e=>patch({maxIterations:Number(e.target.value)})}/></div>
     <div className="space-y-1"><Label>{t("Timeout maximal (secondes)")}</Label><Input type="number" min={1} max={86400} value={draft.timeoutSecs} onChange={e=>patch({timeoutSecs:Number(e.target.value)})}/></div>
     <div className="space-y-1"><Label>{t("Budget maximal (USD, 0 = limite agent)")}</Label><Input type="number" min={0} step={0.01} max={10000} value={draft.budgetUsd} onChange={e=>patch({budgetUsd:Number(e.target.value)})}/></div>
    </div>
    {validation.length>0&&<div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">{validation.map(message=><p key={message}>{message}</p>)}</div>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><p aria-live="polite" className="text-xs text-muted-foreground">{dirty?"Modifications non enregistrées":"Permissions synchronisées"}{api.savePermissions.isError?" · Le dernier enregistrement a échoué":""}</p><div className="flex gap-2"><Button type="button" size="sm" variant="outline" disabled={!dirty||api.savePermissions.isPending||!saved} onClick={()=>setDraft(saved!)}>Annuler les changements</Button><Button onClick={()=>api.savePermissions.mutate(draft)} disabled={!dirty||validation.length>0||api.savePermissions.isPending}>{api.savePermissions.isPending?"Enregistrement…":"Enregistrer les permissions"}</Button></div></div>
   </Card>
  </section>}
  {agentId&&<section className="space-y-3">
   <div><h3 className="font-semibold">Explorateur de fichiers</h3><p className="text-xs text-muted-foreground">Navigation limitée aux dossiers autorisés. Aperçu texte limité à 256 Kio ; les liens et fichiers non pris en charge sont ignorés.</p></div>
   <Card className="space-y-3 p-4">
    {!draft.fsRead||!explorerRoot?<p className="text-sm text-muted-foreground">Activez la lecture et ajoutez au moins un dossier autorisé pour utiliser l'explorateur.</p>:<>
     <div className="space-y-2"><Label>Dossier racine</Label><select className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={explorerRoot} onChange={e=>setSelectedExplorerRoot(e.target.value)}>{draft.allowedDirs.map(dir=><option key={dir} value={dir}>{dir}</option>)}</select></div><div className="flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 break-all text-xs">{explorerPath||explorerRoot}</code><Button type="button" size="sm" variant="outline" disabled={!explorerPath||explorerPath===explorerRoot} onClick={()=>{const parent=explorerPath.replace(/[\\/][^\\/]+$/,"");void loadExplorer(parent||explorerRoot);}}><ChevronUp/> Parent</Button><Button type="button" size="sm" variant="outline" onClick={()=>void loadExplorer(explorerPath||explorerRoot)}><RefreshCw/> Actualiser</Button></div>
     {explorerEntries.length===0?<p className="text-xs text-muted-foreground">Dossier vide ou non chargé.</p>:<ul className="max-h-64 space-y-1 overflow-auto">{explorerEntries.map(entry=>{const sep=(explorerPath||explorerRoot).includes("\\")?"\\":"/";const child=(explorerPath||explorerRoot).replace(/[\\/]$/,"")+sep+entry.name;return <li key={child}><div className="flex items-center gap-2 rounded-md border px-2 py-1.5"><span className="min-w-0 flex-1 truncate text-sm">{entry.kind==="directory"?"Dossier":"Fichier"} · {entry.name}</span><span className="text-xs text-muted-foreground">{entry.kind==="file"?Math.ceil(entry.size/1024)+" Kio":""}</span>{entry.kind==="directory"?<Button type="button" size="sm" variant="outline" onClick={()=>void loadExplorer(child)}><FolderOpen/> Ouvrir</Button>:entry.kind==="file"?<Button type="button" size="sm" variant="outline" onClick={()=>void openPreview(child)}><FileText/> Aperçu</Button>:null}</div></li>})}</ul>}
     {explorerTruncated&&<p className="text-xs text-muted-foreground">Affichage limité aux 200 premières entrées.</p>}
     {preview&&<div className="space-y-2 border-t pt-3"><div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{preview.name} · {preview.extension.toUpperCase()}</span><Button type="button" size="sm" variant="ghost" onClick={()=>setPreview(null)}>Fermer</Button></div><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs">{preview.content}</pre></div>}
    </>}
   </Card>
  </section>}
  <p className="text-xs text-muted-foreground">{t("La permission « Exécution des outils » autorise uniquement les outils déclarés et activés. Elle n’ajoute aucun shell ni exécution de code arbitraire.")}</p>
  <Card className="space-y-2 p-4"><div className="flex items-center gap-2 font-medium"><Shield className="size-4"/> Garanties d'exécution</div><ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground"><li>Aucun shell, exécutable, eval ou chargement de code arbitraire.</li><li>Chaque appel passe par le registre, le schéma JSON, les permissions et le quota de l'agent.</li><li>Les exécutions et leurs résultats sont persistés dans SQLite.</li><li>Les requêtes HTTP utilisent une liste de domaines, un contrôle DNS/IP et aucun suivi de redirection.</li></ul></Card>
 </div>;
}
