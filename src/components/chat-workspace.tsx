import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Activity, ArrowUp, Bot, Check, Clock3, Copy, MessageSquare, Pencil, Plus, Search, Settings2, Sparkles, Square, Trash2, X } from "lucide-react";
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
import { appendChatDelta, classifyChatError, settleChatMessage, transitionChatRequest, type ChatRequestState } from "@/services/chat-lifecycle";
import type { ChatHistoryEntry } from "@/services/chat-persistence";
import { persistChatDraft, readChatDraft } from "@/services/chat-draft";
import { createChatConversation, deriveChatConversationTitle, persistChatConversations, readChatConversations } from "@/services/chat-conversations";
import { copyChatMessage } from "@/services/chat-clipboard";
import { ChatMarkdown } from "@/components/chat-markdown";

type ChatEntry = ChatHistoryEntry;
type ChatHistoryUpdate = ChatEntry[] | ((current: ChatEntry[]) => ChatEntry[]);
type DraftUpdate = string | ((current: string) => string);

function readInitialChatState() {
  const saved = readChatConversations();
  const conversations = saved.length ? saved : [createChatConversation([], readChatDraft())];
  const firstConversation = conversations[0];
  if (!firstConversation) {
    const fallback = createChatConversation([], readChatDraft());
    return { conversations: [fallback], activeId: fallback.id };
  }
  return { conversations, activeId: firstConversation.id };
}

export function ChatWorkspace() {
  const ai = useOpenRouterStatus();
  const agentQuery = useAgents();
  const [chatState, setChatState] = useState(readInitialChatState);
  const [conversationQuery, setConversationQuery] = useState("");
  const [conversationSort, setConversationSort] = useState<"recent" | "oldest" | "title">("recent");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const activeConversation = chatState.conversations.find((conversation) => conversation.id === chatState.activeId) ?? chatState.conversations[0] ?? createChatConversation();
  const conversations = chatState.conversations;
  const history = activeConversation.messages;
  const draft = activeConversation.draft;
  const setHistory = (update: ChatHistoryUpdate) => {
    setChatState((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) => {
        if (conversation.id !== current.activeId) return conversation;
        const messages = typeof update === "function" ? update(conversation.messages) : update;
        return {
          ...conversation,
          messages,
          updatedAt: new Date().toISOString(),
          title: conversation.title === "Nouvelle conversation" ? deriveChatConversationTitle(messages) : conversation.title,
        };
      }),
    }));
  };
  const setDraft = (update: DraftUpdate) => {
    setChatState((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) => conversation.id === current.activeId
        ? { ...conversation, draft: typeof update === "function" ? update(conversation.draft) : update, updatedAt: new Date().toISOString() }
        : conversation),
    }));
  };
  const [target, setTarget] = useState("leanna");
  const [busy, setBusy] = useState(false);
  const [runStatus, setRunStatus] = useState("");
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [requestState, setRequestState] = useState<ChatRequestState>("idle");
  const activeRequestRef = useRef<string | null>(null);
  const pendingAgentStopRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const agents = agentQuery.data ?? [];
  const selectedAgent = useMemo(() => agents.find((agent) => agent.id === target), [agents, target]);
  const runningAgents = agents.filter((agent) => agent.status === "running");
  const visibleConversations = useMemo(() => {
    const query = conversationQuery.trim().toLocaleLowerCase();
    return conversations
      .filter((conversation) => !query || conversation.title.toLocaleLowerCase().includes(query)
        || conversation.messages.some((message) => message.content.toLocaleLowerCase().includes(query)))
      .sort((a, b) => conversationSort === "title"
        ? a.title.localeCompare(b.title, "fr", { sensitivity: "base" })
        : conversationSort === "oldest"
          ? a.updatedAt.localeCompare(b.updatedAt)
          : b.updatedAt.localeCompare(a.updatedAt));
  }, [conversations, conversationQuery, conversationSort]);

  useEffect(() => {
    persistChatConversations(conversations);
    if (typeof bottomRef.current?.scrollIntoView === "function") {
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [conversations]);

  useEffect(() => {
    persistChatDraft(draft);
  }, [draft]);

  const addEntry = (entry: ChatEntry) => setHistory((current) => [...current, entry].slice(-100));

  const copyMessage = async (message: string) => {
    try {
      await copyChatMessage(message);
      toast.success("Message copié.");
    } catch {
      toast.error("Copie impossible", {
        description: "Le presse-papiers n’est pas accessible. Vous pouvez sélectionner le texte manuellement.",
      });
    }
  };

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
    addEntry({ id: crypto.randomUUID(), role: "user", content: prompt, createdAt: new Date().toISOString(), status: "completed" });
    setBusy(true);
    setRequestState((current) => transitionChatRequest(current, "starting"));

    if (selectedAgent) {
      const requestId = crypto.randomUUID();
      activeRequestRef.current = requestId;
      pendingAgentStopRef.current = false;
      setCancelling(false);
      setRunStatus("Démarrage de l'agent…");
      setActiveRunId(null);
      const responseId = crypto.randomUUID();
      addEntry({ id: responseId, requestId, role: "assistant", content: "", status: "pending", createdAt: new Date().toISOString(), agentName: selectedAgent.name });
      try {
        await agentsApi.run(selectedAgent.id, prompt, (event: RunEvent) => {
          if (activeRequestRef.current !== requestId) return;
          if (event.type === "step") {
            setRequestState((current) => current === "cancellation_requested" ? current : transitionChatRequest(current, "active"));
            setRunStatus(event.message);
            setActiveRunId(event.runId);
            setHistory((current) => current.map((item) => item.id === responseId && item.requestId === requestId && item.status !== "completed" && item.status !== "cancelled" && item.status !== "failed" ? { ...item, runId: event.runId, status: "streaming" } : item));
            if (pendingAgentStopRef.current) {
              pendingAgentStopRef.current = false;
              void agentsApi.stop(event.runId).catch((error) => {
                setCancelling(false);
                setRequestState((current) => transitionChatRequest(current, "active"));
                setRunStatus("Échec de la demande d'arrêt");
                toast.error("Arrêt impossible", { description: String(error) });
              });
            }
          }
          if (event.type === "delta") {
            setRequestState((current) => current === "cancellation_requested" ? current : transitionChatRequest(current, "active"));
            setHistory((current) => current.map((item) => item.id === responseId ? appendChatDelta(item as ChatEntry, requestId, event.text) : item));
          }
          if (event.type === "finished") {
            const status = event.status === "completed" ? "completed" : event.status === "cancelled" ? "cancelled" : "failed";
            setRequestState((current) => transitionChatRequest(current, status));
            setRunStatus(status === "completed" ? "Mission terminée" : status === "cancelled" ? "Mission arrêtée" : "Mission en échec");
            setHistory((current) => current.map((item) => item.id === responseId
              ? settleChatMessage(item as ChatEntry, requestId, status, event.error ? { error: classifyChatError(new Error(event.error)) } : {})
              : item));
            setActiveRunId(null);
            setCancelling(false);
            activeRequestRef.current = null;
            void agentQuery.refetch();
          }
        });
      } catch (error) {
        const details = classifyChatError(error);
        setRequestState((current) => transitionChatRequest(current, "failed"));
        setRunStatus("Erreur d'exécution");
        setHistory((current) => current.map((item) => item.id === responseId
          ? settleChatMessage(item as ChatEntry, requestId, "failed", { error: details })
          : item));
        toast.error(details.message, { description: details.technicalMessage });
      } finally {
        if (activeRequestRef.current === requestId) activeRequestRef.current = null;
        pendingAgentStopRef.current = false;
        setCancelling(false);
        setBusy(false);
        void agentQuery.refetch();
      }
      return;
    }

    const requestId = crypto.randomUUID();
    activeRequestRef.current = requestId;
    setRunStatus("");
    setCancelling(false);
    const responseId = crypto.randomUUID();
    addEntry({ id: responseId, requestId, role: "assistant", content: "", status: "pending", createdAt: new Date().toISOString() });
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
        onDelta: (delta) => {
          if (activeRequestRef.current !== requestId) return;
          setRequestState((current) => current === "cancellation_requested" ? current : transitionChatRequest(current, "active"));
          setHistory((current) => current.map((item) => item.id === responseId ? appendChatDelta(item as ChatEntry, requestId, delta) : item));
        },
      });
      setRequestState((current) => transitionChatRequest(current, result.cancelled ? "cancelled" : "completed"));
      setHistory((current) => current.map((item) => {
        if (item.id !== responseId) return item;
        const withFinalContent = !item.content && result.content ? { ...item, content: result.content } : item;
        return settleChatMessage(withFinalContent as ChatEntry, requestId, result.cancelled ? "cancelled" : "completed", { finishReason: result.finishReason });
      }));
      if (result.cancelled) setRunStatus("Réponse interrompue");
      else if (result.finishReason) setRunStatus(`Réponse terminée · ${result.finishReason}`);
    } catch (error) {
      const details = classifyChatError(error);
      setRequestState((current) => transitionChatRequest(current, "failed"));
      setHistory((current) => current.map((item) => item.id === responseId
        ? settleChatMessage(item as ChatEntry, requestId, "failed", { error: details })
        : item));
      toast.error(details.message, { description: details.technicalMessage });
    } finally {
      if (activeRequestRef.current === requestId) activeRequestRef.current = null;
      setCancelling(false);
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!activeRequestRef.current || cancelling) return;
    setCancelling(true);
    setRequestState((current) => transitionChatRequest(current, "cancellation_requested"));
    setRunStatus("Annulation demandée…");
    if (activeRunId) {
      try {
        await agentsApi.stop(activeRunId);
        setRunStatus("Arrêt en cours de confirmation…");
        void agentQuery.refetch();
      } catch (error) {
        setCancelling(false);
        setRequestState((current) => transitionChatRequest(current, "active"));
        setRunStatus("Échec de la demande d'arrêt");
        toast.error("Arrêt impossible", { description: String(error) });
      }
      return;
    }
    if (selectedAgent) {
      // The runtime only publishes its runId with the first step event.
      pendingAgentStopRef.current = true;
      setRunStatus("Arrêt en attente de l'identifiant d'exécution…");
      return;
    }
    try {
      const accepted = await openrouter.cancelChat(activeRequestRef.current);
      if (!accepted) {
        setCancelling(false);
        setRequestState((current) => transitionChatRequest(current, "active"));
        setRunStatus("Aucune annulation confirmée");
        toast.error("L'annulation n'a pas été confirmée par le runtime.");
      } else {
        setRunStatus("Annulation en cours de confirmation…");
      }
    } catch (error) {
      setCancelling(false);
      setRequestState((current) => transitionChatRequest(current, "active"));
      setRunStatus("Échec de la demande d'annulation");
      toast.error("Arrêt impossible", { description: String(error) });
    }
  };

  const newConversation = () => {
    const conversation = createChatConversation();
    setChatState((current) => ({
      conversations: [...current.conversations, conversation].slice(-100),
      activeId: conversation.id,
    }));
    setActiveRunId(null);
    setRequestState("idle");
    setRunStatus("");
  };

  const selectConversation = (conversationId: string) => {
    if (busy || conversationId === chatState.activeId) return;
    setChatState((current) => ({ ...current, activeId: conversationId }));
    setRenamingId(null);
    setConfirmDeleteId(null);
    setActiveRunId(null);
    setRequestState("idle");
    setRunStatus("");
  };

  const beginRename = (conversationId: string, title: string) => {
    setRenamingId(conversationId);
    setRenameValue(title);
    setConfirmDeleteId(null);
  };

  const saveRename = (conversationId: string) => {
    const title = renameValue.trim().replace(/\s+/g, " ").slice(0, 60);
    if (!title) return;
    setChatState((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) => conversation.id === conversationId
        ? { ...conversation, title, updatedAt: new Date().toISOString() }
        : conversation),
    }));
    setRenamingId(null);
  };

  const deleteConversation = (conversationId: string) => {
    setChatState((current) => {
      const remaining = current.conversations.filter((conversation) => conversation.id !== conversationId);
      if (remaining.length) return {
        conversations: remaining,
        activeId: current.activeId === conversationId ? remaining[0]!.id : current.activeId,
      };
      const replacement = createChatConversation();
      return { conversations: [replacement], activeId: replacement.id };
    });
    setConfirmDeleteId(null);
    setRenamingId(null);
    setActiveRunId(null);
    setRequestState("idle");
    setRunStatus("");
  };

  const formatActivityDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date inconnue" : new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" }).format(date);
  };

  return (
    <section data-request-state={requestState} className="mx-auto flex min-h-[min(760px,calc(100vh-9rem))] w-full max-w-7xl flex-col">
      <header className="flex min-h-12 flex-nowrap items-center justify-between gap-2 border-b border-border/70 px-1 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {selectedAgent ? <Bot className="size-5" /> : <Sparkles className="size-5" />}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-[13px] font-semibold leading-4">{selectedAgent?.name ?? "Leanna"}</h3>
            <p className="truncate text-[11px] leading-4 text-muted-foreground">{selectedAgent ? "Agent · Mission personnalisée" : ai.data?.defaultModel ?? "Assistant IA"}</p>
          </div>
          <Badge variant={selectedAgent ? "secondary" : ai.data?.configured && ai.data.defaultModel ? "outline" : "destructive"} className="hidden sm:inline-flex">
            {selectedAgent ? "Agent" : ai.data?.configured && ai.data.defaultModel ? "En ligne" : "À configurer"}
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <label className="sr-only" htmlFor="chat-target">Choisir un assistant</label>
          <select id="chat-target" aria-label="Assistant ou agent" className="h-8 max-w-[190px] rounded-lg border border-border/70 bg-background px-2.5 text-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" value={target} onChange={(event) => setTarget(event.target.value)} disabled={busy}>
            <option value="leanna">Leanna · OpenRouter</option>
            {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select>
          <Button asChild size="icon" variant="ghost" className="size-8" aria-label="Gérer les agents" title="Gérer les agents">
            <Link to="/agents"><Bot /></Link>
          </Button>
          <Button asChild size="icon" variant="ghost" className="size-8" aria-label="Paramètres des modèles" title="Paramètres des modèles">
            <Link to="/models"><Settings2 /></Link>
          </Button>
          <Button size="icon" variant="ghost" className="size-8" aria-label="Créer une conversation" title="Nouvelle conversation" onClick={newConversation} disabled={busy}>
            <Plus />
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 pt-3 lg:grid-cols-[minmax(0,1fr)_260px]">
        <main className="flex min-h-0 min-w-0 flex-col">
      <div className="flex-1 overflow-y-auto px-1 py-6 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input aria-label="Rechercher une conversation" value={conversationQuery} onChange={(event) => setConversationQuery(event.target.value)} placeholder="Rechercher dans les conversations…" className="h-9 w-full rounded-xl border border-border/70 bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <label className="sr-only" htmlFor="chat-conversation-sort">Trier les conversations</label>
          <select id="chat-conversation-sort" aria-label="Trier les conversations" value={conversationSort} onChange={(event) => setConversationSort(event.target.value as typeof conversationSort)} className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs">
            <option value="recent">Plus récentes</option><option value="oldest">Plus anciennes</option><option value="title">Titre A–Z</option>
          </select>
        </div>
        <nav aria-label="Conversations" className="flex min-w-0 items-start gap-2 overflow-x-auto pb-1">
          {visibleConversations.map((conversation) => (
            <div key={conversation.id} className={conversation.id === chatState.activeId ? "min-w-40 max-w-56 shrink-0 rounded-xl border border-primary/25 bg-primary/5 p-2" : "min-w-40 max-w-56 shrink-0 rounded-xl border border-border/60 p-2"}>
              {renamingId === conversation.id ? (
                <div className="flex items-center gap-1">
                  <input autoFocus aria-label="Nouveau titre de conversation" value={renameValue} maxLength={60} onChange={(event) => setRenameValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveRename(conversation.id); if (event.key === "Escape") setRenamingId(null); }} className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs" />
                  <Button size="icon" variant="ghost" className="size-7" aria-label="Enregistrer le titre" disabled={!renameValue.trim()} onClick={() => saveRename(conversation.id)}><Check className="size-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="size-7" aria-label="Annuler le renommage" onClick={() => setRenamingId(null)}><X className="size-3.5" /></Button>
                </div>
              ) : (
                <button type="button" onClick={() => selectConversation(conversation.id)} disabled={busy} aria-current={conversation.id === chatState.activeId ? "page" : undefined} title={conversation.title} className="block w-full truncate text-left text-xs font-medium">{conversation.title}</button>
              )}
              <div className="mt-1 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="size-3" />{formatActivityDate(conversation.updatedAt)}</span>
                <div className="flex items-center gap-0.5">
                  {confirmDeleteId === conversation.id ? <>
                    <span className="text-[10px] text-destructive">Supprimer ?</span>
                    <Button size="icon" variant="ghost" className="size-7 text-destructive" aria-label="Confirmer la suppression" onClick={() => deleteConversation(conversation.id)}><Check className="size-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="size-7" aria-label="Annuler la suppression" onClick={() => setConfirmDeleteId(null)}><X className="size-3.5" /></Button>
                  </> : <>
                    <Button size="icon" variant="ghost" className="size-7" aria-label={`Renommer ${conversation.title}`} title="Renommer" disabled={busy} onClick={() => beginRename(conversation.id, conversation.title)}><Pencil className="size-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-destructive" aria-label={`Supprimer ${conversation.title}`} title="Supprimer" disabled={busy} onClick={() => { setConfirmDeleteId(conversation.id); setRenamingId(null); }}><Trash2 className="size-3.5" /></Button>
                  </>}
                </div>
              </div>
            </div>
          ))}
          {!visibleConversations.length && <p className="px-2 py-3 text-xs text-muted-foreground">Aucune conversation correspondante.</p>}
        </nav>
      </section>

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
                  {entry.content ? entry.role === "assistant"
                    ? <ChatMarkdown content={entry.content} onCopyCode={(code) => void copyMessage(code)} />
                    : <p className="whitespace-pre-wrap break-words text-[14px] leading-7 sm:text-[15px]">{entry.content}</p>
                    : entry.role === "assistant" && entry.status === "pending" || entry.role === "assistant" && entry.status === "streaming" ? <p className="text-sm text-muted-foreground">{entry.status === "pending" ? "En attente de la réponse…" : "Génération en cours…"}</p> : entry.role === "assistant" && entry.status === "completed" ? <p className="text-sm text-muted-foreground">Le modèle a terminé sans retourner de contenu.</p> : entry.role === "assistant" && entry.status === "cancelled" ? <p className="text-sm text-muted-foreground">Réponse interrompue avant réception de contenu.</p> : null}
                  {entry.role === "assistant" && (entry.status === "pending" || entry.status === "streaming") && <span className="inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary/70" />}
                  {entry.role === "assistant" && entry.error && <div role="alert" className="mt-2 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm"><p className="font-medium text-destructive">{entry.error.message}</p><details className="mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer">Détails techniques</summary><p className="mt-1 break-words">{entry.error.technicalMessage}</p></details></div>}
                  {entry.role === "assistant" && entry.content && <p className="mt-2 text-[10px] text-muted-foreground/70">{new Date(entry.createdAt).toLocaleTimeString()}</p>}
                  {entry.content && <Button onClick={() => void copyMessage(entry.content)} variant="ghost" size="icon" className="mt-1 size-7 rounded-lg text-muted-foreground" aria-label="Copier le message" title="Copier le message"><Copy className="size-3.5" /></Button>}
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
            <div className="flex items-center gap-2">
              {draft && !busy && <Button onClick={() => setDraft("")} variant="ghost" size="icon" className="size-9 rounded-xl" aria-label="Effacer le brouillon" title="Effacer le brouillon"><X className="size-4" /></Button>}
              {busy ? (
              <Button onClick={() => void stop()} variant="destructive" size="icon" className="size-9 rounded-xl" aria-label="Arrêter la génération" disabled={cancelling}><Square className="size-4" /></Button>
            ) : (
              <Button onClick={() => void send()} size="icon" className="size-9 rounded-xl" aria-label="Envoyer le message" disabled={!draft.trim()}><ArrowUp className="size-4" /></Button>
              )}
            </div>
          </div>
        </div>
        <div className="mx-auto mt-2 flex max-w-3xl items-center justify-between px-2 text-[10px] text-muted-foreground/70">
          <span>{selectedAgent ? "Votre message lancera une mission." : "Leanna peut faire des erreurs. Vérifiez les informations importantes."}</span>
          <Link to="/agents" className="inline-flex items-center gap-1 transition-colors hover:text-foreground"><Activity className="size-3" />{runningAgents.length ? `${runningAgents.length} en cours` : "Agents"}</Link>
        </div>
      </footer>
        </main>

        <aside aria-label="Historique des conversations" className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/60 bg-card/30 lg:sticky lg:top-2 lg:max-h-[calc(100vh-12rem)]">
          <div className="border-b border-border/60 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold">Historique</h4>
              <span className="text-[10px] tabular-nums text-muted-foreground">{conversations.length}</span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input aria-label="Rechercher une conversation" value={conversationQuery} onChange={(event) => setConversationQuery(event.target.value)} placeholder="Rechercher…" className="h-8 w-full rounded-lg border border-border/70 bg-background pl-8 pr-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            <label className="sr-only" htmlFor="chat-conversation-sort">Trier les conversations</label>
            <select id="chat-conversation-sort" aria-label="Trier les conversations" value={conversationSort} onChange={(event) => setConversationSort(event.target.value as typeof conversationSort)} className="mt-2 h-8 w-full rounded-lg border border-border/70 bg-background px-2 text-xs">
              <option value="recent">Plus récentes</option><option value="oldest">Plus anciennes</option><option value="title">Titre A–Z</option>
            </select>
          </div>
          <nav aria-label="Conversations" className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {visibleConversations.map((conversation) => (
              <div key={conversation.id} className={conversation.id === chatState.activeId ? "rounded-lg border border-primary/25 bg-primary/5 p-2" : "rounded-lg border border-transparent p-2 transition-colors hover:border-border/60 hover:bg-accent/40"}>
                {renamingId === conversation.id ? (
                  <div className="flex items-center gap-1">
                    <input autoFocus aria-label="Nouveau titre de conversation" value={renameValue} maxLength={60} onChange={(event) => setRenameValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveRename(conversation.id); if (event.key === "Escape") setRenamingId(null); }} className="h-7 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs" />
                    <Button size="icon" variant="ghost" className="size-6" aria-label="Enregistrer le titre" disabled={!renameValue.trim()} onClick={() => saveRename(conversation.id)}><Check className="size-3" /></Button>
                    <Button size="icon" variant="ghost" className="size-6" aria-label="Annuler le renommage" onClick={() => setRenamingId(null)}><X className="size-3" /></Button>
                  </div>
                ) : (
                  <button type="button" onClick={() => selectConversation(conversation.id)} disabled={busy} aria-current={conversation.id === chatState.activeId ? "page" : undefined} title={conversation.title} className="block w-full truncate text-left text-xs font-medium">{conversation.title}</button>
                )}
                <div className="mt-1 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="size-3" />{formatActivityDate(conversation.updatedAt)}</span>
                  <div className="flex items-center gap-0.5">
                    {confirmDeleteId === conversation.id ? <>
                      <span className="text-[10px] text-destructive">Supprimer ?</span>
                      <Button size="icon" variant="ghost" className="size-6 text-destructive" aria-label="Confirmer la suppression" onClick={() => deleteConversation(conversation.id)}><Check className="size-3" /></Button>
                      <Button size="icon" variant="ghost" className="size-6" aria-label="Annuler la suppression" onClick={() => setConfirmDeleteId(null)}><X className="size-3" /></Button>
                    </> : <>
                      <Button size="icon" variant="ghost" className="size-6" aria-label={`Renommer ${conversation.title}`} title="Renommer" disabled={busy} onClick={() => beginRename(conversation.id, conversation.title)}><Pencil className="size-3" /></Button>
                      <Button size="icon" variant="ghost" className="size-6 text-muted-foreground hover:text-destructive" aria-label={`Supprimer ${conversation.title}`} title="Supprimer" disabled={busy} onClick={() => { setConfirmDeleteId(conversation.id); setRenamingId(null); }}><Trash2 className="size-3" /></Button>
                    </>}
                  </div>
                </div>
              </div>
            ))}
            {!visibleConversations.length && <p className="px-2 py-4 text-xs text-muted-foreground">Aucune conversation correspondante.</p>}
          </nav>
          <div className="border-t border-border/60 p-2">
            <Button onClick={newConversation} disabled={busy} variant="outline" size="sm" className="h-8 w-full justify-start gap-2 text-xs"><Plus className="size-3.5" />Nouvelle conversation</Button>
          </div>
        </aside>
      </div>
    </section>
  );
}
