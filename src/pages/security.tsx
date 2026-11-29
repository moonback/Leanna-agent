import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {useTranslation} from "@/lib/i18n";
import {AlertOctagon,Check,RefreshCw,ShieldAlert,X} from "lucide-react";
import {toast} from "sonner";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle,AlertDialogTrigger} from "@/components/ui/alert-dialog";
import {security} from "@/services/security";

export function SecurityPage(){
 const {t}=useTranslation();
 const qc=useQueryClient();
 const pending=useQuery({queryKey:["security","pending"],queryFn:security.pending,refetchInterval:3000});
 const refresh=()=>{void qc.invalidateQueries({queryKey:["security"]});void qc.invalidateQueries({queryKey:["activity"]});};
 const action=useMutation({mutationFn:({kind,id}:{kind:"approve"|"reject"|"revoke";id:string})=>kind==="approve"?security.approve(id):kind==="reject"?security.reject(id):security.revoke(id),onSuccess:(_,v)=>{refresh();toast.success(v.kind==="approve"?"Action approuvée une fois":v.kind==="reject"?"Action rejetée":"Permissions de l'outil révoquées")},onError:e=>toast.error(t("Action impossible"),{description:String(e)})});
 const stop=useMutation({mutationFn:security.stopAll,onSuccess:n=>{refresh();toast.warning("STOP ALL exécuté",{description:n+" exécution(s) interrompue(s)"})},onError:e=>toast.error(t("STOP ALL impossible"),{description:String(e)})});
 return <div className="space-y-6">
  <div className="page-heading"><div><h2 className="text-xl font-semibold">{t("Sécurité")}</h2><p className="text-sm text-muted-foreground">{t("Approbations ponctuelles, permissions par agent et arrêt d'urgence.")}</p></div><AlertDialog><AlertDialogTrigger asChild><Button variant="destructive" disabled={stop.isPending}><AlertOctagon/> {stop.isPending?"Arrêt…":"STOP ALL"}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmer l’arrêt global ?</AlertDialogTitle><AlertDialogDescription>Cette action interrompt immédiatement toutes les missions actives. Les opérations déjà terminées ne peuvent pas être annulées.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={()=>stop.mutate()}>Arrêter toutes les missions</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div>
  <Card className="border-destructive/40 p-4"><div className="flex items-start gap-3"><ShieldAlert className="mt-0.5 size-5 text-destructive"/><div><h3 className="font-semibold">{t("Arrêt d'urgence global")}</h3><p className="text-sm text-muted-foreground">Annule les tokens de toutes les missions actives et marque leurs exécutions comme annulées. Les opérations système déjà terminées ne peuvent pas être annulées rétroactivement.</p></div></div></Card>
  <section className="space-y-3"><div className="flex items-center justify-between"><div><h3 className="font-semibold">{t("Approbations en attente")}</h3><p className="text-xs text-muted-foreground">Une approbation autorise uniquement cette action et ces paramètres (empreinte SHA-256).</p></div><Button size="sm" variant="outline" onClick={()=>void pending.refetch()}><RefreshCw/> Actualiser</Button></div>
   {pending.isLoading&&<p className="text-sm text-muted-foreground">Chargement…</p>}
   {pending.data?.length===0&&<Card className="p-5 text-center text-sm text-muted-foreground">{t("Aucune approbation en attente.")}</Card>}
   {(pending.data??[]).map(a=><Card key={a.id} className="space-y-3 p-4">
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
