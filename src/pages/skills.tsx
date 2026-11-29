import {useEffect,useState} from "react";
import {Download,RefreshCw,Trash2,FolderOpen,BookOpen} from "lucide-react";
import {toast} from "sonner";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {skills as skillsService} from "@/services/skills";
import type {Skill} from "@/types/skills";

export function SkillsPage(){
 const [items,setItems]=useState<Skill[]>([]);
 const [source,setSource]=useState("");
 const [loading,setLoading]=useState(false);
 const [busy,setBusy]=useState(false);
 const refresh=async()=>{setLoading(true);try{setItems(await skillsService.list())}catch(e){toast.error("Chargement des Skills impossible",{description:String(e)})}finally{setLoading(false)}};
 useEffect(()=>{void refresh()},[]);
 const pickFolder=async()=>{try{const path=await skillsService.selectFolder();if(path)setSource(path)}catch(e){toast.error("Sélection du dossier impossible",{description:String(e)})}};
 const importSkill=async()=>{if(!source.trim())return;setBusy(true);try{const skill=await skillsService.import(source.trim());toast.success(`Skill « ${skill.name} » importé`);setSource("");await refresh()}catch(e){toast.error("Import impossible",{description:String(e)})}finally{setBusy(false)}};
 const remove=async(name:string)=>{if(!window.confirm(`Supprimer le Skill « ${name} » de la bibliothèque locale ?`))return;try{await skillsService.remove(name);toast.success("Skill supprimé");await refresh()}catch(e){toast.error("Suppression impossible",{description:String(e)})}};
 return <div className="space-y-6">
  <div className="page-heading"><div><h2 className="text-xl font-semibold">Skills</h2><p className="text-sm text-muted-foreground">Importer, consulter et supprimer les compétences spécialisées de Leanna.</p></div><Button variant="outline" size="sm" onClick={()=>void refresh()} disabled={loading}><RefreshCw/> Actualiser</Button></div>
  <Card className="space-y-3 p-4">
   <div className="flex items-center gap-2"><Download className="size-4"/><h3 className="font-semibold">Importer un Skill depuis un dossier</h3></div>
   <p className="text-sm text-muted-foreground">Sélectionnez le dossier d'un Skill contenant un fichier <code>SKILL.md</code>. Le dossier sera copié dans la bibliothèque locale de Leanna.</p>
   <div className="space-y-1"><Label htmlFor="skill-source">Dossier sélectionné</Label><div className="flex gap-2"><Input id="skill-source" value={source} onChange={e=>setSource(e.target.value)} placeholder="Sélectionnez un dossier contenant SKILL.md"/><Button type="button" variant="outline" onClick={()=>void pickFolder()}><FolderOpen/> Parcourir</Button></div></div>
   <div className="flex justify-end"><Button onClick={()=>void importSkill()} disabled={busy||!source.trim()}>{busy?"Import en cours…":"Importer le Skill"}</Button></div>
  </Card>
  <section className="space-y-3"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Bibliothèque</h3><p className="text-xs text-muted-foreground">{items.length} compétence(s) détectée(s)</p></div></div>
   {loading?<p className="text-sm text-muted-foreground">Chargement…</p>:items.length===0?<Card className="border-dashed p-6 text-center"><BookOpen className="mx-auto mb-2 size-6 text-muted-foreground"/><p className="text-sm text-muted-foreground">Aucun Skill installé.</p></Card>:items.map(skill=><Card key={skill.path} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
    <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h4 className="font-medium">{skill.name}</h4><Badge variant="outline">{skill.resources.length} ressource(s)</Badge><Badge variant="secondary">{skill.managed?"Importé":"Projet"}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{skill.description}</p><p className="mt-2 break-all font-mono text-xs text-muted-foreground">{skill.path}</p><details className="mt-3"><summary className="cursor-pointer text-xs text-muted-foreground">Consulter SKILL.md</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{skill.skillMd}</pre></details>{skill.resources.length>0&&<p className="mt-2 text-xs text-muted-foreground">Ressources : {skill.resources.join(", ")}</p>}</div>
    {skill.managed&&<Button size="sm" variant="destructive" onClick={()=>void remove(skill.name)}><Trash2/> Supprimer</Button>}
   </Card>)}
  </section>
 </div>;
}
