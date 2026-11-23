// useAiStatus — server state for the AI provider card and any AI surface that
// needs to render the explicit "AI busy — try again" state (change request A).

"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";

export type AiBlockReason =
  | "AI_NOT_CONFIGURED"
  | "AI_CAP_USER"
  | "AI_CAP_GLOBAL"
  | "AI_DATA_MODE_BLOCKED"
  | "AI_TERMS_REQUIRED"
  | "AI_ALL_PROVIDERS_FAILED"
  | "AI_PROVIDER_ERROR";

export interface AiStatusResponse {
  provider: {
    id: string;
    label: string;
    configured: boolean;
    models: string[];
    keys: number;
    notes?: string;
  };
  providerId: string;
  dataMode: "demo" | "real";
  termsConfirmed: boolean;
  accounts: { real: number; demo: number };
  usage: {
    perUser: number;
    global: number;
    usedByYou: number;
    usedGlobal: number;
    resetsAt: string;
  };
  demoReady: boolean;
  demoBlockReasons: AiBlockReason[];
  realReady: boolean;
  realBlockReasons: AiBlockReason[];
}

export interface AiPingResponse {
  ok: boolean;
  text: string;
  provider: string;
  model: string;
  keyIndex: number;
  latencyMs: number;
  fallbackAttempts: number;
}

export function useAiStatus() {
  return useQuery<AiStatusResponse>({
    queryKey: ["ai-status"],
    queryFn: () => apiFetch<AiStatusResponse>("/api/ai/status"),
  });
}

export async function pingAi(): Promise<AiPingResponse> {
  return apiFetch<AiPingResponse>("/api/ai/ping", { method: "POST", body: "{}" });
}
