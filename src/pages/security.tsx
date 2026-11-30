import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {useMemo,useState} from "react";
import {useTranslation} from "@/lib/i18n";
import {AlertOctagon,Check,RefreshCw,ShieldAlert,ShieldCheck,X} from "lucide-react";
import {EmptyState} from "@/components/empty-state";
import {toast} from "sonner";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle,AlertDialogTrigger} from "@/components/ui/alert-dialog";
import {security} from "@/services/security";

export function SecurityPage(){
 const {t}=useTranslation();
 const qc=useQueryClient();
 const [search,setSearch]=useState("");
 const [riskFilter,setRiskFilter]=useState("all");
 const pending=useQuery({queryKey:["security","pending"],queryFn:security.pending,refetchInterval:3000});
 const refresh=()=>{void qc.invalidateQueries({queryKey:["security"]});void qc.invalidateQueries({queryKey:["activity"]});};
 const action=useMutation({mutationFn:({kind,id}:{kind:"approve"|"reject"|"revoke";id:string})=>kind==="approve"?security.approve(id):kind==="reject"?security.reject(id):security.revoke(id),onSuccess:(_,v)=>{refresh();toast.success(v.kind==="approve"?"Action approuvée une fois":v.kind==="reject"?"Action rejetée":"Permissions de l'outil révoquées")},onError:e=>toast.error(t("Action impossible"),{description:String(e)})});
 const visiblePending=useMemo(()=> (pending.data??[]).filter(item=>{const q=search.trim().toLocaleLowerCase();const matches=!q||[item.agentName,item.toolId,item.action,item.reason,...item.affectedPaths].join(" ").toLocaleLowerCase().includes(q)||JSON.stringify(item.params).toLocaleLowerCase().includes(q);return matches&&(riskFilter==="all"||item.riskLevel===riskFilter);}),[pending.data,search,riskFilter]);
 const stop=useMutation({mutationFn:security.stopAll,onSuccess:n=>{refresh();toast.warning("STOP ALL exécuté",{description:n+" exécution(s) interrompue(s)"})},onError:e=>toast.error(t("STOP ALL impossible"),{description:String(e)})});
 return <div className="space-y-6">
  <div className="page-heading"><div><div className="mb-2 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-primary"><ShieldCheck className="size-3.5"/> Gouvernance & contrôle</div><h2 className="text-xl font-semibold tracking-tight">{t("Sécurité")}</h2><p className="text-sm text-muted-foreground">{t("Approbations ponctuelles, permissions par agent et arrêt d'urgence.")}</p></div><AlertDialog><AlertDialogTrigger asChild><Button variant="destructive" disabled={stop.isPending}><AlertOctagon/> {stop.isPending?"Arrêt…":"STOP ALL"}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmer l’arrêt global ?</AlertDialogTitle><AlertDialogDescription>Cette action interrompt immédiatement toutes les missions actives. Les opérations déjà terminées ne peuvent pas être annulées.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={()=>stop.mutate()}>Arrêter toutes les missions</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div>
  <Card className="border-destructive/40 p-4"><div className="flex items-start gap-3"><ShieldAlert className="mt-0.5 size-5 text-destructive"/><div><h3 className="font-semibold">{t("Arrêt d'urgence global")}</h3><p className="text-sm text-muted-foreground">Annule les tokens de toutes les missions actives et marque leurs exécutions comme annulées. Les opérations système déjà terminées ne peuvent pas être annulées rétroactivement.</p></div></div></Card>
  <section className="space-y-3"><div className="flex items-center justify-between"><div><h3 className="font-semibold">{t("Approbations en attente")}</h3><p className="text-xs text-muted-foreground">Une approbation autorise uniquement cette action et ces paramètres (empreinte SHA-256).</p></div><Button size="sm" variant="outline" onClick={()=>void pending.refetch()} disabled={pending.isFetching}><RefreshCw/> {pending.isFetching?"Actualisation…":"Actualiser"}</Button></div>
   <div className="grid gap-2 sm:grid-cols-[1fr_180px]"><input aria-label="Rechercher une approbation" className="h-9 rounded-md border bg-background px-3 text-sm" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Agent, outil, action, chemin…"/><select aria-label="Filtrer par niveau de risque" className="h-9 rounded-md border bg-background px-3 text-sm" value={riskFilter} onChange={e=>setRiskFilter(e.target.value)}><option value="all">Tous les risques</option><option value="low">Faible</option><option value="medium">Modéré</option><option value="high">Élevé</option><option value="critical">Critique</option></select></div>
   {pending.isLoading&&<p className="text-sm text-muted-foreground">Chargement…</p>}
   {pending.isError&&<Card role="alert" className="border-destructive/40 p-4 text-sm text-destructive">Impossible de charger les demandes en attente : {String(pending.error)} <Button size="sm" variant="outline" className="ml-2" onClick={()=>void pending.refetch()}>Réessayer</Button></Card>}
   {!pending.isLoading&&pending.data&&visiblePending.length===0&&pending.data.length>0&&<EmptyState icon={ShieldCheck} title="Aucune demande correspondante" description="Essayez d’élargir la recherche ou de modifier le niveau de risque."/>}
   {pending.data?.length===0&&<EmptyState icon={ShieldCheck} title={t("Aucune approbation en attente.")} description="Les demandes nécessitant une validation apparaîtront ici."/>}
   {visiblePending.map(a=><Card key={a.id} className="space-y-3 p-4">
    <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">{a.agentName}</h4><Badge variant={a.riskLevel==="high"||a.riskLevel==="critical"?"destructive":"outline"}>{a.riskLevel.toUpperCase()}</Badge><Badge variant="secondary">{a.toolId}</Badge><span className="ml-auto text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleString()}</span></div>
    <p className="text-sm"><strong>Action :</strong> {a.action}</p><p className="text-sm text-muted-foreground">{a.reason}</p>
    <div className="space-y-1"><p className="text-xs font-medium">Paramètres exacts</p><pre className="max-h-40 overflow-auto rounded bg-muted p-3 text-xs">{JSON.stringify(a.params,null,2)}</pre><p className="break-all font-mono text-[10px] text-muted-foreground">SHA-256 · {a.paramsHash}</p></div>
    {!!a.affectedPaths.length&&<p className="text-xs">Fichiers concernés : {a.affectedPaths.join(", ")}</p>}
    <div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" onClick={()=>action.mutate({kind:"revoke",id:a.id})} disabled={action.isPending}><ShieldAlert/> Révoquer les permissions</Button><Button size="sm" variant="outline" onClick={()=>action.mutate({kind:"reject",id:a.id})} disabled={action.isPending}><X/> {t("Refuser")}</Button><Button size="sm" onClick={()=>action.mutate({kind:"approve",id:a.id})} disabled={action.isPending||a.riskLevel==="critical"}><Check/> {t("Approuver une fois")}</Button></div>
   </Card>)}
  </section>
  <Card className="space-y-2 p-4"><h3 className="font-semibold">{t("Politique de risque")}</h3><div className="grid gap-2 text-sm sm:grid-cols-4">{[["LOW","Faible"],["MEDIUM","Modéré"],["HIGH","Élevé"],["CRITICAL","Toujours refusé"]].map(([k,v])=><div key={k} className="rounded border p-3"><p className="font-semibold">{k}</p><p className="text-xs text-muted-foreground">{v}</p></div>)}</div><p className="text-xs text-muted-foreground">Le runtime ne lance aucun processus externe. Job Objects, ACL dédiées et AppContainer ne sont pas encore activés : voir la documentation de sécurité avant tout déploiement.</p></Card>
 </div>;
}
