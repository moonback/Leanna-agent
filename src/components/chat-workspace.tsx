import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Activity, Bot, MessageSquare, Plus, Send, Settings2, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useAgents } from "@/hooks/use-agents";
import { useOpenRouterStatus } from "@/hooks/use-openrouter";
import { agents as agentsApi } from "@/services/agents";
import { openrouter } from "@/services/openrouter";
import type { ChatMessage } from "@/types/openrouter";
import type { RunEvent } from "@/types/agents";

type ChatEntry = { id: string; role: "user" | "assistant"; content: string; createdAt: string; agentName?: string };
const STORAGE_KEY = "leanna.home-chat.v1";

function readHistory(): ChatEntry[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is ChatEntry =>
      !!item && typeof item.id === "string" && (item.role === "user" || item.role === "assistant") && typeof item.content === "string",
    ) : [];
  } catch {
    return [];
  }
}

export function ChatWorkspace() {
  const ai = useOpenRouterStatus();
  const agentQuery = useAgents();
  const [history, setHistory] = useState<ChatEntry[]>(readHistory);
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState("leanna");
  const [busy, setBusy] = useState(false);
  const [activeRequest, setActiveRequest] = useState<string | null>(null);
  const [runStatus, setRunStatus] = useState("");
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const agents = agentQuery.data ?? [];
  const selectedAgent = useMemo(() => agents.find((agent) => agent.id === target), [agents, target]);
  const runningAgents = agents.filter((agent) => agent.status === "running");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(-100)));
    // JSDOM does not implement scrollIntoView; keep the effect safe in tests and non-browser environments.
    if (typeof bottomRef.current?.scrollIntoView === "function") {
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [history]);

  const addEntry = (entry: ChatEntry) => setHistory((current) => [...current, entry].slice(-100));

  const send = async () => {
    const prompt = draft.trim();
    if (!prompt || busy) return;
    if (target === "leanna" && (!ai.data?.configured || !ai.data.defaultModel)) {
      toast.error("Configurez OpenRouter et choisissez un modèle par défaut.", {
        description: "Ouvrez les paramètres des modèles pour terminer la configuration.",
      });
      return;
    }
    if (target !== "leanna" && !selectedAgent) {
      toast.error("Cet agent n'est plus disponible.");
      return;
    }

    setDraft("");
    addEntry({ id: crypto.randomUUID(), role: "user", content: prompt, createdAt: new Date().toISOString() });
    setBusy(true);

    if (selectedAgent) {
      setRunStatus("Démarrage de l'agent…");
      setActiveRunId(null);
      const responseId = crypto.randomUUID();
      addEntry({ id: responseId, role: "assistant", content: "", createdAt: new Date().toISOString(), agentName: selectedAgent.name });
      try {
        await agentsApi.run(selectedAgent.id, prompt, (event: RunEvent) => {
          if (event.type === "step") { setRunStatus(event.message); setActiveRunId(event.runId); }
          if (event.type === "delta") {
            setHistory((current) => current.map((item) => item.id === responseId ? { ...item, content: item.content + event.text } : item));
          }
          if (event.type === "finished") {
            setRunStatus(event.status === "completed" ? "Mission terminée" : event.status === "cancelled" ? "Mission arrêtée" : "Mission en échec");
            setActiveRunId(null);
            if (event.error) {
              setHistory((current) => current.map((item) => item.id === responseId && !item.content ? { ...item, content: event.error ?? "Une erreur est survenue." } : item));
            }
            void agentQuery.refetch();
          }
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setRunStatus("Erreur d'exécution");
        setHistory((current) => current.map((item) => item.id === responseId ? { ...item, content: item.content || message } : item));
        toast.error("Impossible de lancer l'agent", { description: message });
      } finally {
        setBusy(false);
        void agentQuery.refetch();
      }
      return;
    }

    const requestId = crypto.randomUUID();
    setActiveRequest(requestId);
    const responseId = crypto.randomUUID();
    addEntry({ id: responseId, role: "assistant", content: "", createdAt: new Date().toISOString() });
    try {
      const messages: ChatMessage[] = history
        .filter((item) => item.content.trim())
        .slice(-30)
        .map((item) => ({ role: item.role, content: item.content }));
      messages.push({ role: "user", content: prompt });
      const result = await openrouter.chat({
        requestId,
        model: ai.data!.defaultModel!,
        messages,
        onDelta: (delta) => setHistory((current) => current.map((item) => item.id === responseId ? { ...item, content: item.content + delta } : item)),
      });
      if (result.cancelled) setRunStatus("Réponse interrompue");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setHistory((current) => current.map((item) => item.id === responseId ? { ...item, content: item.content || message } : item));
      toast.error("Réponse OpenRouter impossible", { description: message });
    } finally {
      setActiveRequest(null);
      setBusy(false);
    }
  };

  const stop = async () => {
    if (activeRequest) {
      try { await openrouter.cancelChat(activeRequest); } catch { /* The request may already have completed. */ }
    }
    if (activeRunId) {
      try { await agentsApi.stop(activeRunId); } catch (error) { toast.error("Arrêt impossible", { description: String(error) }); }
      void agentQuery.refetch();
    }
    setBusy(false);
    setActiveRequest(null);
    setActiveRunId(null);
  };

  const clearHistory = () => {
    setHistory([]);
    setActiveRunId(null);
    setRunStatus("");
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="flex min-h-[620px] flex-col gap-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="size-4 text-primary" />
            <div>
              <h3 className="font-semibold">Discussion</h3>
              <p className="text-xs text-muted-foreground">Chat IA et lancement de missions</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="Assistant ou agent" className="h-9 max-w-[220px] rounded-md border bg-background px-3 text-sm" value={target} onChange={(event) => setTarget(event.target.value)} disabled={busy}>
              <option value="leanna">Leanna · Chat OpenRouter</option>
              {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </select>
            <Button size="icon" variant="ghost" aria-label="Effacer la conversation" title="Effacer la conversation" onClick={clearHistory} disabled={!history.length || busy}><Trash2 /></Button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!history.length ? (
            <div className="flex min-h-[390px] flex-col items-center justify-center text-center">
              <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10"><MessageSquare className="size-7 text-primary" /></div>
              <h4 className="text-lg font-semibold">Que souhaitez-vous faire ?</h4>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">Discutez avec Leanna ou sélectionnez un agent pour lui confier directement une mission.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setDraft("Aide-moi à organiser mon prochain projet.")}>Organiser un projet</Button>
                <Button variant="outline" size="sm" onClick={() => setDraft("Analyse le code de mon projet et propose des améliorations.")}>Analyser un projet</Button>
              </div>
            </div>
          ) : history.map((entry) => (
            <div key={entry.id} className={entry.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={entry.role === "user" ? "max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-primary-foreground" : "max-w-[90%] rounded-2xl rounded-bl-sm bg-muted px-4 py-3"}>
                {entry.agentName && <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary"><Bot className="size-3.5" />{entry.agentName}</div>}
                <p className="whitespace-pre-wrap break-words text-sm">{entry.content || (busy ? "…" : "Aucune réponse retournée.")}</p>
                <p className="mt-2 text-[10px] opacity-60">{new Date(entry.createdAt).toLocaleTimeString()}</p>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {selectedAgent && (
          <div className="border-t bg-muted/30 px-5 py-3">
            <div className="flex items-center gap-2 text-xs"><Bot className="size-3.5" /><span className="font-medium">{selectedAgent.name}</span><Badge variant="outline">{selectedAgent.modelId}</Badge></div>
            <p className="mt-1 text-xs text-muted-foreground">Votre message sera envoyé comme mission à cet agent.</p>
            {runStatus && <p className="mt-1 text-xs text-primary">{runStatus}</p>}
          </div>
        )}

        <div className="border-t p-4">
          <div className="flex items-end gap-2">
            <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} placeholder={selectedAgent ? "Décrivez la mission à confier à l'agent…" : "Écrivez votre message à Leanna…"} className="max-h-40 min-h-12 resize-y" disabled={busy} />
            {busy ? <Button onClick={() => void stop()} variant="destructive" size="icon" aria-label="Arrêter"><Square /></Button> : <Button onClick={() => void send()} size="icon" aria-label="Envoyer" disabled={!draft.trim()}><Send /></Button>}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Entrée pour envoyer · Maj + Entrée pour un retour à la ligne</p>
        </div>
      </Card>

      <aside className="space-y-4">
        <Card className="gap-3 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><Activity className="size-4 text-primary" /><h3 className="font-semibold">Agents en activité</h3></div>
            <Badge variant={runningAgents.length ? "default" : "outline"}>{runningAgents.length}</Badge>
          </div>
          {runningAgents.length ? runningAgents.map((agent) => (
            <div key={agent.id} className="rounded-lg border p-3">
              <div className="flex items-center gap-2 text-sm font-medium"><span className="size-2 animate-pulse rounded-full bg-success" />{agent.name}</div>
              <p className="mt-1 truncate text-xs text-muted-foreground">{agent.modelId}</p>
            </div>
          )) : <p className="text-sm text-muted-foreground">Aucun agent en cours d'exécution.</p>}
          <Button asChild variant="outline" size="sm" className="w-full"><Link to="/agents"><Bot /> Gérer les agents</Link></Button>
        </Card>

        <Card className="gap-3 p-4">
          <div className="flex items-center gap-2"><Settings2 className="size-4 text-primary" /><h3 className="font-semibold">Configuration IA</h3></div>
          <div className="space-y-1 text-sm"><p className="text-xs text-muted-foreground">Fournisseur</p><p>OpenRouter</p></div>
          <div className="space-y-1 text-sm"><p className="text-xs text-muted-foreground">Modèle par défaut</p><p className="break-all font-mono text-xs">{ai.data?.defaultModel ?? "Non défini"}</p></div>
          <Badge variant={ai.data?.configured && ai.data.defaultModel ? "default" : "destructive"}>{ai.data?.configured && ai.data.defaultModel ? "Prêt" : "Configuration requise"}</Badge>
          <Button asChild variant="outline" size="sm" className="w-full"><Link to="/models"><Plus /> Configurer OpenRouter</Link></Button>
        </Card>

        <Card className="gap-2 p-4">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Tous les agents</h3><Badge variant="outline">{agents.length}</Badge></div>
          {agents.slice(0, 6).map((agent) => (
            <button key={agent.id} type="button" onClick={() => setTarget(agent.id)} className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent">
              <span className="flex min-w-0 items-center gap-2"><Bot className="size-4 shrink-0 text-muted-foreground" /><span className="truncate">{agent.name}</span></span>
              <Badge variant={agent.status === "running" ? "default" : "outline"}>{agent.status === "running" ? "Actif" : agent.status}</Badge>
            </button>
          ))}
          {!agents.length && <p className="text-xs text-muted-foreground">Créez votre premier agent pour le lancer depuis cette discussion.</p>}
        </Card>
      </aside>
    </div>
  );
}
