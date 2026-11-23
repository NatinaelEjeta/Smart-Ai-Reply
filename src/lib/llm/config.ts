// Env-driven LLM configuration. All values are read lazily via functions so
// tests and hot-reload pick up changes without module restarts.
//
// Change request A rules encoded here:
// - GEMINI_API_KEYS: comma-separated, up to 4. Values never logged, never returned.
// - GEMINI_MODEL_CHAIN: e.g. "flash,flash-lite,gemma" (aliases) or full model ids.
// - AI_DATA_MODE=demo|real + operator terms confirmation gate real-account traffic.
// - Quota note (documented, not worked around): free-tier limits apply PER
//   GOOGLE PROJECT, not per key. Multiple keys from one project do NOT increase
//   the quota; the key chain exists for key rotation/resilience, not quota evasion.

import type { LlmProviderInfo } from "./types";

export const MAX_GEMINI_KEYS = 4;

/**
 * Alias table for GEMINI_MODEL_CHAIN shorthand values. Full model ids
 * ("gemini-2.0-flash", "models/gemma-3-1.2b-it") pass through unchanged.
 * Aliases intentionally point at generally-available, free-tier-friendly models.
 */
const MODEL_ALIASES: Record<string, string> = {
  flash: "gemini-2.0-flash",
  "flash-lite": "gemini-2.0-flash-lite",
  "flash-2.5": "gemini-2.5-flash",
  "flash-lite-2.5": "gemini-2.5-flash-lite",
  gemma: "gemma-3-1.2b-it",
};

export function resolveModelAlias(model: string): string {
  const trimmed = model.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith("models/")) return trimmed.slice("models/".length);
  const lowered = trimmed.toLowerCase();
  if (MODEL_ALIASES[lowered]) return MODEL_ALIASES[lowered];
  if (lowered.startsWith("gemini") || lowered.startsWith("gemma")) return trimmed;
  // Unknown shorthand — treat as a literal model id and let the API validate.
  return trimmed;
}

export function knownModelAliases(): string[] {
  return Object.keys(MODEL_ALIASES);
}

export interface GeminiChainConfig {
  keys: string[];
  models: string[]; // resolved (full) model ids
}

/**
 * Parses the key + model chains. Never logs or embeds key values anywhere.
 * More than MAX_GEMINI_KEYS keys are dropped with a warning (counts only).
 */
export function parseGeminiChain(env: NodeJS.ProcessEnv = process.env): GeminiChainConfig {
  const rawKeys = (env.GEMINI_API_KEYS ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  let keys = rawKeys;
  if (rawKeys.length > MAX_GEMINI_KEYS) {
    // Warn without ever printing a key value or its prefix.
    console.warn(
      `[llm:config] GEMINI_API_KEYS has ${rawKeys.length} entries; using the first ${MAX_GEMINI_KEYS}. ` +
        `Note: free-tier quotas apply per Google project, not per key — extra keys do not add quota.`
    );
    keys = rawKeys.slice(0, MAX_GEMINI_KEYS);
  }
  // Deduplicate while preserving order (identical keys add nothing).
  keys = Array.from(new Set(keys));

  const models = (env.GEMINI_MODEL_CHAIN ?? "flash,flash-lite")
    .split(",")
    .map((m) => resolveModelAlias(m))
    .filter((m) => m.length > 0);

  return { keys, models: Array.from(new Set(models)) };
}

export function isDataMode(value: string | undefined): value is "demo" | "real" {
  return value === "demo" || value === "real";
}

export function readDataMode(env: NodeJS.ProcessEnv = process.env): "demo" | "real" {
  const raw = env.AI_DATA_MODE ?? "demo";
  if (!isDataMode(raw)) {
    console.warn(`[llm:config] AI_DATA_MODE="${raw}" is invalid; falling back to "demo".`);
    return "demo";
  }
  return raw;
}

/**
 * The operator's explicit confirmation that sending customer message content to
 * the configured (free-tier) LLM provider is acceptable under the provider's
 * data-use terms. This is an intentional deployment act (env var), not a stray
 * checkbox — see docs/PLATFORM_APPROVAL.md §6 for exactly what is confirmed.
 */
export function isProviderTermsConfirmed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AI_PROVIDER_TERMS_CONFIRMED === "true";
}

export interface LlmCapLimits {
  perUser: number;
  global: number;
}

/** Daily request caps. Values must be positive integers; invalid → defaults. */
export function readLlmCaps(env: NodeJS.ProcessEnv = process.env): LlmCapLimits {
  const DEFAULTS = { perUser: 200, global: 2000 };
  const parse = (raw: string | undefined, fallback: number, label: string): number => {
    if (raw === undefined || raw === "") return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1) {
      console.warn(`[llm:config] ${label}="${raw}" is invalid; using ${fallback}.`);
      return fallback;
    }
    return n;
  };
  return {
    perUser: parse(env.LLM_DAILY_CAP_PER_USER, DEFAULTS.perUser, "LLM_DAILY_CAP_PER_USER"),
    global: parse(env.LLM_DAILY_CAP_GLOBAL, DEFAULTS.global, "LLM_DAILY_CAP_GLOBAL"),
  };
}

export function readProviderId(env: NodeJS.ProcessEnv = process.env): string {
  return (env.LLM_PROVIDER ?? "gemini").trim().toLowerCase();
}

/** Retry/timeout knobs (all overridable for tests via provider options). */
export function readGeminiRuntimeDefaults(env: NodeJS.ProcessEnv = process.env): {
  timeoutMs: number;
  maxRetriesPerTarget: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
  jitterMaxMs: number;
  deadlineMs: number;
} {
  const num = (raw: string | undefined, fallback: number): number => {
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    timeoutMs: num(env.LLM_TIMEOUT_MS, 20_000),
    maxRetriesPerTarget: num(env.LLM_MAX_RETRIES, 2),
    backoffBaseMs: num(env.LLM_BACKOFF_BASE_MS, 500),
    backoffMaxMs: num(env.LLM_BACKOFF_MAX_MS, 8_000),
    jitterMaxMs: num(env.LLM_BACKOFF_JITTER_MS, 150),
    // Safety valve for the whole fallback chain (0 disables).
    deadlineMs: num(env.LLM_DEADLINE_MS, 45_000),
  };
}

/** Status-payload projection — safe for the client (counts and ids only). */
export function describeGeminiChain(config: GeminiChainConfig): LlmProviderInfo {
  return {
    id: "gemini",
    label: "Google Gemini (free tier)",
    configured: config.keys.length > 0 && config.models.length > 0,
    models: config.models,
    keys: config.keys.length,
    notes:
      "Free-tier quotas apply per Google project, not per key. " +
      `Key chain supports up to ${MAX_GEMINI_KEYS} keys for rotation and resilience.`,
  };
}
