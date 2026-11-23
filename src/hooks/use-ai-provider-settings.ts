// useAiProviderSettings — server state for the BYOK wizard (Settings > AI Provider).

"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import type { AiProviderSettingsResponse } from "@/lib/byok/types";

export function useAiProviderSettings() {
  return useQuery<AiProviderSettingsResponse>({
    queryKey: ["ai-provider-settings"],
    queryFn: () => apiFetch<AiProviderSettingsResponse>("/api/settings/ai-provider"),
  });
}
