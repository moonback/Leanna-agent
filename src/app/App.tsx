import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { agents } from "@/services/agents";
import { settings } from "@/services/settings";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 5_000 },
    },
  });
}

function AppearanceInitializer() {
  useEffect(() => {
    let active = true;
    void settings.get().then((preferences) => {
      if (active) document.documentElement.classList.toggle("dark", preferences["appearance.theme"] === "dark");
    }).catch(() => {
      if (active) document.documentElement.classList.remove("dark");
    });
    return () => { active = false; };
  }, []);
  return null;
}

function ScheduledMissionRunner() {
  useEffect(() => {
    let active = true;
    let checking = false;
    const check = async () => {
      if (!active || checking) return;
      checking = true;
      try {
        const due = await agents.claimDue();
        for (const item of due) {
          if (!active) break;
          try {
            let finalStatus = "completed";
            const runId = await agents.run(item.agentId, item.mission, (event) => { if (event.type === "finished") finalStatus = event.status; });
            await agents.finishSchedule(item.id, runId, finalStatus === "completed");
          } catch {
            await agents.finishSchedule(item.id, null, false).catch(() => undefined);
          }
        }
      } catch {
        // The next polling cycle retries transient database/runtime errors.
      } finally {
        checking = false;
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  return null;
}

export function AppProviders({ client, children }: { client: QueryClient; children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={300}>
        <AppearanceInitializer />
        <ScheduledMissionRunner />
        {children}
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
