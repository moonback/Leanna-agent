import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, Mic, MicOff, Radio, Square, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { call } from "@/services/ipc";
import { agents } from "@/services/agents";
import { settings, DEFAULT_VOICE_SYSTEM_PROMPT } from "@/services/settings";
import type { Agent, AgentRun, RunEvent } from "@/types/agents";

type GeminiStatus = { configured: boolean };
type VoiceLine = { id: number; role: "user" | "assistant" | "system"; text: string };
type VoiceMission = { agent: string; mission: string; status: string; detail: string };

const MODEL = "models/gemini-3.8-live";
const VOICE_TOOLS = [{
  functionDeclarations: [
    { name: "list_agents", description: "Liste les agents disponibles et leur état actuel.", parameters: { type: "OBJECT", properties: {} } },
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
  const status = useQuery({ queryKey: ["gemini-live", "status"], queryFn: () => call<GeminiStatus>("gemini_live_status"), enabled: open });
  const preferences = useQuery({ queryKey: ["settings"], queryFn: settings.get });
  const voiceEnabled = preferences.data?.["voice.enabled"] !== false;

  const addLine = useCallback((role: VoiceLine["role"], text: string) => {
    if (!text.trim()) return;
    setLines(current => [...current.slice(-29), { id: ++lineId.current, role, text: text.trim() }]);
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
  }, []);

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
    if (serverContent?.inputTranscription?.text) addLine("user", serverContent.inputTranscription.text);
    if (serverContent?.outputTranscription?.text) addLine("assistant", serverContent.outputTranscription.text);
    for (const part of serverContent?.modelTurn?.parts ?? []) {
      if (part.inlineData?.data && String(part.inlineData.mimeType ?? "").includes("audio/pcm")) playAudio(part.inlineData.data);
      if (part.text) addLine("assistant", part.text);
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
  }, [addLine, playAudio, runTool]);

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
            systemInstruction: { parts: [{ text: systemPrompt }] },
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
      <Button size="sm" variant="outline" className="gap-2" aria-label="Afficher le panneau vocal Leanna" onClick={() => setOpen(value => !value)}>
        <Mic className="size-4" /> <span className="hidden sm:inline">Mode vocal</span>
      </Button>
      {open && createPortal(<aside className="fixed inset-y-0 right-0 z-[10000] flex w-[min(560px,calc(100vw-1rem))] flex-col border-l bg-background shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b p-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold"><Radio className="size-5 text-primary" /> Leanna · Mode vocal</h2>
            <p className="mt-1 text-xs text-muted-foreground">Conversation temps réel avec Gemini 3.8 Live. Demandez à Leanna de lancer une mission ou de consulter les agents.</p>
          </div>
          <Button size="icon" variant="ghost" aria-label="Masquer le panneau vocal" title="Masquer le panneau vocal" onClick={() => setOpen(false)}><X className="size-4" /></Button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {!status.data?.configured ? (
          <div className="rounded-lg border border-dashed p-5 text-center">
            <MicOff className="mx-auto mb-2 size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Clé Gemini non configurée</p>
            <p className="mt-1 text-xs text-muted-foreground">Ajoutez votre clé Google AI Studio pour activer le mode vocal.</p>
            <Button asChild className="mt-3"><NavLink to="/settings" onClick={() => setOpen(false)}>Ouvrir les paramètres</NavLink></Button>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="flex items-center gap-2 text-sm"><span className={"size-2 rounded-full " + (connected ? "bg-emerald-500" : connecting ? "bg-amber-500" : "bg-muted-foreground")} />{connected ? "Connecté · écoute active" : connecting ? "Connexion…" : "Prêt à démarrer"}</div>
            <Badge variant={connected ? "default" : "outline"}>{MODEL.replace("models/", "")}</Badge>
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-[1.2fr_0.8fr]">
          <div className="min-w-0 rounded-lg border">
            <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-medium"><Volume2 className="size-4" /> Conversation</div>
            <ScrollArea className="h-64 p-3">
              <div className="space-y-3">
                {lines.map(line => <div key={line.id} className={"text-sm " + (line.role === "user" ? "text-right" : "")}><span className="mb-1 block text-[10px] uppercase tracking-wide text-muted-foreground">{line.role === "user" ? "Vous" : line.role === "assistant" ? "Leanna" : "Système"}</span><p className={"inline-block max-w-[95%] whitespace-pre-wrap rounded-xl px-3 py-2 " + (line.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>{line.text}</p></div>)}
                {!lines.length && <p className="py-12 text-center text-xs text-muted-foreground">La conversation apparaîtra ici.</p>}
              </div>
            </ScrollArea>
          </div>
          <div className="rounded-lg border">
            <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-medium"><Activity className="size-4" /> Missions pilotées</div>
            <ScrollArea className="h-64 p-3">
              <div className="space-y-3">
                {missions.map((mission, index) => <div key={index} className="rounded-md border p-2"><div className="flex items-center justify-between gap-2"><p className="truncate text-xs font-semibold">{mission.agent}</p><Badge variant={mission.status === "completed" ? "default" : mission.status === "failed" ? "destructive" : "outline"}>{mission.status}</Badge></div><p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{mission.mission}</p><p className="mt-2 text-[11px] text-muted-foreground">{mission.detail}</p></div>)}
                {!missions.length && <p className="py-12 text-center text-xs text-muted-foreground">Aucune mission lancée pendant cette session.</p>}
              </div>
            </ScrollArea>
          </div>
        </div>
                </div>
        <div className="flex justify-end border-t p-4">
          {!connected ? <Button onClick={() => void start()} disabled={connecting || !status.data?.configured}><Mic /> Démarrer l'écoute</Button> : <Button variant="destructive" onClick={stop}><Square /> Arrêter</Button>}
        </div>
      </aside>, document.body)}
    </>
  );
}
