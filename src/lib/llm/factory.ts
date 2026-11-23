// Provider factory — selects the active LlmProvider from LLM_PROVIDER env.
//   LLM_PROVIDER=gemini  → GeminiProvider (change request A; needs GEMINI_API_KEYS)
//   LLM_PROVIDER=mock    → MockProvider (offline dev/tests)
//
// The SandboxProvider (z-ai-web-dev-sdk) arrives with Phase 2 behind this same
// interface — see docs/ARCHITECTURE.md §4.4. Unknown values are rejected loudly
// rather than silently falling back (no silent-failure rule).

import type { LlmProvider } from "./types";
import { LlmError } from "./types";
import { GeminiProvider } from "./gemini-provider";
import { MockProvider } from "./mock-provider";
import { readProviderId } from "./config";

export function createProvider(providerId = readProviderId()): LlmProvider {
  switch (providerId) {
    case "gemini":
      return new GeminiProvider();
    case "mock":
      return new MockProvider();
    default:
      throw new LlmError(
        "AI_NOT_CONFIGURED",
        `Unknown LLM_PROVIDER="${providerId}". Supported: gemini, mock.`
      );
  }
}

export function supportedProviderIds(): string[] {
  return ["gemini", "mock"];
}
