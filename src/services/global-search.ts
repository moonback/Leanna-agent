import { call } from "@/services/ipc";

export type GlobalSearchCategory = "agent" | "conversation" | "mission" | "tool" | "memory";
export interface GlobalSearchResult {
  id: string;
  category: GlobalSearchCategory;
  title: string;
  subtitle: string;
  snippet: string;
  route: string;
  agentId: string | null;
  runId?: string | null;
}

export const globalSearch = {
  search: (query: string) => call<GlobalSearchResult[]>("global_search", { query }),
};
