import { useState } from "react";
import { FlaskConical, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {useTranslation} from "@/lib/i18n";

import { ApiKeyCard } from "@/features/models/api-key-card";
import { ModelCatalog } from "@/features/models/model-catalog";
import { Playground } from "@/features/models/playground";
import { useOpenRouterStatus } from "@/hooks/use-openrouter";

export function ModelsPage() {
 const {t}=useTranslation();
  const status = useOpenRouterStatus();
  const [picked, setPicked] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const model = picked ?? status.data?.defaultModel ?? null;

  return (
    <div className="space-y-6">
      <div className="page-heading"><div className="space-y-1">
        <div className="mb-2 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-primary"><Gauge className="size-3.5"/> Routage & inférence</div>
        <h2 className="text-xl font-semibold tracking-tight">{t("Modèles")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Catalogue OpenRouter récupéré en direct. Choisissez vos favoris et le modèle par défaut des agents.")}
        </p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ApiKeyCard />
        <Dialog open={testOpen} onOpenChange={setTestOpen}>
          <DialogTrigger asChild>
            <Button disabled={!status.data?.configured}>
              <FlaskConical /> Tester le modèle
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Tester un modèle</DialogTitle>
              <DialogDescription>Envoyez une requête réelle au modèle sélectionné. L’utilisation peut être facturée par OpenRouter.</DialogDescription>
            </DialogHeader>
            <Playground model={model} />
          </DialogContent>
        </Dialog>
      </div>
      <ModelCatalog
        onTry={(id) => {
          setPicked(id);
          setTestOpen(true);
        }}
      />
    </div>
  );
}
