// LlmProvider interface — the seam between product features (suggestions,
// translation, compose) and concrete LLM backends (Gemini free tier, mock).
// Approved in STEP 0 (docs/ARCHITECTURE.md §2, §4.4); change request A adds
// GeminiProvider behind this same interface.
//
// Rules encoded here:
// - Providers never see user identity or key material in results/results metadata.
// - Errors carry machine codes the API layer maps to HTTP + UI states
//   ("AI busy, try again" instead of silent failure).

export type LlmPurpose =
  | "AI_SUGGESTION"
  | "AI_TRANSLATE"
  | "AI_GRAMMAR"
  | "AI_ADJUST"
  | "AI_COMPOSE";

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmCompleteRequest {
  /** Drives usage caps + UsageRecord kind; never sent to the provider. */
  purpose: LlmPurpose;
  messages: LlmMessage[];
  maxOutputTokens?: number;
  temperature?: number;
}

export interface LlmCompleteResult {
  text: string;
  /** Provider id, e.g. "gemini" — stored on ReplySuggestion.provider. */
  provider: string;
  /** Concrete model id that served the request, e.g. "gemini-2.0-flash". */
  model: string;
  keyIndex: number;
  latencyMs: number;
  usage?: { inputTokens?: number; outputTokens?: number };
  /** How many targets (key×model) failed before this one succeeded. */
  fallbackAttempts: number;
}

export type LlmErrorCode =
  | "AI_NOT_CONFIGURED" // no usable provider/keys
  | "AI_CAP_USER" // per-user daily cap reached
  | "AI_CAP_GLOBAL" // workspace-wide daily cap reached
  | "AI_DATA_MODE_BLOCKED" // AI_DATA_MODE=demo blocks real-account traffic
  | "AI_TERMS_REQUIRED" // real-account traffic but operator has not confirmed provider data terms
  | "AI_ALL_PROVIDERS_FAILED" // every key×model target failed (rate limit / outage)
  | "AI_PROVIDER_ERROR"; // provider responded in an unexpected way

export class LlmError extends Error {
  constructor(
    public code: LlmErrorCode,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "LlmError";
  }
}

export interface LlmProvider {
  readonly name: string;
  /** Human-readable description for the settings UI (no secrets). */
  describe(): LlmProviderInfo;
  isConfigured(): boolean;
  complete(req: LlmCompleteRequest): Promise<LlmCompleteResult>;
}

export interface LlmProviderInfo {
  id: string;
  label: string;
  configured: boolean;
  /** Display model chain (resolved aliases, not secrets). */
  models: string[];
  /** Number of keys configured — counts only, never values. */
  keys: number;
  notes?: string;
}
