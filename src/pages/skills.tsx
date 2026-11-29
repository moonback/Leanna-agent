import {useEffect,useMemo,useState} from "react";
import {Download,RefreshCw,Trash2,FolderOpen,BookOpen,Search,Power,PowerOff,Tag,FileArchive} from "lucide-react";
import {toast} from "sonner";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {skills as skillsService} from "@/services/skills";
import type {Skill,SkillUsage,SkillUpdateStatus} from "@/types/skills";

export function SkillsPage(){
 const [items,setItems]=useState<Skill[]>([]);
 const [history,setHistory]=useState<SkillUsage[]>([]);
 const [updates,setUpdates]=useState<Record<string,SkillUpdateStatus>>({});
 const [checkingUpdates,setCheckingUpdates]=useState(false);
 const [source,setSource]=useState("");
 const [githubUrl,setGithubUrl]=useState("");
 const [zipFile,setZipFile]=useState<File|null>(null);
 const [newName,setNewName]=useState("");
 const [newDescription,setNewDescription]=useState("");
 const [newVersion,setNewVersion]=useState("1.0.0");
 const [newCategory,setNewCategory]=useState("general");
 const [newInstructions,setNewInstructions]=useState("");
 const [query,setQuery]=useState("");
 const [category,setCategory]=useState("all");
 const [loading,setLoading]=useState(false);
 const [busy,setBusy]=useState(false);
 const [changing,setChanging]=useState<string|null>(null);
 const refresh=async()=>{setLoading(true);try{const [skills,usage]=await Promise.all([skillsService.list(),skillsService.history()]);setItems(skills);setHistory(usage)}catch(e){toast.error("Chargement des Skills impossible",{description:String(e)})}finally{setLoading(false)}};
 const checkUpdates=async()=>{setCheckingUpdates(true);try{const statuses=await skillsService.checkUpdates();setUpdates(Object.fromEntries(statuses.map(status=>[status.name,status])));const count=statuses.filter(status=>status.updateAvailable).length;if(statuses.length>0)toast.success(count?(`${count} mise(s) à jour disponible(s)`):"Tous les Skills suivis sont à jour")}catch(e){toast.error("Vérification des mises à jour impossible",{description:String(e)})}finally{setCheckingUpdates(false)}};
 const updateSkill=async(name:string)=>{if(!window.confirm(`Mettre à jour « ${name} » depuis son dépôt GitHub ? La version actuelle sera sauvegardée pendant l'installation.`))return;setChanging(name);try{const updated=await skillsService.update(name);toast.success(`Skill « ${updated.name} » mis à jour en v${updated.version}`);setUpdates(current=>{const existing=current[name];return existing?{...current,[name]:{...existing,installedVersion:updated.version,remoteVersion:updated.version,updateAvailable:false}}:current});await refresh()}catch(e){toast.error("Mise à jour impossible",{description:String(e)})}finally{setChanging(null)}};

 useEffect(()=>{void refresh();void checkUpdates()},[]);
 const categories=useMemo(()=>Array.from(new Set(items.map(s=>s.category||"general"))).sort(),[items]);
 const filtered=useMemo(()=>items.filter(s=>(category==="all"||s.category===category)&&(!query.trim()||[s.name,s.description,s.category].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))),[items,category,query]);
 const pickFolder=async()=>{try{const path=await skillsService.selectFolder();if(path)setSource(path)}catch(e){toast.error("Sélection du dossier impossible",{description:String(e)})}};
 const importSkill=async()=>{if(!source.trim())return;setBusy(true);try{const skill=await skillsService.import(source.trim());toast.success(`Skill « ${skill.name} » importé`);setSource("");await refresh()}catch(e){toast.error("Import impossible",{description:String(e)})}finally{setBusy(false)}};
 const createSkill=async()=>{if(!newName.trim()||!newDescription.trim()||!newInstructions.trim())return;setBusy(true);try{const skill=await skillsService.create(newName.trim(),newDescription.trim(),newVersion.trim(),newCategory.trim(),newInstructions);toast.success(`Skill « ${skill.name} » créé`);setNewName("");setNewDescription("");setNewVersion("1.0.0");setNewCategory("general");setNewInstructions("");await refresh()}catch(e){toast.error("Création impossible",{description:String(e)})}finally{setBusy(false)}};
 const importGithub=async()=>{if(!githubUrl.trim())return;setBusy(true);try{const skill=await skillsService.importGithub(githubUrl.trim());toast.success(`Skill « ${skill.name} » importé depuis GitHub`);setGithubUrl("");await refresh()}catch(e){toast.error("Import GitHub impossible",{description:String(e)})}finally{setBusy(false)}};
 const importZip=async()=>{if(!zipFile)return;if(zipFile.size===0||zipFile.size>10*1024*1024){toast.error("Archive ZIP invalide",{description:"La taille doit être comprise entre 1 octet et 10 Mo."});return}setBusy(true);try{const bytes=new Uint8Array(await zipFile.arrayBuffer());const skill=await skillsService.importZip(Array.from(bytes));toast.success(`Skill « ${skill.name} » importé depuis ZIP`);setZipFile(null);const picker=document.getElementById("skill-zip") as HTMLInputElement|null;if(picker)picker.value="";await refresh()}catch(e){toast.error("Import ZIP impossible",{description:String(e)})}finally{setBusy(false)}};
 const remove=async(name:string)=>{if(!window.confirm(`Supprimer le Skill « ${name} » de la bibliothèque locale ?`))return;try{await skillsService.remove(name);toast.success("Skill supprimé");await refresh()}catch(e){toast.error("Suppression impossible",{description:String(e)})}};
 const updatePermissions=async(skill:Skill)=>{setChanging(skill.name);try{const next=skill.permissions.every(p=>skill.approvedPermissions.includes(p))?[]:skill.permissions;await skillsService.setPermissions(skill.name,next);toast.success(next.length?"Permissions du Skill autorisées":"Permissions du Skill révoquées");await refresh()}catch(e){toast.error("Modification des permissions impossible",{description:String(e)})}finally{setChanging(null)}};
 const toggle=async(skill:Skill)=>{setChanging(skill.name);try{await skillsService.setEnabled(skill.name,!skill.enabled);toast.success(skill.enabled?"Skill désactivé":"Skill activé");await refresh()}catch(e){toast.error("Modification impossible",{description:String(e)})}finally{setChanging(null)}};
 return <div className="space-y-6">
  <div className="page-heading"><div><h2 className="text-xl font-semibold">Skills</h2><p className="text-sm text-muted-foreground">Installer, organiser et contrôler les compétences spécialisées de Leanna.</p></div><Button variant="outline" size="sm" onClick={()=>void checkUpdates()} disabled={checkingUpdates||loading}><RefreshCw/> {checkingUpdates?"Vérification…":"Vérifier les mises à jour"}</Button><Button variant="outline" size="sm" onClick={()=>void refresh()} disabled={loading}><RefreshCw/> Actualiser</Button></div>
  <Card className="space-y-3 p-4">
   <div className="flex items-center gap-2"><Download className="size-4"/><h3 className="font-semibold">Importer un Skill depuis un dossier</h3></div>
   <p className="text-sm text-muted-foreground">Sélectionnez le dossier d'un Skill contenant un fichier <code>SKILL.md</code>. Le dossier sera copié dans la bibliothèque locale de Leanna.</p>
   <div className="space-y-1"><Label htmlFor="skill-source">Dossier sélectionné</Label><div className="flex gap-2"><Input id="skill-source" value={source} onChange={e=>setSource(e.target.value)} placeholder="Sélectionnez un dossier contenant SKILL.md"/><Button type="button" variant="outline" onClick={()=>void pickFolder()}><FolderOpen/> Parcourir</Button></div></div>
   <div className="flex justify-end"><Button onClick={()=>void importSkill()} disabled={busy||!source.trim()}>{busy?"Import en cours…":"Importer le Skill"}</Button></div>
  </Card>
  <Card className="space-y-3 p-4">
   <div className="flex items-center gap-2"><FileArchive className="size-4"/><h3 className="font-semibold">Importer un Skill depuis une archive ZIP</h3></div>
   <p className="text-sm text-muted-foreground">Sélectionnez une archive contenant un seul Skill avec son fichier <code>SKILL.md</code> à la racine ou dans un dossier dédié. Taille maximale : 10 Mo compressés et 5 Mo décompressés.</p>
   <div className="space-y-1"><Label htmlFor="skill-zip">Archive ZIP</Label><input id="skill-zip" type="file" accept=".zip,application/zip" className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-2 file:text-sm" onChange={e=>setZipFile(e.target.files?.[0]??null)}/>{zipFile&&<p className="text-xs text-muted-foreground">{zipFile.name} · {(zipFile.size/1024/1024).toFixed(2)} Mo</p>}</div>
   <div className="flex justify-end"><Button onClick={()=>void importZip()} disabled={busy||!zipFile}>{busy?"Import en cours…":"Importer le ZIP"}</Button></div>
  </Card>
  <Card className="space-y-3 p-4">
   <div className="flex items-center gap-2"><BookOpen className="size-4"/><h3 className="font-semibold">Créer un Skill personnalisé</h3></div>
   <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor="skill-new-name">Nom technique</Label><Input id="skill-new-name" value={newName} onChange={e=>setNewName(e.target.value)} placeholder="mon-skill"/></div><div className="space-y-1"><Label htmlFor="skill-new-description">Description</Label><Input id="skill-new-description" value={newDescription} onChange={e=>setNewDescription(e.target.value)} placeholder="À quoi sert ce Skill ?"/></div><div className="space-y-1"><Label htmlFor="skill-new-version">Version</Label><Input id="skill-new-version" value={newVersion} onChange={e=>setNewVersion(e.target.value)}/></div><div className="space-y-1"><Label htmlFor="skill-new-category">Catégorie</Label><Input id="skill-new-category" value={newCategory} onChange={e=>setNewCategory(e.target.value)}/></div></div>
   <div className="space-y-1"><Label htmlFor="skill-new-instructions">Instructions du Skill (Markdown)</Label><textarea id="skill-new-instructions" className="min-h-36 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={newInstructions} onChange={e=>setNewInstructions(e.target.value)} placeholder="Décris les instructions et les bonnes pratiques à suivre…"/></div>
   <div className="flex justify-end"><Button onClick={()=>void createSkill()} disabled={busy||!newName.trim()||!newDescription.trim()||!newInstructions.trim()}>Créer le Skill</Button></div>
  </Card>
  <Card className="space-y-3 p-4">
   <div className="flex items-center gap-2"><Download className="size-4"/><h3 className="font-semibold">Installer depuis GitHub</h3></div>
   <p className="text-sm text-muted-foreground">Collez l’URL d’un dépôt contenant un fichier <code>SKILL.md</code>, ou l’URL d’un dossier de Skill dans le dépôt.</p>
   <div className="flex flex-col gap-2 sm:flex-row"><Input aria-label="URL du dépôt GitHub" value={githubUrl} onChange={e=>setGithubUrl(e.target.value)} placeholder="https://github.com/owner/repository/tree/main/skills/mon-skill"/><Button onClick={()=>void importGithub()} disabled={busy||!githubUrl.trim()}>Installer depuis GitHub</Button></div>
  </Card>
  <section className="space-y-3">
   <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h3 className="font-semibold">Bibliothèque</h3><p className="text-xs text-muted-foreground">{items.length} compétence(s) · {items.filter(s=>s.enabled).length} active(s)</p></div><div className="flex flex-col gap-2 sm:flex-row"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input aria-label="Rechercher un Skill" className="pl-9 sm:w-56" placeholder="Rechercher…" value={query} onChange={e=>setQuery(e.target.value)}/></div><select aria-label="Filtrer par catégorie" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">Toutes les catégories</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select></div></div>
   {loading?<p className="text-sm text-muted-foreground">Chargement…</p>:filtered.length===0?<Card className="border-dashed p-6 text-center"><BookOpen className="mx-auto mb-2 size-6 text-muted-foreground"/><p className="text-sm text-muted-foreground">{items.length?"Aucun résultat pour ces filtres.":"Aucun Skill installé."}</p></Card>:filtered.map(skill=>{const updateStatus=updates[skill.name];return <Card key={skill.path} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
    <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h4 className="font-medium">{skill.name}</h4><Badge variant="outline">v{skill.version}</Badge><Badge variant="outline"><Tag className="mr-1 size-3"/>{skill.category}</Badge><Badge variant="secondary">{skill.managed?"Importé":"Projet"}</Badge><Badge variant={skill.enabled?"default":"outline"}>{skill.missingDependencies.length>0?"Dépendances manquantes":skill.enabled?"Actif":"Désactivé"}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{skill.description}</p>{updateStatus&&<p className="mt-1 text-xs text-muted-foreground">Source : {updateStatus.repositoryUrl} · Dernière vérification : {updateStatus.lastCheckedAt?new Date(updateStatus.lastCheckedAt).toLocaleString():"jamais"}</p>}{updateStatus?.updateAvailable&&<p role="status" className="mt-1 text-xs text-primary">Nouvelle version disponible : {updateStatus.remoteVersion??"nouvelle révision distante"} (installée : {updateStatus.installedVersion}).</p>}{skill.dependencies.length>0&&<p className="mt-2 text-xs text-muted-foreground">Dépendances : {skill.dependencies.join(", ")}</p>}{skill.missingDependencies.length>0&&<p role="status" className="mt-2 text-xs text-destructive">Dépendances manquantes ou désactivées : {skill.missingDependencies.join(", ")}. Ce Skill ne sera pas injecté dans les missions.</p>}{skill.permissions.length>0&&<div className="mt-2 rounded-md border p-2"><p className="text-xs font-medium">Permissions demandées : {skill.permissions.join(", ")}</p><p className="mt-1 text-xs text-muted-foreground">{skill.approvedPermissions.length} / {skill.permissions.length} autorisée(s). Sans autorisation complète, le Skill reste exclu du contexte des missions.</p><Button className="mt-2" size="sm" variant="outline" disabled={changing===skill.name} onClick={()=>void updatePermissions(skill)}>{skill.permissions.every(p=>skill.approvedPermissions.includes(p))?"Révoquer les permissions":"Autoriser les permissions"}</Button></div>}<p className="mt-2 break-all font-mono text-xs text-muted-foreground">{skill.path}</p><details className="mt-3"><summary className="cursor-pointer text-xs text-muted-foreground">Consulter SKILL.md</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{skill.skillMd}</pre></details>{skill.resources.length>0&&<p className="mt-2 text-xs text-muted-foreground">Ressources : {skill.resources.join(", ")}</p>}</div>
    <div className="flex shrink-0 gap-2">{<Button size="sm" variant="outline" onClick={()=>void toggle(skill)} disabled={changing===skill.name}>{skill.enabled?<><PowerOff/> Désactiver</>:<><Power/> Activer</>}</Button>}{updateStatus?.updateAvailable&&<Button size="sm" onClick={()=>void updateSkill(skill.name)} disabled={changing===skill.name}><Download/> Mettre à jour{updateStatus.remoteVersion?` vers v${updateStatus.remoteVersion}`:""}</Button>}{skill.managed&&<Button size="sm" variant="destructive" onClick={()=>void remove(skill.name)}><Trash2/> Supprimer</Button>}</div>
   </Card>})}
  </section>
  <details className="rounded-lg border p-4">
   <summary className="cursor-pointer font-semibold">Historique d’utilisation ({history.length})</summary>
   {history.length===0?<p className="mt-3 text-sm text-muted-foreground">Aucune activation automatique enregistrée.</p>:<ul className="mt-3 space-y-2">{history.map((event,index)=><li key={index} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{event.name} <span className="text-muted-foreground">v{event.version}</span></span><time className="text-xs text-muted-foreground">{new Date(event.usedAt).toLocaleString()}</time></li>)}</ul>}
  </details>
 </div>;
}
