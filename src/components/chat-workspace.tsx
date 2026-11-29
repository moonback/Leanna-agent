import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Activity, ArrowUp, Bot, MessageSquare, Plus, Settings2, Sparkles, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
    <section className="mx-auto flex min-h-[min(760px,calc(100vh-11rem))] w-full max-w-5xl flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-1 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {selectedAgent ? <Bot className="size-5" /> : <Sparkles className="size-5" />}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{selectedAgent?.name ?? "Leanna"}</h3>
            <p className="truncate text-xs text-muted-foreground">{selectedAgent ? "Agent · Mission personnalisée" : ai.data?.defaultModel ?? "Assistant IA"}</p>
          </div>
          <Badge variant={selectedAgent ? "secondary" : ai.data?.configured && ai.data.defaultModel ? "outline" : "destructive"} className="hidden sm:inline-flex">
            {selectedAgent ? "Agent" : ai.data?.configured && ai.data.defaultModel ? "En ligne" : "À configurer"}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="chat-target">Choisir un assistant</label>
          <select id="chat-target" aria-label="Assistant ou agent" className="h-9 max-w-[210px] rounded-xl border border-border/70 bg-background px-3 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" value={target} onChange={(event) => setTarget(event.target.value)} disabled={busy}>
            <option value="leanna">Leanna · OpenRouter</option>
            {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select>
          <Button asChild size="icon" variant="ghost" aria-label="Gérer les agents" title="Gérer les agents">
            <Link to="/agents"><Bot /></Link>
          </Button>
          <Button asChild size="icon" variant="ghost" aria-label="Paramètres des modèles" title="Paramètres des modèles">
            <Link to="/models"><Settings2 /></Link>
          </Button>
          <Button size="icon" variant="ghost" aria-label="Effacer la conversation" title="Nouvelle conversation" onClick={clearHistory} disabled={!history.length || busy}>
            <Plus />
          </Button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-1 py-7 sm:px-5">
        {!history.length ? (
          <div className="flex min-h-[430px] flex-col items-center justify-center pb-8 text-center">
            <div className="mb-6 flex size-14 items-center justify-center rounded-2xl border border-primary/15 bg-primary/10 text-primary shadow-sm">
              <Sparkles className="size-7" />
            </div>
            <h4 className="text-2xl font-semibold tracking-tight sm:text-3xl">Que souhaitez-vous faire ?</h4>
            <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
              Posez une question, explorez une idée ou confiez une tâche à l’un de vos agents.
            </p>
            <div className="mt-8 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => setDraft("Aide-moi à organiser mon prochain projet.")} className="group rounded-2xl border border-border/70 bg-card/60 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:bg-accent/60">
                <MessageSquare className="mb-3 size-4 text-primary" />
                <span className="block text-sm font-medium">Organiser un projet</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">Structurer les étapes et définir les priorités.</span>
              </button>
              <button type="button" onClick={() => setDraft("Analyse le code de mon projet et propose des améliorations.")} className="group rounded-2xl border border-border/70 bg-card/60 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:bg-accent/60">
                <Activity className="mb-3 size-4 text-primary" />
                <span className="block text-sm font-medium">Analyser un projet</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">Repérer les améliorations possibles dans le code.</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-8">
            {history.map((entry) => (
              <article key={entry.id} className={entry.role === "user" ? "flex justify-end" : "flex items-start gap-3 sm:gap-4"}>
                {entry.role === "assistant" && (
                  <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    {entry.agentName ? <Bot className="size-4" /> : <Sparkles className="size-4" />}
                  </div>
                )}
                <div className={entry.role === "user" ? "max-w-[88%] rounded-3xl rounded-br-lg bg-muted px-4 py-3 text-foreground sm:px-5" : "min-w-0 max-w-[calc(100%-2.75rem)] flex-1 pt-1"}>
                  {entry.agentName && <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary"><Bot className="size-3.5" />{entry.agentName}</div>}
                  <p className="whitespace-pre-wrap break-words text-[14px] leading-7 sm:text-[15px]">{entry.content || (busy ? " " : "Aucune réponse retournée.")}</p>
                  {!entry.content && busy && entry.role === "assistant" && <span className="inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary/70" />}
                  {entry.role === "assistant" && entry.content && <p className="mt-2 text-[10px] text-muted-foreground/70">{new Date(entry.createdAt).toLocaleTimeString()}</p>}
                </div>
              </article>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <footer className="sticky bottom-0 z-10 bg-gradient-to-t from-background via-background/95 to-transparent px-0 pb-2 pt-5 sm:px-5">
        {selectedAgent && (
          <div className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Bot className="size-3.5 text-primary" />
            <span>Mission envoyée à <strong className="font-medium text-foreground">{selectedAgent.name}</strong></span>
            <Badge variant="outline" className="max-w-[180px] truncate">{selectedAgent.modelId}</Badge>
            {runStatus && <span className="text-primary">{runStatus}</span>}
          </div>
        )}
        <div className="mx-auto max-w-3xl rounded-[1.65rem] border border-border/80 bg-card shadow-[0_8px_35px_-18px_rgba(0,0,0,0.28)] transition-all focus-within:border-primary/35 focus-within:shadow-[0_10px_40px_-18px_rgba(0,0,0,0.35)]">
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }}
            placeholder={selectedAgent ? "Décrivez la mission à confier à l'agent…" : "Envoyer un message à Leanna…"}
            className="min-h-14 max-h-48 resize-none border-0 bg-transparent px-5 pb-2 pt-4 text-sm leading-6 shadow-none ring-0 focus-visible:ring-0"
            disabled={busy}
          />
          <div className="flex items-center justify-between gap-3 px-3 pb-3">
            <div className="flex min-w-0 items-center gap-2 pl-2 text-[11px] text-muted-foreground">
              <span className="hidden sm:inline">Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne</span>
              {runningAgents.length > 0 && <span className="inline-flex items-center gap-1.5"><span className="size-1.5 animate-pulse rounded-full bg-success" />{runningAgents.length} agent{runningAgents.length > 1 ? "s" : ""} actif{runningAgents.length > 1 ? "s" : ""}</span>}
            </div>
            {busy ? (
              <Button onClick={() => void stop()} variant="destructive" size="icon" className="size-9 rounded-xl" aria-label="Arrêter la génération"><Square className="size-4" /></Button>
            ) : (
              <Button onClick={() => void send()} size="icon" className="size-9 rounded-xl" aria-label="Envoyer le message" disabled={!draft.trim()}><ArrowUp className="size-4" /></Button>
            )}
          </div>
        </div>
        <div className="mx-auto mt-2 flex max-w-3xl items-center justify-between px-2 text-[10px] text-muted-foreground/70">
          <span>{selectedAgent ? "Votre message lancera une mission." : "Leanna peut faire des erreurs. Vérifiez les informations importantes."}</span>
          <Link to="/agents" className="inline-flex items-center gap-1 transition-colors hover:text-foreground"><Activity className="size-3" />{runningAgents.length ? `${runningAgents.length} en cours` : "Agents"}</Link>
        </div>
      </footer>
    </section>
  );
}
