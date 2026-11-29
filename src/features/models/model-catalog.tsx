import { ChevronDown, Eye, FlaskConical, RefreshCw, Search, Star, Wrench } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useModels, useRefreshModels, useSetDefaultModel, useSetFavorite } from "@/hooks/use-openrouter";
import { formatPricePerMillion, formatTokens } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Model } from "@/types/openrouter";

type Filter = "favorites" | "free" | "vision" | "tools";
type Sort = "name" | "price" | "context" | "newest";

const FILTERS: { id: Filter; label: string; test: (m: Model) => boolean }[] = [
  { id: "favorites", label: "Favoris", test: (m) => m.isFavorite },
  { id: "free", label: "Gratuits", test: (m) => m.isFree },
  { id: "vision", label: "Vision", test: (m) => m.inputModalities.includes("image") },
  { id: "tools", label: "Appels d'outils", test: (m) => m.supportedParameters.includes("tools") },
];

const SORTS: Record<Sort, { label: string; cmp: (a: Model, b: Model) => number }> = {
  name: { label: "Nom", cmp: (a, b) => a.name.localeCompare(b.name) },
  price: {
    label: "Prix (entrée)",
    cmp: (a, b) => (a.promptPrice ?? Infinity) - (b.promptPrice ?? Infinity),
  },
  context: { label: "Contexte", cmp: (a, b) => (b.contextLength ?? 0) - (a.contextLength ?? 0) },
  newest: { label: "Plus récents", cmp: (a, b) => (b.created ?? 0) - (a.created ?? 0) },
};

/** Pure filtering/sorting, exported for tests. */
export function selectModels(models: Model[], query: string, filters: Set<Filter>, sort: Sort): Model[] {
  const q = query.trim().toLowerCase();
  return models
    .filter((m) => !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
    .filter((m) => FILTERS.every((f) => !filters.has(f.id) || f.test(m)))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || SORTS[sort].cmp(a, b));
}

function ModelRow({ model, onTry }: { model: Model; onTry: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const fav = useSetFavorite();
  const setDefault = useSetDefaultModel();
  return (
    <li className="border-b last:border-b-0">
      <div className="flex items-center gap-3 px-4 py-2.5">
        <button
          type="button"
          aria-label={model.isFavorite ? `Retirer ${model.name} des favoris` : `Ajouter ${model.name} aux favoris`}
          aria-pressed={model.isFavorite}
          onClick={() => fav.mutate({ id: model.id, favorite: !model.isFavorite })}
          className="text-muted-foreground hover:text-warning"
        >
          <Star className={cn("size-4", model.isFavorite && "fill-warning text-warning")} />
        </button>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{model.name}</p>
            <p className="truncate font-mono text-xs text-muted-foreground" data-selectable>
              {model.id}
            </p>
          </div>
          <ChevronDown className={cn("ml-auto size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
        <div className="hidden w-20 text-right text-xs tabular-nums text-muted-foreground md:block" title="Longueur de contexte">
          {formatTokens(model.contextLength)}
        </div>
        <div className="hidden w-40 text-right text-xs tabular-nums lg:block" title="Prix entrée / sortie par million de tokens">
          <span>{formatPricePerMillion(model.promptPrice)}</span>
          <span className="text-muted-foreground"> · {formatPricePerMillion(model.completionPrice)}</span>
        </div>
        <div className="flex w-44 justify-end gap-1">
          {model.isDefault ? (
            <Badge>Par défaut</Badge>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setDefault.mutate(model.id)} disabled={setDefault.isPending}>
              Par défaut
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => onTry(model.id)} aria-label={`Tester ${model.name}`}>
            <FlaskConical />
          </Button>
        </div>
      </div>
      {open && (
        <div className="space-y-3 px-11 pb-4 text-sm">
          {model.description && (
            <p className="whitespace-pre-line text-muted-foreground" data-selectable>
              {model.description}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs md:grid-cols-4">
            <dt className="text-muted-foreground">Fournisseur</dt>
            <dd>{model.provider}</dd>
            <dt className="text-muted-foreground">Contexte</dt>
            <dd>{formatTokens(model.contextLength)} tokens</dd>
            <dt className="text-muted-foreground">Sortie max.</dt>
            <dd>{formatTokens(model.maxCompletionTokens)}</dd>
            <dt className="text-muted-foreground">Entrées</dt>
            <dd>{model.inputModalities.join(", ") || "—"}</dd>
            <dt className="text-muted-foreground">Prix entrée</dt>
            <dd>{formatPricePerMillion(model.promptPrice)}</dd>
            <dt className="text-muted-foreground">Prix sortie</dt>
            <dd>{formatPricePerMillion(model.completionPrice)}</dd>
            <dt className="text-muted-foreground">Modéré</dt>
            <dd>{model.isModerated ? "oui" : "non"}</dd>
          </dl>
          {model.supportedParameters.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {model.supportedParameters.map((p) => (
                <Badge key={p} variant="outline" className="font-mono text-[10px] font-normal">
                  {p}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function ModelCatalog({ onTry }: { onTry: (id: string) => void }) {
  const models = useModels();
  const refresh = useRefreshModels();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Set<Filter>>(new Set());
  const [sort, setSort] = useState<Sort>("name");

  const visible = useMemo(
    () => selectModels(models.data ?? [], query, filters, sort),
    [models.data, query, filters, sort],
  );

  const toggle = (f: Filter) =>
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });

  return (
    <Card className="gap-0 p-0">
      <div className="flex flex-wrap items-center gap-2 border-b p-4">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Rechercher un modèle"
            placeholder="Rechercher par nom ou identifiant…"
            className="pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {FILTERS.map((f) => (
          <Button
            key={f.id}
            variant={filters.has(f.id) ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={filters.has(f.id)}
            onClick={() => toggle(f.id)}
          >
            {f.id === "vision" && <Eye />}
            {f.id === "tools" && <Wrench />}
            {f.id === "favorites" && <Star />}
            {f.label}
          </Button>
        ))}
        <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <SelectTrigger size="sm" className="w-40" aria-label="Trier par">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SORTS).map(([id, s]) => (
              <SelectItem key={id} value={id}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
          <RefreshCw className={cn(refresh.isPending && "animate-spin")} /> Actualiser
        </Button>
      </div>

      {models.isPending && (
        <div className="space-y-2 p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      )}
      {models.isError && (
        <div className="p-4">
          <ErrorState title="Catalogue indisponible" error={models.error} onRetry={() => void models.refetch()} />
        </div>
      )}
      {models.isSuccess && (
        <>
          <p className="px-4 pt-3 text-xs text-muted-foreground">
            {visible.length} / {models.data.length} modèles · prix par million de tokens (entrée · sortie)
          </p>
          {visible.length === 0 ? (
            <div className="p-4">
              <EmptyState icon={Search} title="Aucun modèle ne correspond" description="Modifiez la recherche ou les filtres." />
            </div>
          ) : (
            <ul aria-label="Modèles OpenRouter" className="mt-2 max-h-[60vh] overflow-y-auto border-t">
              {visible.map((m) => (
                <ModelRow key={m.id} model={m} onTry={onTry} />
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
