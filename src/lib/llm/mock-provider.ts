// MockProvider — deterministic, offline LLM for development and tests.
// It makes NO network calls and never pretends to be a real provider:
// everything it returns is prefixed "MOCK" so mock output can never be
// mistaken for real AI output (compliance rule: mocked ≠ claimed working).

import type {
  LlmCompleteRequest,
  LlmCompleteResult,
  LlmProvider,
  LlmProviderInfo,
} from "./types";
import { LlmError } from "./types";

export interface MockProviderOptions {
  /** Called for every request; return its text to simulate any behavior. */
  respond?: (req: LlmCompleteRequest) => string;
  latencyMs?: number;
  /** Simulate provider outage: every request throws AI_ALL_PROVIDERS_FAILED. */
  failAll?: boolean;
  sleep?: (ms: number) => Promise<void>;
}

export class MockProvider implements LlmProvider {
  readonly name = "mock";

  constructor(private options: MockProviderOptions = {}) {}

  isConfigured(): boolean {
    return !this.options.failAll;
  }

  describe(): LlmProviderInfo {
    return {
      id: this.name,
      label: "Mock provider (offline, deterministic)",
      configured: this.isConfigured(),
      models: ["mock-echo"],
      keys: 0,
      notes: "Returns 'MOCK(...)' text. For development and tests only — never used in production.",
    };
  }

  async complete(req: LlmCompleteRequest): Promise<LlmCompleteResult> {
    if (this.options.failAll) {
      throw new LlmError(
        "AI_ALL_PROVIDERS_FAILED",
        "Mock provider is configured to fail (test mode)."
      );
    }
    if (this.options.latencyMs && this.options.sleep) {
      await this.options.sleep(this.options.latencyMs);
    }
    const lastUser = [...req.messages].reverse().find((m) => m.role === "user");
    const text = this.options.respond
      ? this.options.respond(req)
      : `MOCK reply to: ${(lastUser?.content ?? "").slice(0, 200)}`;
    return {
      text,
      provider: this.name,
      model: "mock-echo",
      keyIndex: 0,
      latencyMs: this.options.latencyMs ?? 0,
      usage: { inputTokens: 0, outputTokens: 0 },
      fallbackAttempts: 0,
    };
  }
}
