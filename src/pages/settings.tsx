import {useEffect,useState} from "react";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {Database,RefreshCw,Save} from "lucide-react";
import {toast} from "sonner";

import {ErrorState} from "@/components/error-state";
import {GeminiLiveSettings} from "@/components/gemini-live-settings";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {useOpenRouterStatus} from "@/hooks/use-openrouter";
import {useSystemStatus} from "@/hooks/use-system-status";
import {formatBytes} from "@/lib/format";
import {useTranslation} from "@/lib/i18n";
import {settings,type AppSettings,type PermissionDefaults,DEFAULT_VOICE_SYSTEM_PROMPT} from "@/services/settings";

const defaultPermissions:PermissionDefaults={fsRead:false,fsWrite:false,fsDelete:false,networkEnabled:false,approvalMode:"manual"};
const formatDate=(seconds:number)=>new Date(seconds*1000).toLocaleString();

export function SettingsPage(){
 const qc=useQueryClient();
 const {t}=useTranslation();
 const status=useSystemStatus(),ai=useOpenRouterStatus();
 const prefs=useQuery({queryKey:["settings"],queryFn:settings.get});
 const backups=useQuery({queryKey:["settings","backups"],queryFn:settings.backups});
 const values=prefs.data??{};
 const [voicePrompt,setVoicePrompt]=useState(DEFAULT_VOICE_SYSTEM_PROMPT);
 useEffect(()=>{if(values["voice.system_prompt"]!==undefined)setVoicePrompt(values["voice.system_prompt"]);},[values["voice.system_prompt"]]);
 const theme=values["appearance.theme"]??"light";
 const language=values["general.language"]??"fr";
 const notifications=values["notifications.enabled"]??true;
 const voiceEnabled=values["voice.enabled"]!==false;
 const network=values["network.policy"]??"allowlist";
 const permissions=values["permissions.defaults"]??defaultPermissions;
 useEffect(()=>{document.documentElement.classList.toggle("dark",theme==="dark");document.documentElement.lang=language;},[theme,language]);
 const save=useMutation({mutationFn:(v:{key:keyof AppSettings;value:AppSettings[keyof AppSettings]})=>settings.set(v.key,v.value),onSuccess:()=>{void qc.invalidateQueries({queryKey:["settings"]});toast.success(t("Paramètre enregistré"))},onError:e=>toast.error(t("Enregistrement impossible"),{description:String(e)})});
 const backup=useMutation({mutationFn:settings.createBackup,onSuccess:()=>{void qc.invalidateQueries({queryKey:["settings","backups"]});toast.success(t("Sauvegarde créée"))},onError:e=>toast.error(t("Sauvegarde impossible"),{description:String(e)})});
 const setPermission=(key:keyof PermissionDefaults,value:boolean|string)=>{
  const next={...permissions,[key]:value} as PermissionDefaults;
  save.mutate({key:"permissions.defaults",value:next});
 };
 return <div className="space-y-5">
  <div className="page-heading"><div><div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.15em] text-primary"><Database className="size-3.5"/> Configuration de l’espace</div><h2 className="text-xl font-semibold tracking-tight">{t("Paramètres")}</h2><p className="text-sm text-muted-foreground">{t("Préférences locales, politique de sécurité et sauvegardes.")}</p></div></div>
  {prefs.isError&&<ErrorState error={prefs.error} onRetry={()=>void prefs.refetch()}/>}
  <GeminiLiveSettings />
  <Card className="gap-0 overflow-hidden p-0"><div className="flex items-center justify-between gap-4 px-5 py-4"><div className="min-w-0"><h3 className="text-sm font-semibold">Mode vocal</h3><p className="mt-1 text-xs text-muted-foreground">Afficher et autoriser l’ouverture du mode vocal depuis le header.</p></div><label className="flex shrink-0 items-center gap-2 text-sm"><input type="checkbox" checked={voiceEnabled} onChange={e=>save.mutate({key:"voice.enabled",value:e.target.checked})} aria-label="Activer le mode vocal"/> Activé</label></div></Card>
  <Card className="gap-0 p-0"><div className="border-b px-5 py-3"><h3 className="text-sm font-semibold">Prompt système de Leanna</h3></div><div className="space-y-3 p-5"><p className="text-sm text-muted-foreground">Définissez le rôle, le ton, les règles et le comportement de Leanna en mode vocal. Le prompt est appliqué au démarrage de chaque nouvelle session.</p><textarea className="min-h-48 w-full rounded-md border bg-background p-3 text-sm" value={voicePrompt} onChange={e=>setVoicePrompt(e.target.value)} placeholder="Décrivez le rôle et les règles de Leanna…" aria-label="Prompt système de Leanna"/><div className="flex items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Laisser vide rétablit le prompt par défaut.</p><Button onClick={()=>save.mutate({key:"voice.system_prompt",value:voicePrompt.trim()||DEFAULT_VOICE_SYSTEM_PROMPT})} disabled={save.isPending || voicePrompt.trim()===(values["voice.system_prompt"]??DEFAULT_VOICE_SYSTEM_PROMPT)}><Save/> Enregistrer le prompt</Button></div></div></Card>
  <Card className="gap-0 p-0"><div className="border-b px-5 py-3"><h3 className="text-sm font-semibold">{t("Apparence et langue")}</h3></div><div className="grid gap-4 p-5 sm:grid-cols-2"><label className="space-y-1 text-sm"><span className="text-muted-foreground">{t("Thème")}</span><select className="h-9 w-full rounded-md border bg-background px-3" value={theme} onChange={e=>save.mutate({key:"appearance.theme",value:e.target.value as AppSettings["appearance.theme"]})}><option value="dark">{t("Sombre")}</option><option value="light">{t("Clair")}</option></select></label><label className="space-y-1 text-sm"><span className="text-muted-foreground">{t("Langue préférée")}</span><select className="h-9 w-full rounded-md border bg-background px-3" value={language} onChange={e=>save.mutate({key:"general.language",value:e.target.value as AppSettings["general.language"]})}><option value="fr">{t("Français")}</option><option value="en">English</option></select></label><label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={notifications} onChange={e=>save.mutate({key:"notifications.enabled",value:e.target.checked})}/> {t("Notifications dans l'application (approbations en attente)")}</label></div></Card>
  <Card className="gap-0 p-0"><div className="border-b px-5 py-3"><h3 className="text-sm font-semibold">{t("Sécurité et permissions par défaut")}</h3></div><div className="space-y-4 p-5"><label className="block space-y-1 text-sm"><span className="text-muted-foreground">{t("Politique réseau globale")}</span><select className="h-9 w-full rounded-md border bg-background px-3 sm:max-w-sm" value={network} onChange={e=>save.mutate({key:"network.policy",value:e.target.value as AppSettings["network.policy"]})}><option value="allowlist">{t("Allowlist des domaines autorisés")}</option><option value="disabled">{t("Réseau désactivé")}</option></select></label><div className="space-y-2"><p className="text-sm font-medium">{t("Permissions initiales des nouveaux agents")}</p><div className="grid gap-2 sm:grid-cols-2">{([["fsRead","Lecture de fichiers"],["fsWrite","Écriture de fichiers"],["fsDelete","Suppression de fichiers"],["networkEnabled","Accès réseau"]] as const).map(([key,label])=><label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={permissions[key]} onChange={e=>setPermission(key,e.target.checked)}/>{t(label)}</label>)}</div><label className="block space-y-1 text-sm sm:max-w-sm"><span className="text-muted-foreground">{t("Mode d'approbation par défaut")}</span><select className="h-9 w-full rounded-md border bg-background px-3" value={permissions.approvalMode} onChange={e=>setPermission("approvalMode",e.target.value)}><option value="manual">{t("Manuel")}</option><option value="auto">{t("Automatique")}</option><option value="deny">{t("Tout refuser")}</option></select></label></div><p className="text-xs text-muted-foreground">{t("Ces valeurs s'appliquent aux nouveaux agents. La politique réseau désactivée bloque globalement les outils réseau, même si un agent les autorise.")}</p></div></Card>
  <Card className="gap-0 p-0"><div className="flex items-center justify-between border-b px-5 py-3"><h3 className="text-sm font-semibold">{t("Sauvegardes de la base SQLite")}</h3><Button size="sm" onClick={()=>backup.mutate()} disabled={backup.isPending}><Save/> {t("Créer une sauvegarde")}</Button></div><div className="space-y-3 p-5"><p className="text-xs text-muted-foreground">{t("Les sauvegardes sont stockées localement dans le dossier de données de Leanna.")}</p>{backups.isError&&<p className="text-sm text-destructive">{t("Impossible de lister les sauvegardes :")} {String(backups.error)}</p>}{(backups.data??[]).map(item=><div key={item.fileName} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm last:border-0"><div className="min-w-0"><p className="truncate font-mono text-xs">{item.fileName}</p><p className="text-xs text-muted-foreground">{formatDate(item.createdAtUnix)}</p></div><Badge variant="outline">{formatBytes(item.sizeBytes)}</Badge></div>)}{backups.isSuccess&&backups.data.length===0&&<p className="text-sm text-muted-foreground">{t("Aucune sauvegarde créée.")}</p>}<Button variant="outline" size="sm" onClick={()=>void backups.refetch()}><RefreshCw/> {t("Actualiser")}</Button></div></Card>
  <Card className="gap-0 p-0"><div className="border-b px-5 py-3"><h3 className="text-sm font-semibold">{t("IA et stockage")}</h3></div><div className="grid gap-3 p-5 text-sm sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">{t("Fournisseur")}</p>OpenRouter</div><div><p className="text-xs text-muted-foreground">{t("Clé API")}</p>{ai.data?.configured?t("Configurée · Windows Credential Manager"):t("Non configurée")}</div><div><p className="text-xs text-muted-foreground">{t("Modèle par défaut")}</p><span className="font-mono text-xs">{ai.data?.defaultModel??t("Aucun")}</span></div><div><p className="text-xs text-muted-foreground">{t("Base de données")}</p><span className="break-all font-mono text-xs">{status.data?.databasePath??"…"}</span></div><div><p className="text-xs text-muted-foreground">{t("Taille")}</p>{status.data?formatBytes(status.data.databaseSizeBytes):"…"}</div><div><p className="text-xs text-muted-foreground">{t("Version du schéma")}</p>{status.data?.schemaVersion??"…"}</div></div></Card>
  <div className="flex items-center gap-2 text-xs text-muted-foreground"><Database className="size-3"/> {status.data?.appVersion??"Leanna"} · Tauri 2 · SQLite</div>
 </div>;
}
