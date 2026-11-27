// LLM gateway — the ONLY entry point product features use to reach an LLM.
// It composes, in order:
//   1. provider configuration check (AI_NOT_CONFIGURED)
//   2. daily caps, per-user then global (AI_CAP_USER / AI_CAP_GLOBAL)
//   3. data-mode + terms gating for real connected accounts
//      (AI_DATA_MODE_BLOCKED / AI_TERMS_REQUIRED)
//   4. provider.complete() with the fallback chain
//   5. UsageRecord write (success or failure — caps count logical requests)
//
// Every failure mode maps to a machine-readable LlmErrorCode so API routes can
// return 429/503 with a clear message and the UI can render the explicit
// "AI busy — try again" state instead of failing silently.

import type { LlmCompleteRequest, LlmCompleteResult, LlmErrorCode, LlmProviderInfo } from "./types";
import { LlmError } from "./types";
import { createProvider } from "./factory";
import { GeminiProvider } from "./gemini-provider";
import { parseGeminiChain } from "./config";
import { getUserGeminiKey } from "@/lib/byok/resolve-key";
import { checkLlmCaps, getLlmUsageToday, recordLlmUsage } from "./caps";
import {
  isProviderTermsConfirmed,
  readDataMode,
  readLlmCaps,
  type GeminiChainConfig,
} from "./config";

export interface AiContextInput {
  providerConfigured: boolean;
  dataMode: "demo" | "real";
  termsConfirmed: boolean;
  realAccounts: number;
  demoAccounts: number;
}

/**
 * Pure availability evaluation — easy to unit test without DB or network.
 * demoBlockReasons: blockers for AI over DEMO data (fake content).
 * realBlockReasons: blockers for AI over REAL connected-account data
 * (adds the data-mode/terms gates on top of demo blockers).
 */
export function evaluateAiContext(input: AiContextInput): {
  demoBlockReasons: LlmErrorCode[];
  realBlockReasons: LlmErrorCode[];
  demoReady: boolean;
  realReady: boolean;
} {
  const base: LlmErrorCode[] = [];
  if (!input.providerConfigured) base.push("AI_NOT_CONFIGURED");

  const demoBlockReasons = [...base];
  const realBlockReasons = [...base];

  if (input.dataMode === "demo") {
    if (input.realAccounts > 0) realBlockReasons.push("AI_DATA_MODE_BLOCKED");
  } else if (!input.termsConfirmed) {
    // Real mode requires the operator's explicit confirmation of the provider's
    // data terms before any customer content reaches the provider.
    if (input.realAccounts > 0) realBlockReasons.push("AI_TERMS_REQUIRED");
  }

  return {
    demoBlockReasons,
    realBlockReasons,
    demoReady: demoBlockReasons.length === 0,
    realReady: realBlockReasons.length === 0,
  };
}

export interface AiStatusPayload {
  provider: LlmProviderInfo;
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
  demoBlockReasons: LlmErrorCode[];
  realReady: boolean;
  realBlockReasons: LlmErrorCode[];
}

const NOT_CONFIGURED_INFO: LlmProviderInfo = {
  id: "none",
  label: "Not configured",
  configured: false,
  models: [],
  keys: 0,
  notes: "Set LLM_PROVIDER=gemini and GEMINI_API_KEYS to enable AI features.",
};

export interface ResolvedProvider {
  providerId: string;
  info: LlmProviderInfo;
  configured: boolean;
  /** Present only when the provider is constructible. */
  instance?: Awaited<ReturnType<typeof createProvider>>;
  /** Chain snapshot for status displays (counts + model ids only). */
  geminiChain?: GeminiChainConfig;
}

/**
 * Resolves the active provider WITHOUT throwing (status surfaces need to show
 * a friendly "not configured" state, not a 500).
 */
export function resolveProviderSafely(providerId = undefined): ResolvedProvider {
  try {
    const instance = createProvider(providerId);
    const info = instance.describe();
    return { providerId: info.id, info, configured: instance.isConfigured(), instance };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    return {
      providerId: "none",
      info: { ...NOT_CONFIGURED_INFO, notes: `${NOT_CONFIGURED_INFO.notes} (${message})` },
      configured: false,
    };
  }
}

export interface RunAiRequestOptions {
  /** True when the request only ever touches demo (synthetic) data. */
  isDemo: boolean;
  now?: Date;
}

/**
 * Runs one AI request through the full gate chain. Throws LlmError with a
 * machine-readable code when any gate blocks or the provider chain fails.
 */
export async function runAiRequest(
  userId: string,
  req: LlmCompleteRequest,
  options: RunAiRequestOptions
): Promise<LlmCompleteResult> {
  const byokKey = await getUserGeminiKey(userId);
  const resolved: ResolvedProvider = byokKey
    ? (() => {
        const instance = new GeminiProvider({
          chain: { keys: [byokKey], models: parseGeminiChain().models },
        });
        return {
          providerId: "gemini",
          info: instance.describe(),
          configured: instance.isConfigured(),
          instance,
        };
      })()
    : resolveProviderSafely();
  const dataMode = byokKey ? "real" : readDataMode();
  const termsConfirmed = byokKey ? true : isProviderTermsConfirmed();

  const evaluation = evaluateAiContext({
    providerConfigured: resolved.configured,
    dataMode,
    termsConfirmed,
    realAccounts: options.isDemo ? 0 : 1,
    demoAccounts: options.isDemo ? 1 : 0,
  });

  const blockers = options.isDemo ? evaluation.demoBlockReasons : evaluation.realBlockReasons;
  if (blockers.length > 0) {
    throw new LlmError(blockers[0], describeBlocker(blockers[0]));
  }

  // Caps are checked after config gating (a not-configured provider is a setup
  // problem, not a busy state) and before the provider call.
  await checkLlmCaps(userId, options.now);

  const provider = resolved.instance;
  if (!provider) {
    throw new LlmError("AI_NOT_CONFIGURED", describeBlocker("AI_NOT_CONFIGURED"));
  }

  try {
    const result = await provider.complete(req);
    await recordLlmUsage(userId, req.purpose, {
      provider: result.provider,
      model: result.model,
      keyIndex: result.keyIndex,
      latencyMs: result.latencyMs,
      status: "OK",
    });
    return result;
  } catch (error) {
    if (error instanceof LlmError) {
      await recordLlmUsage(userId, req.purpose, {
        provider: resolved.providerId,
        model: "(none)",
        keyIndex: -1,
        latencyMs: 0,
        status: "FAILED",
        errorCode: error.code,
      });
      throw error;
    }
    // Unexpected provider/runtime error — normalize so callers always see a code.
    await recordLlmUsage(userId, req.purpose, {
      provider: resolved.providerId,
      model: "(none)",
      keyIndex: -1,
      latencyMs: 0,
      status: "FAILED",
      errorCode: "AI_PROVIDER_ERROR",
    });
    throw new LlmError(
      "AI_PROVIDER_ERROR",
      "The AI provider returned an unexpected error. Please try again."
    );
  }
}

/** Status payload for /api/ai/status and the settings card (no secrets). */
export async function getAiStatus(
  userId: string,
  accounts: { real: number; demo: number }
): Promise<AiStatusPayload> {
  const byokKey = await getUserGeminiKey(userId).catch(() => null);
  const resolved: ResolvedProvider = byokKey
    ? (() => {
        const instance = new GeminiProvider({
          chain: { keys: [byokKey], models: parseGeminiChain().models },
        });
        return {
          providerId: "gemini",
          info: instance.describe(),
          configured: instance.isConfigured(),
          instance,
        };
      })()
    : resolveProviderSafely();
  const dataMode = byokKey ? "real" : readDataMode();
  const termsConfirmed = byokKey ? true : isProviderTermsConfirmed();
  const caps = readLlmCaps();

  const evaluation = evaluateAiContext({
    providerConfigured: resolved.configured,
    dataMode,
    termsConfirmed,
    realAccounts: accounts.real,
    demoAccounts: accounts.demo,
  });

  let usedByYou = 0;
  let usedGlobal = 0;
  let resetsAt = new Date().toISOString();
  try {
    const usage = await getLlmUsageToday(userId);
    usedByYou = usage.usedByYou;
    usedGlobal = usage.usedGlobal;
    resetsAt = usage.resetsAt;
  } catch {
    // Status must never 500 because the usage table hiccupped; zeros are safe.
  }

  return {
    provider: resolved.info,
    providerId: resolved.providerId,
    dataMode,
    termsConfirmed,
    accounts,
    usage: {
      perUser: caps.perUser,
      global: caps.global,
      usedByYou,
      usedGlobal,
      resetsAt,
    },
    demoReady: evaluation.demoReady,
    demoBlockReasons: evaluation.demoBlockReasons,
    realReady: evaluation.realReady,
    realBlockReasons: evaluation.realBlockReasons,
  };
}

export function describeBlocker(code: LlmErrorCode): string {
  switch (code) {
    case "AI_NOT_CONFIGURED":
      return "AI is not configured. The operator must set LLM_PROVIDER=gemini and GEMINI_API_KEYS.";
    case "AI_CAP_USER":
      return "You have reached today's AI request limit. AI is busy — please try again later.";
    case "AI_CAP_GLOBAL":
      return "The AI service is busy (workspace daily limit reached). Please try again later.";
    case "AI_DATA_MODE_BLOCKED":
      return "AI is running in demo mode. Real connected accounts are blocked until AI_DATA_MODE=real.";
    case "AI_TERMS_REQUIRED":
      return "AI for real connected accounts is blocked until the operator confirms the provider's data terms (AI_PROVIDER_TERMS_CONFIRMED=true).";
    case "AI_ALL_PROVIDERS_FAILED":
      return "The AI service is busy or unavailable right now. Please try again shortly.";
    case "AI_PROVIDER_ERROR":
      return "The AI provider returned an unexpected error. Please try again.";
    default:
      return "AI is temporarily unavailable. Please try again.";
  }
}
