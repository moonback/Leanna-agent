import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Loader2, Send, Square } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { qk } from "@/hooks/use-openrouter";
import { formatUsd } from "@/lib/format";
import { openrouter } from "@/services/openrouter";
import type { ChatMessage, ChatResult } from "@/types/openrouter";

/**
 * Single-turn streaming test of a model. Every call is real (billed by OpenRouter),
 * recorded in usage_records and the audit log.
 */
export function Playground({ model }: { model: string | null }) {
  const qc = useQueryClient();
  const [system, setSystem] = useState("");
  const [prompt, setPrompt] = useState("");
  const [temperature, setTemperature] = useState("0.7");
  const [output, setOutput] = useState("");
  const [result, setResult] = useState<ChatResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const requestId = useRef<string | null>(null);

  const temp = Number(temperature);
  const tempValid = temperature.trim() !== "" && Number.isFinite(temp) && temp >= 0 && temp <= 2;

  const run = async () => {
    if (!model) return;
    const id = crypto.randomUUID();
    requestId.current = id;
    setRunning(true);
    setOutput("");
    setResult(null);
    setError(null);
    const messages: ChatMessage[] = [
      ...(system.trim() ? [{ role: "system" as const, content: system }] : []),
      { role: "user", content: prompt },
    ];
    try {
      const res = await openrouter.chat({
        requestId: id,
        model,
        messages,
        temperature: temp,
        onDelta: (text) => setOutput((o) => o + text),
      });
      setResult(res);
      setOutput(res.content);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      requestId.current = null;
      setRunning(false);
      void qc.invalidateQueries({ queryKey: qk.usage });
    }
  };

  const stop = () => {
    if (requestId.current) void openrouter.cancelChat(requestId.current);
  };

  return (
    <Card className="gap-4 p-5">
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <FlaskConical className="size-4" aria-hidden /> Tester un modèle
        </h3>
        <p className="text-xs text-muted-foreground">
          Requête réelle en streaming, facturée par OpenRouter et enregistrée dans la consommation.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_120px]">
        <div className="space-y-1.5">
          <Label>Modèle</Label>
          <p className="flex h-9 items-center truncate rounded-md border bg-muted/30 px-3 font-mono text-xs" data-selectable>
            {model ?? "Choisissez un modèle dans le catalogue (icône fiole) ou définissez un modèle par défaut"}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pg-temp">Température</Label>
          <Input
            id="pg-temp"
            inputMode="decimal"
            value={temperature}
            onChange={(e) => setTemperature(e.target.value)}
            aria-invalid={!tempValid}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pg-system">Instructions système (optionnel)</Label>
        <Textarea id="pg-system" rows={2} value={system} onChange={(e) => setSystem(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pg-prompt">Message</Label>
        <Textarea
          id="pg-prompt"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.ctrlKey && !running && model && prompt.trim() && tempValid) void run();
          }}
          placeholder="Ctrl+Entrée pour envoyer"
        />
      </div>
      <div className="flex items-center gap-2">
        {running ? (
          <Button variant="destructive" onClick={stop}>
            <Square /> Arrêter
          </Button>
        ) : (
          <Button onClick={() => void run()} disabled={!model || !prompt.trim() || !tempValid}>
            <Send /> Envoyer
          </Button>
        )}
        {running && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Génération en cours" />}
        {result && (
          <p className="text-xs text-muted-foreground">
            {result.cancelled ? "Annulé · " : `Terminé (${result.finishReason ?? "?"}) · `}
            {result.usage
              ? `${result.usage.promptTokens} + ${result.usage.completionTokens} tokens · ${formatUsd(result.costUsd)}${result.costEstimated ? " (estimé)" : ""}`
              : "consommation non communiquée"}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive" data-selectable>
          {error}
        </p>
      )}
      {(output || running) && (
        <pre
          aria-live="polite"
          className="max-h-80 overflow-y-auto rounded-md border bg-muted/30 p-3 font-sans text-sm whitespace-pre-wrap"
          data-selectable
        >
          {output}
          {running && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" />}
        </pre>
      )}
    </Card>
  );
}
