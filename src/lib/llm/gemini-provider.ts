// GeminiProvider — official Google Gemini REST API (generativelanguage.googleapis.com),
// server-side only. Implements the LlmProvider interface (change request A).
//
// Fallback policy (exact order, per the change request):
//   on 429 / 5xx / timeout → retry the SAME key+model with exponential backoff
//   → after exhausting retries, move to the NEXT MODEL in the chain
//   → after exhausting all models for a key, move to the NEXT KEY.
//
// Secret handling:
//   - The API key is sent via the `x-goog-api-key` HEADER, never in the URL, so
//     URLs (which can surface in stack traces / proxies) never contain keys.
//   - Every log line records model + keyIndex only. As defense-in-depth,
//     redactKeys() scrubs any key value that could leak through upstream error text.
//   - Quota honesty: free-tier limits apply per Google project, not per key. This
//     chain is for rotation/resilience, NOT quota evasion; no behavior here attempts
//     to create accounts, projects, or circumvent quotas.

import type {
  LlmCompleteRequest,
  LlmCompleteResult,
  LlmMessage,
  LlmProvider,
  LlmProviderInfo,
} from "./types";
import { LlmError } from "./types";
import { describeGeminiChain, parseGeminiChain, readGeminiRuntimeDefaults, type GeminiChainConfig } from "./config";

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com";

export interface GeminiProviderOptions {
  /** Explicit chains (tests). Defaults to env GEMINI_API_KEYS / GEMINI_MODEL_CHAIN. */
  chain?: GeminiChainConfig;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  /** Injectable sleep (tests assert backoff ordering without real waiting). */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable random jitter source (tests pass () => 0 for determinism). */
  jitter?: () => number;
  now?: () => number;
  log?: (line: string) => void;
  timeoutMs?: number;
  maxRetriesPerTarget?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
  jitterMaxMs?: number;
  /** Overall wall-clock budget for one complete() call; 0 disables. */
  deadlineMs?: number;
}

interface AttemptRecord {
  model: string;
  keyIndex: number;
  attempts: number;
  lastStatus?: number;
  lastReason?: string;
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  modelVersion?: string;
}

const RETRYABLE_STATUS = (status: number) => status === 429 || status >= 500;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Scrubs key values from arbitrary text (upstream errors, fetch failures). */
export function redactKeys(text: string, keys: string[]): string {
  let out = text;
  for (let i = 0; i < keys.length; i += 1) {
    if (keys[i]) out = out.split(keys[i]).join(`[key#${i}]`);
  }
  return out;
}

function isAbortLikeError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError" || error.name === "FetchError")
  );
}

export class GeminiProvider implements LlmProvider {
  readonly name = "gemini";

  private readonly chain: GeminiChainConfig;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly jitter: () => number;
  private readonly now: () => number;
  private readonly log: (line: string) => void;
  private readonly timeoutMs: number;
  private readonly maxRetriesPerTarget: number;
  private readonly backoffBaseMs: number;
  private readonly backoffMaxMs: number;
  private readonly jitterMaxMs: number;
  private readonly deadlineMs: number;

  constructor(options: GeminiProviderOptions = {}) {
    const runtime = readGeminiRuntimeDefaults();
    this.chain = options.chain ?? parseGeminiChain();
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? defaultSleep;
    this.jitter = options.jitter ?? Math.random;
    this.now = options.now ?? Date.now;
    this.log = options.log ?? ((line) => console.log(line));
    this.timeoutMs = options.timeoutMs ?? runtime.timeoutMs;
    this.maxRetriesPerTarget = options.maxRetriesPerTarget ?? runtime.maxRetriesPerTarget;
    this.backoffBaseMs = options.backoffBaseMs ?? runtime.backoffBaseMs;
    this.backoffMaxMs = options.backoffMaxMs ?? runtime.backoffMaxMs;
    this.jitterMaxMs = options.jitterMaxMs ?? runtime.jitterMaxMs;
    this.deadlineMs = options.deadlineMs ?? runtime.deadlineMs;
  }

  isConfigured(): boolean {
    return this.chain.keys.length > 0 && this.chain.models.length > 0;
  }

  describe(): LlmProviderInfo {
    const info = describeGeminiChain(this.chain);
    return { ...info, configured: this.isConfigured() };
  }

  /** Backoff with exponential growth + capped jitter. Attempt is 0-based. */
  private backoffDelay(attempt: number): number {
    const exponential = Math.min(this.backoffBaseMs * 2 ** attempt, this.backoffMaxMs);
    const jitter = this.jitterMaxMs > 0 ? Math.floor(this.jitter() * this.jitterMaxMs) : 0;
    return Math.min(exponential + jitter, this.backoffMaxMs + this.jitterMaxMs);
  }

  private buildRequestBody(req: LlmCompleteRequest) {
    const systemText = req.messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const contents = req.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
    return {
      ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
      contents,
      generationConfig: {
        temperature: req.temperature ?? 0.7,
        maxOutputTokens: req.maxOutputTokens ?? 1024,
      },
    };
  }

  /** One HTTP attempt for a specific key+model. Returns extracted text or a failure reason. */
  private async callOnce(
    key: string,
    keyIndex: number,
    model: string,
    req: LlmCompleteRequest,
    signal: AbortSignal
  ): Promise<{ ok: true; text: string; status: number; usage?: { inputTokens?: number; outputTokens?: number } } | {
    ok: false;
    status?: number;
    reason: string;
    retryable: boolean;
  }> {
    const body = JSON.stringify(this.buildRequestBody(req));

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Key goes in a header so it can never appear in URLs or access logs.
          "x-goog-api-key": key,
        },
        body,
        signal,
      });
    } catch (error) {
      if (isAbortLikeError(error)) {
        return { ok: false, reason: "timeout", retryable: true };
      }
      const message = redactKeys(error instanceof Error ? error.message : String(error), this.chain.keys);
      return { ok: false, reason: `network: ${message}`, retryable: true };
    }

    if (!response.ok) {
      let detail = "";
      try {
        detail = (await response.text()).slice(0, 300);
      } catch {
        detail = "";
      }
      return {
        ok: false,
        status: response.status,
        reason: redactKeys(`http ${response.status}: ${detail}`.trim(), this.chain.keys),
        retryable: RETRYABLE_STATUS(response.status),
      };
    }

    let payload: GeminiGenerateResponse;
    try {
      payload = (await response.json()) as GeminiGenerateResponse;
    } catch (error) {
      return {
        ok: false,
        status: response.status,
        reason: redactKeys(`invalid JSON from provider: ${error instanceof Error ? error.message : String(error)}`, this.chain.keys),
        retryable: false,
      };
    }

    if (payload.promptFeedback?.blockReason) {
      return {
        ok: false,
        status: response.status,
        reason: `blocked: ${payload.promptFeedback.blockReason}`,
        retryable: false,
      };
    }

    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!text) {
      return { ok: false, status: response.status, reason: "empty response", retryable: false };
    }

    return {
      ok: true,
      text,
      status: response.status,
      usage: {
        inputTokens: payload.usageMetadata?.promptTokenCount,
        outputTokens: payload.usageMetadata?.candidatesTokenCount,
      },
    };
  }

  async complete(req: LlmCompleteRequest): Promise<LlmCompleteResult> {
    if (!this.isConfigured()) {
      throw new LlmError(
        "AI_NOT_CONFIGURED",
        "No Gemini API keys configured. Set GEMINI_API_KEYS (up to 4, comma-separated)."
      );
    }

    const startedAt = this.now();
    const attempts: AttemptRecord[] = [];
    let targetAttempts = 0;

    // Outer loop: keys. Inner loop: models — i.e. after retries fail we move to
    // the next MODEL first, then to the next KEY (exact order from the request).
    outer: for (let keyIndex = 0; keyIndex < this.chain.keys.length; keyIndex += 1) {
      for (const model of this.chain.models) {
        targetAttempts = 0;
        for (let attempt = 0; attempt <= this.maxRetriesPerTarget; attempt += 1) {
          if (this.deadlineMs > 0 && this.now() - startedAt > this.deadlineMs) {
            this.log(
              `[llm:gemini] deadline exceeded after ${attempts.length + 1} targets tried; aborting chain`
            );
            break outer;
          }

          targetAttempts += 1;
          const controller = new AbortController();
          const timer =
            this.timeoutMs > 0 ? setTimeout(() => controller.abort(), this.timeoutMs) : null;

          let outcome: Awaited<ReturnType<GeminiProvider["callOnce"]>>;
          try {
            outcome = await this.callOnce(
              this.chain.keys[keyIndex],
              keyIndex,
              model,
              req,
              controller.signal
            );
          } finally {
            if (timer) clearTimeout(timer);
          }

          if (outcome.ok) {
            const record: AttemptRecord = {
              model,
              keyIndex,
              attempts: targetAttempts,
              lastStatus: outcome.status,
            };
            attempts.push(record);
            const latencyMs = this.now() - startedAt;
            // Serve line: model + key index only — never the key value.
            this.log(
              `[llm:gemini] served by model=${model} keyIndex=${keyIndex} ` +
                `attempts=${attempts.length} latencyMs=${latencyMs} ` +
                `tokens=${outcome.usage?.inputTokens ?? "?"}in/${outcome.usage?.outputTokens ?? "?"}out`
            );
            return {
              text: outcome.text,
              provider: this.name,
              model,
              keyIndex,
              latencyMs,
              usage: outcome.usage,
              fallbackAttempts: attempts.length - 1,
            };
          }

          attempts.push({
            model,
            keyIndex,
            attempts: targetAttempts,
            lastStatus: outcome.status,
            lastReason: outcome.reason,
          });

          if (!outcome.retryable) {
            // 4xx (bad key, bad model, blocked prompt) — retrying the same
            // target cannot help; move to the next model/key immediately.
            this.log(
              `[llm:gemini] target failed model=${model} keyIndex=${keyIndex} ` +
                `reason=${outcome.reason} (non-retryable, moving on)`
            );
            break;
          }

          if (attempt < this.maxRetriesPerTarget) {
            const delay = this.backoffDelay(attempt);
            this.log(
              `[llm:gemini] model=${model} keyIndex=${keyIndex} got ` +
                `${outcome.status ?? outcome.reason} — retrying in ${delay}ms ` +
                `(attempt ${attempt + 2}/${this.maxRetriesPerTarget + 1})`
            );
            await this.sleep(delay);
          } else {
            this.log(
              `[llm:gemini] exhausted retries for model=${model} keyIndex=${keyIndex} ` +
                `reason=${outcome.status ?? outcome.reason}; moving to next target`
            );
          }
        }
      }
    }

    const latencyMs = this.now() - startedAt;
    this.log(
      `[llm:gemini] ALL targets failed (${attempts.length} attempts across ` +
        `${this.chain.keys.length} keys × ${this.chain.models.length} models) in ${latencyMs}ms`
    );
    throw new LlmError(
      "AI_ALL_PROVIDERS_FAILED",
      "The AI service is busy or unavailable right now. Please try again shortly.",
      { attempts, latencyMs }
    );
  }
}
