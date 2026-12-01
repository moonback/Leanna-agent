import { useState } from "react";
import { Bot, GitBranch, Layers3, Play, Trash2, Users, Workflow } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Agent } from "@/types/agents";
import type { AgentTeam } from "@/types/teams";
import { orchestrator } from "@/services/orchestrator";
import type { OrchestrationEvent, OrchestrationPlan, OrchestrationStrategy, OrchestrationTaskInput, RevisionProposal } from "@/services/orchestrator";

type DraftTask = { id: string; title: string; instructions: string; agentId: string; dependsOn: string[]; verificationCriteria: string };
const newTask = (): DraftTask => ({ id: crypto.randomUUID(), title: "", instructions: "", agentId: "", dependsOn: [], verificationCriteria: "" });

export function OrchestrationPanel({ agents, teams }: { agents: Agent[]; teams: AgentTeam[] }) {
  const [objective, setObjective] = useState("");
  const [strategy, setStrategy] = useState<OrchestrationStrategy>("hybrid");
  const [teamId, setTeamId] = useState("");
  const selectedTeam = teams.find(team => team.id === teamId);
  const availableAgents = selectedTeam ? agents.filter(agent => selectedTeam.members.some(member => member.agentId === agent.id)) : agents;
  const completedTasks = plan?.tasks.filter(task => ["completed", "verified"].includes(task.status)).length ?? 0;
  const progress = plan?.tasks.length ? Math.round(completedTasks / plan.tasks.length * 100) : 0;
  const [tasks, setTasks] = useState<DraftTask[]>([newTask()]);
  const [plan, setPlan] = useState<OrchestrationPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<OrchestrationEvent[]>([]);
  const [revision, setRevision] = useState<RevisionProposal | null>(null);

  const updateTask = (id: string, patch: Partial<DraftTask>) => setTasks(current => current.map(task => task.id === id ? { ...task, ...patch } : task));
  const create = async () => {
    const valid = tasks.filter(task => task.title.trim() && (teamId || task.agentId));
    if (!objective.trim() || valid.length === 0) { toast.error("Indiquez un objectif, une équipe ou affectez chaque tâche à un agent."); return; }
    const validIds = new Set(valid.map(task => task.id));
    const payload: OrchestrationTaskInput[] = valid.map(task => ({ id: task.id, title: task.title.trim(), instructions: task.instructions.trim(), agentId: task.agentId || null, dependsOn: task.dependsOn.filter(dependencyId => validIds.has(dependencyId)) }));
    setBusy(true);
    try {
      const created = await orchestrator.createPlan({ objective: objective.trim(), strategy, teamId: teamId || null, tasks: payload });
      await Promise.all(valid.filter(task => task.verificationCriteria.trim()).map(task =>
        orchestrator.setVerificationCriteria(created.id, task.id, task.verificationCriteria.trim())));
      setPlan(await orchestrator.getPlan(created.id));
      setEvents([]);
      setRevision(null);
      toast.success("Plan d'orchestration créé");
    } catch (error) { toast.error("Création du plan impossible", { description: String(error) }); }
    finally { setBusy(false); }
  };
  const start = async () => {
    if (!plan) return;
    setBusy(true);
    setEvents([]);
    try {
      const completed = await orchestrator.start(plan.id, event => {
        setEvents(current => [...current, event].slice(-40));
        if (event.type === "taskFinished") {
          setPlan(current => current ? { ...current, tasks: current.tasks.map(task => task.id === event.taskId ? { ...task, status: event.status, result: event.result, error: event.error } : task) } : current);
        }
      });
      setPlan(completed);
      toast.success(completed.status === "completed" ? "Orchestration terminée" : "Orchestration terminée avec un état " + completed.status);
    } catch (error) {
      toast.error("Exécution du plan impossible", { description: String(error) });
      try { setPlan(await orchestrator.getPlan(plan.id)); } catch { /* Keep the last known snapshot. */ }
    } finally { setBusy(false); }
  };
  const verify = async (taskId: string) => {
    if (!plan) return;
    setBusy(true);
    try {
      const verdict = await orchestrator.verifyTask(plan.id, taskId);
      setPlan(await orchestrator.getPlan(plan.id));
      toast[verdict.status === "verified" ? "success" : "warning"](verdict.status === "verified" ? "Résultat vérifié" : "Vérification non concluante", { description: verdict.findings });
    } catch (error) { toast.error("Vérification impossible", { description: String(error) }); }
    finally { setBusy(false); }
  };
  const proposeRevision = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      setRevision(await orchestrator.proposeRevision(plan.id));
      toast.success("Une proposition de révision est prête à être examinée");
    } catch (error) { toast.error("Révision impossible", { description: String(error) }); }
    finally { setBusy(false); }
  };
  const applyRevision = async () => {
    if (!revision || !plan) return;
    setBusy(true);
    try {
      await orchestrator.applyRevision(revision.id);
      setPlan(await orchestrator.getPlan(plan.id));
      setRevision(null);
      toast.success("Révision appliquée");
    } catch (error) { toast.error("Application de la révision impossible", { description: String(error) }); }
    finally { setBusy(false); }
  };

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Workflow className="size-5"/></div><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Orchestration multi-agents</h3><Badge variant="outline" className="gap-1"><GitBranch className="size-3"/> DAG</Badge></div><p className="mt-1 text-sm text-muted-foreground">Construisez un flux de travail collaboratif : tâches indépendantes en parallèle, dépendances explicites et validation des livrables.</p></div></div><div className="flex flex-wrap gap-2"><Badge variant="secondary"><Bot className="mr-1 size-3"/> {agents.length} agents</Badge><Badge variant="secondary"><Users className="mr-1 size-3"/> {teams.length} équipes</Badge></div></div>
    <Card className="space-y-5 overflow-hidden border-primary/15 p-4 shadow-sm">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-1.5"><Label>Objectif global</Label><Textarea value={objective} onChange={event => setObjective(event.target.value)} placeholder="Décrivez le résultat attendu..." rows={2} /></div>
        <div className="space-y-1.5"><Label>Stratégie d’exécution</Label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={strategy} onChange={event => setStrategy(event.target.value as OrchestrationStrategy)}><option value="hybrid">Hybride · recommandée</option><option value="sequential">Séquentielle</option><option value="parallel">Parallèle</option></select><p className="text-xs text-muted-foreground">{strategy === "hybrid" ? "Lance les tâches prêtes en parallèle et respecte les dépendances." : strategy === "parallel" ? "Lance toutes les tâches indépendantes simultanément." : "Exécute les tâches les unes après les autres."}</p></div>
      </div>
      <div className="space-y-1.5"><Label>Équipe d’exécution</Label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={teamId} onChange={event => { setTeamId(event.target.value); setTasks(current => current.map(task => ({ ...task, agentId: "" }))); }}><option value="">Aucune équipe — agents individuels</option>{teams.map(team => <option key={team.id} value={team.id}>{team.name} · {team.members.length} agent(s)</option>)}</select><p className="text-xs text-muted-foreground">Les tâches sans agent affecté sont distribuées automatiquement par l’orchestrateur.</p></div>{selectedTeam && <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/[0.035] p-3"><div className="flex items-start gap-2"><Users className="mt-0.5 size-4 shrink-0 text-primary"/><div><p className="text-sm font-semibold">{selectedTeam.name}</p><p className="text-xs text-muted-foreground">{selectedTeam.objective || "Objectif collectif non défini."}</p></div></div><div className="flex flex-wrap gap-2">{selectedTeam.members.map(member => <Badge key={member.agentId} variant="outline" className="bg-background">{member.agentName} · {member.role}</Badge>)}</div></div>}
      <div className="space-y-3"><div className="flex items-center justify-between gap-2"><div><p className="text-sm font-semibold">Graphe des tâches</p><p className="text-xs text-muted-foreground">Affectez chaque tâche à un agent ou laissez l’équipe choisir automatiquement.</p></div><Badge variant="secondary">{tasks.length} tâche(s)</Badge></div>
        {tasks.map((task, index) => <div key={task.id} className="grid gap-3 rounded-xl border border-border bg-card/80 p-3 shadow-sm md:grid-cols-2">
          <div className="space-y-1.5"><Label>Tâche {index + 1}</Label><Input value={task.title} onChange={event => updateTask(task.id, { title: event.target.value })} placeholder="Ex. Rechercher les solutions existantes" /></div>
          <div className="space-y-1.5"><Label>Agent responsable</Label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={task.agentId} onChange={event => updateTask(task.id, { agentId: event.target.value })}><option value="">{selectedTeam ? "Attribution automatique à l’équipe" : "Choisir un agent"}</option>{availableAgents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}{selectedTeam ? " · " + (selectedTeam.members.find(member => member.agentId === agent.id)?.role ?? "Membre") : ""}</option>)}</select></div>
          <div className="space-y-1.5 md:col-span-2"><Label>Instructions spécifiques (facultatif)</Label><Textarea value={task.instructions} onChange={event => updateTask(task.id, { instructions: event.target.value })} placeholder="Précisez le livrable de cette tâche..." rows={2} /></div>
          <div className="space-y-1.5 md:col-span-2"><Label>Critères de vérification (facultatif)</Label><Textarea value={task.verificationCriteria} onChange={event => updateTask(task.id, { verificationCriteria: event.target.value })} placeholder="Ex. Les tests passent, les fichiers attendus existent et les erreurs sont documentées..." rows={2} /></div>
          {index > 0 && <div className="space-y-2 rounded-lg bg-muted/30 p-3 md:col-span-2"><div className="flex items-center gap-2 text-xs font-medium"><GitBranch className="size-3.5 text-muted-foreground"/> Dépendances · cette tâche attendra la fin des tâches cochées</div><div className="flex flex-wrap gap-x-4 gap-y-2">{tasks.slice(0,index).map((previous,previousIndex)=><label key={previous.id} className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" className="accent-primary" checked={task.dependsOn.includes(previous.id)} onChange={event => updateTask(task.id,{dependsOn:event.target.checked?[...task.dependsOn,previous.id]:task.dependsOn.filter(id=>id!==previous.id)})}/>{previous.title.trim() || "Tâche "+(previousIndex+1)}</label>)}</div></div>}
          {tasks.length > 1 && <div className="flex justify-end md:col-span-2"><Button type="button" variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => setTasks(current => current.filter(item => item.id !== task.id).map(item => ({...item,dependsOn:item.dependsOn.filter(id=>id!==task.id)})))}><Trash2 className="mr-1 size-3.5"/>Supprimer la tâche</Button></div>}
        </div>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4"><p className="text-xs text-muted-foreground">Les dépendances forment un graphe sans cycle ; les tâches prêtes peuvent être lancées ensemble.</p><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => setTasks(current => [...current, newTask()])}><Layers3 className="mr-1 size-4"/>Ajouter une tâche</Button><Button type="button" onClick={create} disabled={busy || !objective.trim() || !tasks.some(task => task.title.trim() && (teamId || task.agentId))}>{busy ? "Préparation…" : "Créer le plan"}</Button></div></div>
    </Card>
    {plan && <Card className="space-y-4 overflow-hidden border-primary/20 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="flex items-center gap-2"><div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Workflow className="size-4"/></div><div><div className="font-semibold">Plan {plan.id.slice(0, 8)}</div><p className="text-xs text-muted-foreground">{plan.strategy} · {plan.tasks.length} tâches · {plan.teamId ? "équipe : " + (teams.find(team => team.id === plan.teamId)?.name ?? "équipe supprimée") : "sans équipe"} · {plan.status}</p></div></div></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={proposeRevision} disabled={busy || !["completed", "failed", "running"].includes(plan.status)}>Proposer une révision IA</Button><Button onClick={start} disabled={busy || plan.status !== "planned"}><Play className="mr-1 size-4"/>{busy ? "Exécution..." : "Démarrer l'orchestration"}</Button></div></div>
      <div className="space-y-2 rounded-lg bg-muted/30 p-3"><div className="flex items-center justify-between gap-2 text-xs"><span className="font-medium">Progression du plan</span><span className="tabular-nums text-muted-foreground">{completedTasks}/{plan.tasks.length} terminées · {progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{width: progress + "%"}}/></div></div>
      {revision && <div className="space-y-2 rounded-md border border-primary/30 p-3"><div className="text-sm font-medium">Révision proposée · v{revision.revisionNumber}</div><p className="text-sm text-muted-foreground">{revision.rationale}</p><div className="space-y-1">{revision.proposal.tasks.map(task => <div key={task.id} className="text-xs"><span className="font-medium">{task.title}</span> — {task.instructions}</div>)}</div><div className="flex gap-2"><Button size="sm" onClick={applyRevision} disabled={busy}>Appliquer cette révision</Button><Button size="sm" variant="outline" onClick={() => setRevision(null)} disabled={busy}>Ignorer</Button></div></div>}
      <div className="space-y-2">{plan.tasks.map((task,index) => <div key={task.id} className="rounded-xl border border-border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2"><span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-semibold">{index+1}</span><span className="truncate text-sm font-medium">{task.title}</span></div><Badge variant={task.status === "completed" || task.status === "verified" ? "default" : task.status === "failed" ? "destructive" : task.status === "running" ? "secondary" : "outline"}>{task.status}</Badge></div>{task.error && <p className="mt-1 text-xs text-destructive">{task.error}</p>}{task.result && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{task.result.slice(0, 800)}</p>}{task.verificationCriteria && <div className="mt-2 border-t border-border pt-2"><p className="text-xs text-muted-foreground">Critères : {task.verificationCriteria}</p><div className="mt-1 flex items-center gap-2"><span className="text-xs">Vérification : {task.verificationStatus ?? "pending"}</span>{task.status === "completed" && <Button size="sm" variant="outline" onClick={() => verify(task.id)} disabled={busy}>Vérifier le résultat</Button>}</div>{task.verificationResult && <p className="mt-1 text-xs text-muted-foreground">{task.verificationResult}</p>}</div>}</div>)}</div>
      {events.length > 0 && <div className="space-y-1 border-t border-border pt-3"><div className="text-xs font-medium">Événements récents</div>{events.slice(-8).map((event, index) => <div key={index} className="text-xs text-muted-foreground">{event.type === "agentEvent" ? String(event.event.message ?? event.event.text ?? event.event.status ?? "Événement agent") : event.type === "taskStarted" ? "Tâche démarrée : " + event.taskId : event.type === "taskFinished" ? "Tâche terminée : " + event.taskId + " (" + event.status + ")" : "Plan terminé : " + event.status}</div>)}</div>}
    </Card>}
  </section>;
}
