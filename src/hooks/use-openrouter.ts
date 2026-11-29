import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { openrouter } from "@/services/openrouter";
import type { Model } from "@/types/openrouter";

export const qk = {
  status: ["openrouter-status"] as const,
  models: ["openrouter-models"] as const,
  usage: ["usage-summary"] as const,
};

export function useOpenRouterStatus() {
  return useQuery({ queryKey: qk.status, queryFn: openrouter.status, refetchInterval: 60_000 });
}

export function useModels() {
  return useQuery({ queryKey: qk.models, queryFn: () => openrouter.listModels(false), staleTime: 300_000 });
}

export function useUsageSummary() {
  return useQuery({ queryKey: qk.usage, queryFn: openrouter.usageSummary, refetchInterval: 30_000 });
}

const errorToast = (title: string) => (e: unknown) =>
  toast.error(title, { description: e instanceof Error ? e.message : String(e) });

export function useRefreshModels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => openrouter.listModels(true),
    onSuccess: (models) => {
      qc.setQueryData(qk.models, models);
      toast.success(`Catalogue mis à jour : ${models.length} modèles`);
    },
    onError: errorToast("Impossible de récupérer le catalogue"),
  });
}

/** Optimistically patches one model in the cached catalog. */
function patchModels(qc: ReturnType<typeof useQueryClient>, fn: (m: Model) => Model) {
  qc.setQueryData<Model[]>(qk.models, (old) => old?.map(fn));
}

export function useSetFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) => openrouter.setFavorite(id, favorite),
    onMutate: ({ id, favorite }) =>
      patchModels(qc, (m) => (m.id === id ? { ...m, isFavorite: favorite } : m)),
    onError: (e) => {
      void qc.invalidateQueries({ queryKey: qk.models });
      errorToast("Favori non enregistré")(e);
    },
  });
}

export function useSetDefaultModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string | null) => openrouter.setDefault(id),
    onSuccess: (_, id) => {
      patchModels(qc, (m) => ({ ...m, isDefault: m.id === id }));
      void qc.invalidateQueries({ queryKey: qk.status });
      toast.success(id ? `Modèle par défaut : ${id}` : "Modèle par défaut retiré");
    },
    onError: errorToast("Modèle par défaut non enregistré"),
  });
}

export function useSaveApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: openrouter.saveKey,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.status });
      toast.success("Clé OpenRouter vérifiée et enregistrée dans le Credential Manager");
    },
  });
}

export function useDeleteApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: openrouter.deleteKey,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.status });
      toast.success("Clé OpenRouter supprimée");
    },
    onError: errorToast("Suppression impossible"),
  });
}
