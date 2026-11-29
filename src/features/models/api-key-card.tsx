import { KeyRound, Loader2, PlugZap, Trash2 } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDeleteApiKey, useOpenRouterStatus, useSaveApiKey } from "@/hooks/use-openrouter";
import { formatUsd } from "@/lib/format";
import { openrouter } from "@/services/openrouter";
import type { KeyInfo } from "@/types/openrouter";

function KeyInfoLine({ info }: { info: KeyInfo }) {
  return (
    <p className="text-xs text-muted-foreground" data-selectable>
      Clé {info.label ?? "sans libellé"} · consommé {formatUsd(info.usage)}
      {info.limit != null && ` · limite ${formatUsd(info.limit)} (reste ${formatUsd(info.limitRemaining)})`}
      {info.isFreeTier && " · offre gratuite"}
    </p>
  );
}

export function ApiKeyCard() {
  const status = useOpenRouterStatus();
  const save = useSaveApiKey();
  const remove = useDeleteApiKey();
  const [value, setValue] = useState("");
  const [info, setInfo] = useState<KeyInfo | null>(null);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const configured = status.data?.configured ?? false;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(value, {
      onSuccess: (i) => {
        setInfo(i);
        setValue("");
      },
    });
  };

  const test = async () => {
    setTesting(true);
    setTestError(null);
    try {
      setInfo(await openrouter.testConnection());
    } catch (e) {
      setInfo(null);
      setTestError(e instanceof Error ? e.message : String(e));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full justify-between gap-3 sm:w-auto">
          <span className="flex items-center gap-2"><KeyRound className="size-4" /> Gérer la clé API OpenRouter</span>
          <Badge variant={configured ? "default" : "secondary"}>{configured ? "Configurée" : "À configurer"}</Badge>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Clé API OpenRouter</DialogTitle>
          <DialogDescription>Ajoutez, vérifiez ou supprimez la clé utilisée par les agents et le test de modèles.</DialogDescription>
        </DialogHeader>
    <Card className="gap-4 border-0 p-0 shadow-none">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4" aria-hidden /> Clé API OpenRouter
          </h3>
          <p className="text-xs text-muted-foreground">
            Vérifiée auprès d'OpenRouter puis stockée dans le Windows Credential Manager. Elle n'est
            jamais affichée, journalisée ni enregistrée en base.
          </p>
        </div>
        <Badge variant={configured ? "default" : "secondary"}>{configured ? "Configurée" : "Non configurée"}</Badge>
      </div>

      <form onSubmit={submit} className="flex items-end gap-2">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="api-key">{configured ? "Remplacer la clé" : "Clé API"}</Label>
          <Input
            id="api-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-or-v1-…"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={value.trim().length < 20 || save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" />} Vérifier et enregistrer
        </Button>
      </form>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}

      {configured && (
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <Button variant="outline" size="sm" onClick={() => void test()} disabled={testing}>
            {testing ? <Loader2 className="animate-spin" /> : <PlugZap />} Tester la connexion
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-destructive">
                <Trash2 /> Supprimer la clé
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Supprimer la clé OpenRouter ?</AlertDialogTitle>
                <AlertDialogDescription>
                  La clé sera retirée du Windows Credential Manager. Les agents ne pourront plus appeler de
                  modèle tant qu'une nouvelle clé n'est pas enregistrée.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => remove.mutate(undefined, { onSuccess: () => setInfo(null) })}
                >
                  Supprimer
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <div className="basis-full">
            {info && <KeyInfoLine info={info} />}
            {testError && (
              <p role="alert" className="text-sm text-destructive">
                {testError}
              </p>
            )}
          </div>
        </div>
      )}
    </Card>
      </DialogContent>
    </Dialog>
  );
}
