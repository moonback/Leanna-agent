import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, AudioLines, Bot, CheckCircle2, Mic, MicOff, Radio, Square, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { call } from "@/services/ipc";
import { agents } from "@/services/agents";
import { openrouter } from "@/services/openrouter";
import { settings, DEFAULT_VOICE_SYSTEM_PROMPT } from "@/services/settings";
import type { Agent, AgentInput, AgentRun, RunEvent } from "@/types/agents";

type GeminiStatus = { configured: boolean };
type VoiceLine = { id: number; role: "user" | "assistant" | "system"; text: string };
type VoiceMission = { agent: string; mission: string; status: string; detail: string };

const MODEL = "models/gemini-3.8-live";
const VOICE_TOOLS = [{
  functionDeclarations: [
    { name: "list_agents", description: "Liste les agents disponibles et leur état actuel.", parameters: { type: "OBJECT", properties: {} } },
    { name: "create_agent", description: "Crée un nouvel agent lorsqu’aucun agent existant ne convient à la mission. Déduis un nom et une description précis du besoin exprimé. Demande une précision seulement si le rôle ou le périmètre est réellement ambigu. N’annonce jamais la création avant son succès.", parameters: { type: "OBJECT", properties: { name: { type: "STRING", description: "Nom court et explicite du nouvel agent" }, description: { type: "STRING", description: "Rôle, spécialité et périmètre de l’agent" }, systemPrompt: { type: "STRING", description: "Instructions système détaillées adaptées au rôle (facultatif)" } }, required: ["name", "description"] } },
    { name: "start_agent_mission", description: "Lance une mission sur l'agent choisi. Demande une confirmation orale si la mission ou l'agent n'est pas clair.", parameters: { type: "OBJECT", properties: { agentId: { type: "STRING", description: "Identifiant exact de l'agent" }, mission: { type: "STRING", description: "Mission à exécuter" } }, required: ["agentId", "mission"] } },
    { name: "get_agent_missions", description: "Affiche l'historique récent des missions d'un agent.", parameters: { type: "OBJECT", properties: { agentId: { type: "STRING", description: "Identifiant exact de l'agent" } }, required: ["agentId"] } },
  ],
}];

function encodeBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function decodeBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function toPcm16(input: Float32Array, sourceRate: number, targetRate = 16000) {
  const ratio = sourceRate / targetRate;
  const length = Math.floor(input.length / ratio);
  const pcm = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const sample = Math.max(-1, Math.min(1, (input[Math.floor(i * ratio)] ?? 0)));
    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return new Uint8Array(pcm.buffer);
}

export function VoiceAssistant() {
  const [open, setOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [lines, setLines] = useState<VoiceLine[]>([]);
  const [missions, setMissions] = useState<VoiceMission[]>([]);
  const socket = useRef<WebSocket | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const processor = useRef<ScriptProcessorNode | null>(null);
  const silentGain = useRef<GainNode | null>(null);
  const source = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextPlayback = useRef(0);
  const readyForAudio = useRef(false);
  const lineId = useRef(0);
  const transcriptLineIds = useRef<{ user: number | null; assistant: number | null }>({ user: null, assistant: null });
  const status = useQuery({ queryKey: ["gemini-live", "status"], queryFn: () => call<GeminiStatus>("gemini_live_status"), enabled: open });
  const preferences = useQuery({ queryKey: ["settings"], queryFn: settings.get });
  const voiceEnabled = preferences.data?.["voice.enabled"] !== false;

  const addLine = useCallback((role: VoiceLine["role"], text: string) => {
    if (!text.trim()) return;
    setLines(current => [...current.slice(-29), { id: ++lineId.current, role, text: text.trim() }]);
  }, []);

  const appendTranscript = useCallback((role: "user" | "assistant", chunk: string) => {
    if (!chunk) return;
    setLines(current => {
      const activeId = transcriptLineIds.current[role];
      const existing = activeId == null ? undefined : current.find(line => line.id === activeId);
      if (existing) {
        const separator = existing.text && !/\\s$/.test(existing.text) && !/^[\\s.,!?;:]/.test(chunk) ? " " : "";
        return current.map(line => line.id === activeId ? { ...line, text: (line.text + separator + chunk).trim() } : line);
      }
      const id = ++lineId.current;
      transcriptLineIds.current[role] = id;
      return [...current.slice(-29), { id, role, text: chunk.trim() }];
    });
  }, []);

  const stop = useCallback(() => {
    processor.current?.disconnect();
    silentGain.current?.disconnect();
    source.current?.disconnect();
    stream.current?.getTracks().forEach(track => track.stop());
    audioContext.current?.close().catch(() => undefined);
    socket.current?.close();
    processor.current = null;
    silentGain.current = null;
    source.current = null;
    stream.current = null;
    audioContext.current = null;
    socket.current = null;
    setConnected(false);
    setConnecting(false);
    nextPlayback.current = 0;
    readyForAudio.current = false;
  }, []);

  useEffect(() => () => stop(), [stop]);
  useEffect(() => { if (!voiceEnabled) stop(); }, [voiceEnabled, stop]);

  const playAudio = useCallback((base64: string) => {
    const context = audioContext.current;
    if (!context) return;
    const bytes = decodeBase64(base64);
    const samples = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    const buffer = context.createBuffer(1, samples.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = (samples[i] ?? 0) / 32768;
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(context.destination);
    const startAt = Math.max(context.currentTime + 0.02, nextPlayback.current);
    node.start(startAt);
    nextPlayback.current = startAt + buffer.duration;
  }, []);

  const runTool = useCallback(async (name: string, args: Record<string, unknown>) => {
    if (name === "list_agents") {
      const items = await agents.list();
      return { status: "ok", agents: items.map((agent: Agent) => ({ id: agent.id, name: agent.name, status: agent.status, description: agent.description })) };
    }
    if (name === "create_agent") {
      const agentName = String(args.name ?? "").trim();
      const description = String(args.description ?? "").trim();
      const systemPrompt = String(args.systemPrompt ?? "").trim();
      if (!agentName || !description) {
        return { status: "invalid_argument", retryable: false, message: "Le nom et la description de l'agent sont obligatoires." };
      }
      if (agentName.length > 120 || description.length > 2000) {
        return { status: "invalid_argument", retryable: false, message: "Le nom ou la description dépasse la longueur autorisée." };
      }
      try {
        const existingAgents = await agents.list();
        let modelId = existingAgents[0]?.modelId;
        if (!modelId) {
          const catalog = await openrouter.listModels(false);
          modelId = catalog.find(model => model.isDefault)?.id ?? catalog[0]?.id;
        }
        if (!modelId) {
          return { status: "configuration_required", retryable: false, message: "Aucun modèle OpenRouter disponible. Configurez OpenRouter et choisissez un modèle avant de créer un agent." };
        }
        const input: AgentInput = {
          name: agentName,
          description,
          systemPrompt: systemPrompt || [
            "Tu es " + agentName + ", un agent spécialisé.",
            description,
            "Analyse chaque mission, décompose-la en étapes concrètes, utilise les outils autorisés lorsqu'ils sont disponibles et vérifie tes résultats.",
            "Respecte strictement les permissions, les approbations, les limites de budget et les règles de sécurité de l'application.",
            "N'affirme jamais avoir réalisé une action qui n'a pas été effectivement exécutée."
          ].join("\\n\\n"),
          modelId,
          temperature: 0.7,
          maxTokens: 4096,
          timeoutSecs: 300,
          maxIterations: 5,
          budgetUsd: 1,
        };
        const created = await agents.create(input);
        addLine("system", "Agent créé : " + created.name + " (" + created.modelId + ").");
        return { status: "created", agent: { id: created.id, name: created.name, description: created.description, modelId: created.modelId } };
      } catch (error) {
        return { status: "error", retryable: false, message: "La création de l'agent a échoué : " + String(error) };
      }
    }
    if (name === "get_agent_missions") {
      const agentId = String(args.agentId ?? "");
      const history = await agents.history(agentId);
      const agentList = await agents.list();
      const agentName = agentList.find((agent: Agent) => agent.id === agentId)?.name ?? "Agent";
      setMissions(history.slice(0, 8).map((run: AgentRun) => ({ agent: agentName, mission: run.mission, status: run.status, detail: run.error ?? ("Historique · " + new Date(run.startedAt).toLocaleString()) })));
      return { status: "ok", missions: history.slice(0, 10).map((run: AgentRun) => ({ id: run.id, mission: run.mission, status: run.status, startedAt: run.startedAt, error: run.error })) };
    }
    if (name === "start_agent_mission") {
      const agentId = String(args.agentId ?? "");
      const mission = String(args.mission ?? "").trim();
      if (!agentId || !mission) return { status: "invalid_argument", retryable: false, message: "Agent et mission obligatoires." };
      const items = await agents.list();
      const agent = items.find((item: Agent) => item.id === agentId);
      if (!agent) return { status: "not_found", retryable: false, message: "Agent introuvable. Demande à l'utilisateur de choisir un agent dans la liste." };
      setMissions(current => [{ agent: agent.name, mission, status: "running", detail: "Mission envoyée à l'agent…" }, ...current].slice(0, 8));
      let finished = false;
      let finalStatus = "running";
      let detail = "Exécution en cours";
      try {
        await agents.run(agentId, mission, (event: RunEvent) => {
          if (event.type === "step") {
            detail = event.message;
            setMissions(current => current.map((item, index) => index === 0 && item.agent === agent.name && item.mission === mission ? { ...item, detail } : item));
          }
          if (event.type === "finished") {
            finished = true;
            finalStatus = event.status;
            detail = event.error ?? event.status;
            setMissions(current => current.map((item, index) => index === 0 && item.agent === agent.name && item.mission === mission ? { ...item, status: finalStatus, detail } : item));
          }
        });
        return { status: "ok", retryable: false, agent: agent.name, mission, execution: finished ? finalStatus : "submitted", detail };
      } catch (error) {
        setMissions(current => current.map((item, index) => index === 0 && item.agent === agent.name && item.mission === mission ? { ...item, status: "failed", detail: String(error) } : item));
        return { status: "error", retryable: false, message: String(error) };
      }
    }
    return { status: "unknown_tool", retryable: false, message: "Outil vocal inconnu." };
  }, [addLine]);

  const handleServerMessage = useCallback(async (message: Record<string, any>) => {
    if (message.error) {
      console.error("[Gemini Live] Erreur de protocole Gemini :", message.error);
      addLine("system", "Erreur Gemini : " + JSON.stringify(message.error));
    }
    if (message.setupComplete) {
      console.info("[Gemini Live] setupComplete reçu : session prête.");
      readyForAudio.current = true;
      setConnected(true);
      setConnecting(false);
      addLine("system", "Session vocale connectée. Vous pouvez parler à Leanna.");
    }
    const serverContent = message.serverContent;
    if (serverContent?.inputTranscription?.text) appendTranscript("user", serverContent.inputTranscription.text);
    if (serverContent?.outputTranscription?.text) appendTranscript("assistant", serverContent.outputTranscription.text);
    for (const part of serverContent?.modelTurn?.parts ?? []) {
      if (part.inlineData?.data && String(part.inlineData.mimeType ?? "").includes("audio/pcm")) playAudio(part.inlineData.data);
      // En mode AUDIO, la transcription dédiée est la source d'affichage prioritaire.
      // Le texte du modelTurn sert uniquement de secours pour éviter les doublons.
      if (part.text && !serverContent?.outputTranscription?.text) appendTranscript("assistant", part.text);
    }
    if (serverContent?.turnComplete) {
      transcriptLineIds.current.user = null;
      transcriptLineIds.current.assistant = null;
    }
    const calls = message.toolCall?.functionCalls ?? [];
    if (calls.length && socket.current?.readyState === WebSocket.OPEN) {
      const responses = [];
      for (const call of calls) {
        const result = await runTool(String(call.name), (call.args ?? {}) as Record<string, unknown>);
        responses.push({ id: call.id, name: call.name, response: result });
      }
      socket.current.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
    }
  }, [addLine, appendTranscript, playAudio, runTool]);

  const start = useCallback(async () => {
    if (!status.data?.configured) {
      toast.error("Configurez d'abord votre clé Gemini dans les paramètres.");
      return;
    }
    setConnecting(true);
    try {
      const [token, appSettings] = await Promise.all([
        call<{ token: string }>("gemini_live_create_token"),
        settings.get(),
      ]);
      const systemPrompt = appSettings["voice.system_prompt"]?.trim() || DEFAULT_VOICE_SYSTEM_PROMPT;
      const audio = new AudioContext();
      await audio.resume();
      const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      audioContext.current = audio;
      stream.current = media;
      const ws = new WebSocket("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=" + encodeURIComponent(token.token));
      socket.current = ws;
      ws.onopen = () => {
        console.info("[Gemini Live] WebSocket ouvert; envoi du message setup (jeton masqué).");
        ws.send(JSON.stringify({
          setup: {
            model: MODEL,
            generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } } },
            systemInstruction: { parts: [{ text: systemPrompt + "\\n\\nGESTION DES AGENTS : commence par consulter les agents existants. Si aucun ne possède la spécialité nécessaire, crée un agent adapté avec create_agent, puis utilise-le pour la mission. Réutilise les agents existants lorsqu’ils conviennent. Attends le résultat de l’outil avant d’annoncer une création." }] },
            tools: VOICE_TOOLS,
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          }
        }));
      };
      ws.onmessage = async event => {
        let raw = "";
        try {
          if (typeof event.data === "string") {
            raw = event.data;
          } else if (event.data instanceof Blob) {
            raw = await event.data.text();
          } else if (event.data instanceof ArrayBuffer) {
            raw = new TextDecoder().decode(event.data);
          } else {
            console.warn("[Gemini Live] Type de trame serveur inattendu :", typeof event.data, event.data);
            return;
          }
          const message = JSON.parse(raw) as Record<string, any>;
          console.info("[Gemini Live] Message serveur reçu :", Object.keys(message).join(", "));
          if (message.error) console.error("[Gemini Live] Erreur renvoyée par Google :", message.error);
          void handleServerMessage(message);
        } catch (error) {
          const preview = typeof raw === "string" ? raw.slice(0, 1000) : "(aucun contenu texte)";
          console.error("[Gemini Live] Trame serveur impossible à parser :", {
            error: String(error),
            dataType: event.data?.constructor?.name ?? typeof event.data,
            preview,
          });
        }
      };
      ws.onerror = event => {
        console.error("[Gemini Live] Erreur WebSocket (détails disponibles dans l'onglet Réseau du panneau développeur).", event);
        toast.error("Erreur de connexion Gemini Live. Consultez la console développeur.");
        stop();
      };
      ws.onclose = event => {
        readyForAudio.current = false;
        console.warn("[Gemini Live] WebSocket fermé :", { code: event.code, reason: event.reason, wasClean: event.wasClean });
        if (event.code !== 1000 && socket.current) toast.error("Session Gemini interrompue (" + event.code + ") : " + (event.reason || "sans détail") + ".");
        setConnected(false);
        setConnecting(false);
      };
      const mic = audio.createMediaStreamSource(media);
      const node = audio.createScriptProcessor(4096, 1, 1);
      source.current = mic;
      processor.current = node;
      node.onaudioprocess = process => {
        if (!readyForAudio.current || ws.readyState !== WebSocket.OPEN) return;
        const pcm = toPcm16(process.inputBuffer.getChannelData(0), audio.sampleRate);
        ws.send(JSON.stringify({ realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: encodeBase64(pcm) } } }));
      };
      mic.connect(node);
      const silent = audio.createGain();
      silent.gain.value = 0;
      node.connect(silent);
      silent.connect(audio.destination);
      silentGain.current = silent;
      addLine("system", "Ouverture du microphone et connexion à Gemini 3.8 Live…");
    } catch (error) {
      stop();
      toast.error("Impossible de démarrer le mode vocal", { description: String(error) });
    }
  }, [status.data?.configured, handleServerMessage, addLine, stop]);

  if (!voiceEnabled) {
    return (
      <Button size="sm" variant="ghost" className="size-8 p-0 text-muted-foreground" disabled aria-label="Mode vocal désactivé dans les paramètres" title="Mode vocal désactivé dans les paramètres">
        <MicOff className="size-4" />
      </Button>
    );
  }

  return (
    <>
      <Button
        size="sm"
        variant={connected ? "default" : "outline"}
        className={connected ? "relative gap-2 border-emerald-500/30 bg-emerald-600 text-white shadow-sm hover:bg-emerald-700" : "gap-2"}
        aria-label={open ? "Masquer le panneau vocal Leanna" : "Afficher le panneau vocal Leanna"}
        onClick={() => setOpen(value => !value)}
      >
        {connected ? <><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-70" /><span className="relative inline-flex size-2 rounded-full bg-white" /></span><span className="hidden sm:inline">En conversation</span><span className="sm:hidden">Live</span></> : connecting ? <><AudioLines className="size-4 animate-pulse" /><span className="hidden sm:inline">Connexion…</span></> : <><Mic className="size-4" /><span className="hidden sm:inline">Mode vocal</span></>}
      </Button>
      {open && createPortal(
        <div className="fixed inset-0 z-[10000] flex justify-end bg-slate-950/35 backdrop-blur-[2px]" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
          <aside className="flex h-full w-full max-w-[680px] flex-col overflow-hidden border-l bg-background shadow-2xl animate-in slide-in-from-right duration-300">
            <div className="relative shrink-0 overflow-hidden border-b bg-gradient-to-br from-primary/10 via-background to-violet-500/10 px-5 pb-5 pt-5">
              <div className="absolute -right-12 -top-20 size-56 rounded-full bg-primary/10 blur-3xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20"><AudioLines className="size-5" /></div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold tracking-tight">Leanna <span className="font-normal text-muted-foreground">· Vocal</span></h2><Badge variant="outline" className="gap-1 border-primary/20 bg-background/70 text-[10px]">GEMINI LIVE</Badge></div>
                    <p className="mt-0.5 text-xs text-muted-foreground">Votre espace de conversation et de pilotage des agents</p>
                  </div>
                </div>
                <Button size="icon" variant="ghost" aria-label="Masquer le panneau" title="Masquer — la conversation continue" onClick={() => setOpen(false)}><X className="size-4" /></Button>
              </div>
              <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background/75 px-3.5 py-3 shadow-sm backdrop-blur">
                <div className="flex items-center gap-2.5">
                  <span className={"relative flex size-2.5 rounded-full " + (connected ? "bg-emerald-500" : connecting ? "animate-pulse bg-amber-500" : "bg-muted-foreground/50")}>{connected && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/60" />}</span>
                  <div><p className="text-sm font-medium">{connected ? "Leanna est à l’écoute" : connecting ? "Connexion en cours…" : "Session vocale inactive"}</p><p className="text-[11px] text-muted-foreground">{connected ? "Micro actif · vous pouvez parler naturellement" : connecting ? "Préparation du microphone et de Gemini" : "Démarrez une session pour commencer"}</p></div>
                </div>
                <Badge variant={connected ? "default" : "secondary"} className="font-mono text-[10px]">{MODEL.replace("models/", "")}</Badge>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
              {!status.data?.configured ? (
                <div className="rounded-2xl border border-dashed bg-muted/20 p-8 text-center">
                  <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-muted"><MicOff className="size-5 text-muted-foreground" /></div>
                  <p className="font-semibold">Gemini n’est pas configuré</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Ajoutez votre clé Google AI Studio dans les paramètres pour activer la conversation vocale.</p>
                  <Button asChild className="mt-4"><NavLink to="/settings" onClick={() => setOpen(false)}>Configurer Gemini</NavLink></Button>
                </div>
              ) : null}

              <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                  <div className="flex items-center gap-2"><div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Volume2 className="size-4" /></div><div><h3 className="text-sm font-semibold">Conversation</h3><p className="text-[11px] text-muted-foreground">{lines.length} message{lines.length > 1 ? "s" : ""}</p></div></div>
                  {connected && <Badge className="gap-1 bg-emerald-600 text-[10px] text-white"><Radio className="size-3" /> LIVE</Badge>}
                </div>
                <div className="max-h-[min(42vh,440px)] min-h-44 space-y-4 overflow-y-auto p-4">
                  {!lines.length ? <div className="flex min-h-36 flex-col items-center justify-center text-center"><div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-muted"><Bot className="size-5 text-muted-foreground" /></div><p className="text-sm font-medium">Votre échange apparaîtra ici</p><p className="mt-1 max-w-xs text-xs text-muted-foreground">Lancez l’écoute puis parlez à Leanna pour piloter vos agents à la voix.</p></div> : lines.map(line => (
                    <div key={line.id} className={"flex gap-2.5 " + (line.role === "user" ? "flex-row-reverse" : "flex-row")}>
                      <div className={"mt-1 flex size-7 shrink-0 items-center justify-center rounded-full " + (line.role === "user" ? "bg-primary text-primary-foreground" : line.role === "assistant" ? "bg-violet-500/15 text-violet-600" : "bg-muted text-muted-foreground")}>{line.role === "user" ? <span className="text-[10px] font-semibold">VO</span> : line.role === "assistant" ? <Bot className="size-3.5" /> : <Radio className="size-3.5" />}</div>
                      <div className={"min-w-0 max-w-[85%] " + (line.role === "user" ? "text-right" : "text-left")}><p className="mb-1 px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{line.role === "user" ? "Vous" : line.role === "assistant" ? "Leanna" : "Système"}</p><p className={"whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed " + (line.role === "user" ? "rounded-tr-sm bg-primary text-primary-foreground" : line.role === "assistant" ? "rounded-tl-sm bg-muted" : "rounded-xl border border-dashed bg-background text-xs text-muted-foreground")}>{line.text}</p></div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                  <div className="flex items-center gap-2"><div className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600"><Activity className="size-4" /></div><div><h3 className="text-sm font-semibold">Missions des agents</h3><p className="text-[11px] text-muted-foreground">Activité déclenchée par la conversation</p></div></div>
                  <Badge variant="secondary">{missions.length}</Badge>
                </div>
                <div className="space-y-2.5 p-3 sm:p-4">
                  {!missions.length ? <div className="py-6 text-center"><CheckCircle2 className="mx-auto mb-2 size-5 text-muted-foreground/50" /><p className="text-sm text-muted-foreground">Aucune mission pour le moment</p><p className="mt-1 text-xs text-muted-foreground">Demandez à Leanna de lancer une tâche sur un agent.</p></div> : missions.map((mission, index) => (
                    <div key={index} className="rounded-xl border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold">{mission.agent}</p><Badge variant={mission.status === "completed" ? "default" : mission.status === "failed" ? "destructive" : "outline"}>{mission.status === "running" ? "En cours" : mission.status === "completed" ? "Terminée" : mission.status === "failed" ? "Échec" : mission.status}</Badge></div>
                      <p className="mt-2 text-sm leading-relaxed">{mission.mission}</p><p className="mt-2 border-t pt-2 text-xs text-muted-foreground">{mission.detail}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-background/95 px-4 py-3.5 backdrop-blur sm:px-5">
              <p className="text-[11px] text-muted-foreground">{connected ? "Vous pouvez masquer ce panneau sans interrompre l’échange." : "Le microphone sera demandé au démarrage."}</p>
              {!connected ? <Button onClick={() => void start()} disabled={connecting || !status.data?.configured} className="gap-2"><Mic className="size-4" />{connecting ? "Connexion…" : "Démarrer la conversation"}</Button> : <Button variant="destructive" onClick={stop} className="gap-2"><Square className="size-3.5" />Terminer la conversation</Button>}
            </div>
          </aside>
        </div>,
        document.body
      )}
    </>
  );
}
