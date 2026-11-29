import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Mic, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { call } from "@/services/ipc";

type GeminiStatus = { configured: boolean };

export function GeminiLiveSettings() {
  const qc = useQueryClient();
  const [apiKey, setApiKey] = useState("");
  const status = useQuery({
    queryKey: ["gemini-live", "status"],
    queryFn: () => call<GeminiStatus>("gemini_live_status"),
  });
  const save = useMutation({
    mutationFn: (key: string) => call<GeminiStatus>("gemini_live_save_api_key", { apiKey: key }),
    onSuccess: (result) => {
      setApiKey("");
      qc.setQueryData(["gemini-live", "status"], result);
      toast.success(result.configured ? "Clé Gemini enregistrée dans le coffre-fort système." : "Clé Gemini supprimée.");
    },
    onError: (error) => toast.error("Enregistrement impossible", { description: String(error) }),
  });

  return (
    <Card className="gap-0 p-0">
      <div className="flex items-center justify-between border-b px-5 py-3">
        <div className="flex items-center gap-2">
          <Mic className="size-4 text-primary" />
          <h3 className="text-sm font-semibold">Mode vocal · Gemini 3.8 Live</h3>
        </div>
        <Badge variant={status.data?.configured ? "default" : "outline"}>
          {status.isLoading ? "Vérification…" : status.data?.configured ? "Configuré" : "Non configuré"}
        </Badge>
      </div>
      <div className="space-y-3 p-5">
        <p className="text-sm text-muted-foreground">
          La clé Google AI Studio est conservée dans le gestionnaire d’identifiants Windows. Seul un jeton temporaire est transmis à la session vocale.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            type="password"
            autoComplete="new-password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={status.data?.configured ? "Clé déjà enregistrée · saisir pour remplacer" : "Clé API Google AI Studio"}
            aria-label="Clé API Gemini"
          />
          <Button onClick={() => save.mutate(apiKey)} disabled={!apiKey.trim() || save.isPending}>
            <KeyRound /> Enregistrer
          </Button>
          {status.data?.configured && (
            <Button variant="outline" onClick={() => save.mutate("")} disabled={save.isPending} aria-label="Supprimer la clé Gemini">
              <Trash2 /> Supprimer
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Modèle : <code>gemini-3.8-live</code> · Audio bidirectionnel · Connexion à la demande.
        </p>
        {status.isError && <p role="alert" className="text-sm text-destructive">État Gemini indisponible : {String(status.error)}</p>}
      </div>
    </Card>
  );
}
