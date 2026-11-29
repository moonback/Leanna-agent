import { useState } from "react";
import {useTranslation} from "@/lib/i18n";

import { ApiKeyCard } from "@/features/models/api-key-card";
import { ModelCatalog } from "@/features/models/model-catalog";
import { Playground } from "@/features/models/playground";
import { useOpenRouterStatus } from "@/hooks/use-openrouter";

export function ModelsPage() {
 const {t}=useTranslation();
  const status = useOpenRouterStatus();
  const [picked, setPicked] = useState<string | null>(null);
  const model = picked ?? status.data?.defaultModel ?? null;

  return (
    <div className="space-y-6">
      <div className="page-heading"><div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{t("Modèles")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Catalogue OpenRouter récupéré en direct. Choisissez vos favoris et le modèle par défaut des agents.")}
        </p></div>
      </div>
      <ApiKeyCard />
      {status.data?.configured && <Playground model={model} />}
      <ModelCatalog
        onTry={(id) => {
          setPicked(id);
          document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </div>
  );
}
