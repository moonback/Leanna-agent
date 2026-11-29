import { call } from "@/services/ipc";
import type { DashboardSummary } from "@/types/system";

export const system = {
  dashboardSummary: () => call<DashboardSummary>("get_dashboard_summary"),
};
