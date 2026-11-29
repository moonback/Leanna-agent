import { useQuery } from "@tanstack/react-query";

import { call } from "@/services/ipc";
import type { SystemStatus } from "@/types/system";

export function useSystemStatus() {
  return useQuery({
    queryKey: ["system-status"],
    queryFn: () => call<SystemStatus>("get_system_status"),
    refetchInterval: 30_000,
  });
}
