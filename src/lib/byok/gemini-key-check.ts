// One-shot Gemini API key validation for the BYOK wizard (server-side only).
//
// "One minimal test request" per the change request: a models.list call with
// pageSize=1 — no tokens are generated, so it is effectively free against the
// user's own quota. The key travels ONLY in the x-goog-api-key header so it can
// never appear in URLs, proxies, or logs. Logs carry the outcome status only.
//
// Error classification (mapped to wizard error states):
//   200                     → valid
//   400 / 401 / 403         → BYOK_KEY_INVALID (key rejected/disabled)
//   429                     → BYOK_KEY_QUOTA (quota/billing on user's project)
//   >= 500                  → BYOK_PROVIDER_ERROR (Google-side incident)
//   network / timeout       → BYOK_NETWORK
//
// No quota-evasion behavior exists here: one request per save attempt, nothing
// creates accounts/projects, nothing retries in a loop.

import type { KeyCheckResult } from "./types";
import { readGeminiApiBaseUrl, readKeyCheckTimeoutMs } from "./config";

interface ModelsListResponse {
  models?: unknown[];
  error?: { code?: number; status?: string; message?: string };
}

function classifyStatus(status: number): KeyCheckResult {
  if (status === 429) return { ok: false, error: "BYOK_KEY_QUOTA" };
  if (status >= 500) return { ok: false, error: "BYOK_PROVIDER_ERROR" };
  return { ok: false, error: "BYOK_KEY_INVALID" };
}

function isAbortLike(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

export interface ValidateGeminiKeyOptions {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
}

export async function validateGeminiKey(
  apiKey: string,
  options: ValidateGeminiKeyOptions = {}
): Promise<KeyCheckResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = options.baseUrl ?? readGeminiApiBaseUrl();
  const timeoutMs = options.timeoutMs ?? readKeyCheckTimeoutMs();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`${baseUrl}/v1beta/models?pageSize=1`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        // Key in a header only — never in the URL (which could surface in logs).
        "x-goog-api-key": apiKey,
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      // Log the status only — never the key, never the request URL.
      console.warn(`[byok] key check failed status=${response.status}`);
      return classifyStatus(response.status);
    }

    let payload: ModelsListResponse;
    try {
      payload = (await response.json()) as ModelsListResponse;
    } catch {
      console.warn(`[byok] key check returned non-JSON payload`);
      return { ok: false, error: "BYOK_PROVIDER_ERROR" };
    }

    if (payload.error) {
      // Google sometimes reports errors with 200-style envelopes; classify defensively.
      console.warn(`[byok] key check envelope error status=${payload.error.code ?? "?"}`);
      return classifyStatus(payload.error.code ?? 400);
    }

    console.log(`[byok] key check ok models=${payload.models?.length ?? 0}`);
    return { ok: true, modelCount: payload.models?.length ?? 0 };
  } catch (error) {
    if (isAbortLike(error)) {
      console.warn(`[byok] key check timed out after ${timeoutMs}ms`);
      return { ok: false, error: "BYOK_NETWORK" };
    }
    // Network-level failure reaching Google. Message logged WITHOUT any key
    // material (the key was only in the header; fetch errors do not include it).
    console.warn(
      `[byok] key check network failure: ${
        error instanceof Error ? error.name : "unknown"
      }`
    );
    return { ok: false, error: "BYOK_NETWORK" };
  } finally {
    clearTimeout(timer);
  }
}
