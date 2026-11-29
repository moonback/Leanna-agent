import { useQuery } from "@tanstack/react-query";

import { system } from "@/services/system";

export function useDashboardSummary() {
  return useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: system.dashboardSummary,
    refetchInterval: 5_000,
  });
}
