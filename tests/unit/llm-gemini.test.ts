// GeminiProvider behavior tests (change request A).
// Covers: success parsing, fallback ordering (model first, then key), exponential
// backoff, non-retryable short-circuit, timeout retryability, all-providers-failed,
// deadline valve, and the "no key value in logs" guarantee.
// No network access: fetch, sleep, jitter, clock and logger are injected.

import { describe, expect, test, spyOn } from "bun:test";
import { GeminiProvider, redactKeys } from "@/lib/llm/gemini-provider";
import type { LlmCompleteRequest } from "@/lib/llm/types";

const REQ: LlmCompleteRequest = {
  purpose: "AI_TRANSLATE",
  messages: [
    { role: "system", content: "You are a translator." },
    { role: "user", content: "ping" },
  ],
  maxOutputTokens: 16,
};

interface RecordedCall {
  url: string;
  keyHeader: string | null;
  body: unknown;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const OK_BODY = {
  candidates: [{ content: { parts: [{ text: "pong" }] } }],
  usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
};

/** Recording fetch stub that serves a scripted sequence of responses. */
function scriptedFetch(script: (call: RecordedCall, n: number) => Response, calls: RecordedCall[]) {
  let n = 0;
  return (async (url: string, init?: RequestInit) => {
    n += 1;
    const record: RecordedCall = {
      url,
      keyHeader: (init?.headers as Record<string, string>)?.["x-goog-api-key"] ?? null,
      body: JSON.parse(String(init?.body ?? "{}")),
    };
    calls.push(record);
    return script(record, n);
  }) as typeof fetch;
}

const noopSleep = () => Promise.resolve();
const zeroJitter = () => 0;

function makeProvider(
  calls: RecordedCall[],
  opts: Partial<ConstructorParameters<typeof GeminiProvider>[0]> = {}
) {
  return new GeminiProvider({
    chain: {
      keys: ["SECRET-KEY-ALPHA", "SECRET-KEY-BETA"],
      models: ["gemini-test-a", "gemini-test-b"],
    },
    fetchImpl: scriptedFetch(() => jsonResponse(200, OK_BODY), calls),
    sleep: noopSleep,
    jitter: zeroJitter,
    log: () => {}, // quiet by default; tests inject a capturing logger when needed
    deadlineMs: 0,
    ...opts,
  });
}

describe("GeminiProvider", () => {
  test("success on the first target: parses text, records model + keyIndex, key only in header", async () => {
    const calls: RecordedCall[] = [];
    const provider = makeProvider(calls);

    const result = await provider.complete(REQ);

    expect(result.text).toBe("pong");
    expect(result.provider).toBe("gemini");
    expect(result.model).toBe("gemini-test-a");
    expect(result.keyIndex).toBe(0);
    expect(result.fallbackAttempts).toBe(0);
    expect(result.usage?.inputTokens).toBe(5);
    expect(result.usage?.outputTokens).toBe(2);

    expect(calls).toHaveLength(1);
    expect(calls[0].keyHeader).toBe("SECRET-KEY-ALPHA");
    // Key must never ride in the URL.
    expect(calls[0].url).not.toContain("SECRET-KEY");
    expect(calls[0].url).toContain("/v1beta/models/gemini-test-a:generateContent");
    // Role mapping: system → systemInstruction, assistant → "model".
    const body = calls[0].body as { systemInstruction?: unknown; contents: Array<{ role: string }> };
    expect(body.systemInstruction).toBeDefined();
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "ping" }] }]);
  });

  test("fallback order: retries exhausted → next MODEL first, then next KEY", async () => {
    const calls: RecordedCall[] = [];
    const order: string[] = [];
    const provider = makeProvider(calls, {
      maxRetriesPerTarget: 0, // pure fallback ordering; retries are covered below
      fetchImpl: scriptedFetch((call) => {
        const model = new URL(call.url).pathname.split("/models/")[1];
        order.push(`${call.keyHeader}:${model}`);
        // key#0 fails for both models; key#1 serves the first model
        if (call.keyHeader === "SECRET-KEY-ALPHA") return jsonResponse(429, { error: "RESOURCE_EXHAUSTED" });
        return jsonResponse(200, OK_BODY);
      }, calls),
    });

    const result = await provider.complete(REQ);

    expect(order).toEqual([
      "SECRET-KEY-ALPHA:gemini-test-a:generateContent",
      "SECRET-KEY-ALPHA:gemini-test-b:generateContent",
      "SECRET-KEY-BETA:gemini-test-a:generateContent",
    ]);
    expect(result.keyIndex).toBe(1);
    expect(result.model).toBe("gemini-test-a");
    expect(result.fallbackAttempts).toBe(2);
  });

  test("exponential backoff within a target: 500ms then 1000ms (jitter 0), max retries honored", async () => {
    const calls: RecordedCall[] = [];
    const sleeps: number[] = [];
    let thrown: unknown;
    const provider = makeProvider(calls, {
      maxRetriesPerTarget: 2,
      backoffBaseMs: 500,
      backoffMaxMs: 8000,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: scriptedFetch(() => jsonResponse(429, { error: "RESOURCE_EXHAUSTED" }), calls),
    });

    try {
      await provider.complete(REQ);
    } catch (error) {
      thrown = error;
    }

    expect((thrown as { code?: string }).code).toBe("AI_ALL_PROVIDERS_FAILED");
    // 2 keys × 2 models × (1 initial + 2 retries) = 12 calls, all retryable.
    expect(calls).toHaveLength(12);
    // Per target: backoff after attempt 0 → 500ms, after attempt 1 → 1000ms.
    expect(sleeps).toEqual([500, 1000, 500, 1000, 500, 1000, 500, 1000]);
    const details = (thrown as { details?: { attempts: unknown[] } }).details;
    expect(details?.attempts).toHaveLength(12);
  });

  test("non-retryable status (invalid key) skips retries and moves on immediately", async () => {
    const calls: RecordedCall[] = [];
    const sleeps: number[] = [];
    const provider = makeProvider(calls, {
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: scriptedFetch(() => jsonResponse(401, { error: "API key not valid" }), calls),
    });

    let thrown: unknown;
    try {
      await provider.complete(REQ);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as { code?: string }).code).toBe("AI_ALL_PROVIDERS_FAILED");
    // 2 keys × 2 models, ONE attempt each — no backoff sleeps at all.
    expect(calls).toHaveLength(4);
    expect(sleeps).toEqual([]);
  });

  test("timeout (AbortError) is retryable: backoff, then same target succeeds", async () => {
    const calls: RecordedCall[] = [];
    const sleeps: number[] = [];
    let first = true;
    const provider = makeProvider(calls, {
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: scriptedFetch(() => {
        if (first) {
          first = false;
          const abort = new Error("The operation was aborted");
          abort.name = "AbortError";
          throw abort;
        }
        return jsonResponse(200, OK_BODY);
      }, calls),
    });

    const result = await provider.complete(REQ);
    expect(result.text).toBe("pong");
    expect(result.keyIndex).toBe(0);
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([500]); // backoffBaseMs 500 at attempt 0
  });

  test("all key×model targets failing → AI_ALL_PROVIDERS_FAILED with attempt summary", async () => {
    const calls: RecordedCall[] = [];
    const provider = makeProvider(calls, {
      maxRetriesPerTarget: 1,
      fetchImpl: scriptedFetch(() => jsonResponse(500, { error: "backend error" }), calls),
    });

    let thrown: unknown;
    try {
      await provider.complete(REQ);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as { code?: string }).code).toBe("AI_ALL_PROVIDERS_FAILED");
    const details = (
      thrown as { details?: { attempts: Array<{ model: string; keyIndex: number }> } }
    ).details;
    // 2 keys × 2 models × 2 attempts (maxRetries=1) = 8
    expect(details?.attempts).toHaveLength(8);
    expect(details?.attempts.every((a) => a.model.startsWith("gemini-test"))).toBe(true);
  });

  test("deadline valve stops the chain and still reports ALL_PROVIDERS_FAILED", async () => {
    const calls: RecordedCall[] = [];
    let fakeNow = 0;
    const logs: string[] = [];
    const provider = makeProvider(calls, {
      now: () => {
        fakeNow += 1000; // every clock read advances 1s of fake time
        return fakeNow;
      },
      deadlineMs: 1500,
      log: (line) => logs.push(line),
      fetchImpl: scriptedFetch(() => jsonResponse(429, { error: "RESOURCE_EXHAUSTED" }), calls),
    });

    let thrown: unknown;
    try {
      await provider.complete(REQ);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as { code?: string }).code).toBe("AI_ALL_PROVIDERS_FAILED");
    // Deadline (1500ms fake time) cuts the chain well short of the full 12 attempts.
    expect(calls.length).toBeLessThan(6);
    expect(logs.some((l) => l.includes("deadline exceeded"))).toBe(true);
  });

  test("no key value ever appears in logs — default console logger included", async () => {
    const captured: string[] = [];
    const spy = spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      captured.push(args.map(String).join(" "));
    });

    const calls: RecordedCall[] = [];
    const provider = new GeminiProvider({
      chain: {
        keys: ["SECRET-KEY-ALPHA", "SECRET-KEY-BETA"],
        models: ["gemini-test-a", "gemini-test-b"],
      },
      fetchImpl: scriptedFetch((call) => {
        // Every target under key#0 fails; key#1 serves on its first model.
        if (call.keyHeader === "SECRET-KEY-ALPHA") return jsonResponse(429, { error: "RESOURCE_EXHAUSTED" });
        return jsonResponse(200, OK_BODY);
      }, calls),
      maxRetriesPerTarget: 0,
      sleep: noopSleep,
      jitter: zeroJitter,
      deadlineMs: 0,
      // NOTE: `log` intentionally NOT injected — exercises the console default.
    });

    const result = await provider.complete(REQ);
    spy.mockRestore();

    expect(result.keyIndex).toBe(1);
    const everything = captured.join("\n");
    expect(everything).not.toContain("SECRET-KEY-ALPHA");
    expect(everything).not.toContain("SECRET-KEY-BETA");
    // But serve/attempt lines do include model and key index.
    expect(everything).toContain("keyIndex=1");
    expect(everything).toContain("gemini-test-a");
  });

  test("upstream error text containing a key value is redacted before surfacing", async () => {
    const calls: RecordedCall[] = [];
    const logs: string[] = [];
    const provider = makeProvider(calls, {
      log: (line) => logs.push(line),
      fetchImpl: scriptedFetch(() => new Response("quota exceeded for key SECRET-KEY-ALPHA", { status: 429 }), calls),
    });

    let thrown: unknown;
    try {
      await provider.complete(REQ);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as { code?: string }).code).toBe("AI_ALL_PROVIDERS_FAILED");
    const details = JSON.stringify((thrown as { details?: unknown }).details);
    expect(details).not.toContain("SECRET-KEY-ALPHA");
    expect(details).toContain("[key#0]");
    expect(logs.join("\n")).not.toContain("SECRET-KEY-ALPHA");
  });

  test("redactKeys scrubs every configured key value", () => {
    const text = "leak SECRET-KEY-ALPHA and SECRET-KEY-BETA and again SECRET-KEY-ALPHA";
    expect(redactKeys(text, ["SECRET-KEY-ALPHA", "SECRET-KEY-BETA"])).toBe(
      "leak [key#0] and [key#1] and again [key#0]"
    );
  });

  test("unconfigured provider throws AI_NOT_CONFIGURED", async () => {
    const provider = new GeminiProvider({ chain: { keys: [], models: ["gemini-test-a"] } });
    let thrown: unknown;
    try {
      await provider.complete(REQ);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as { code?: string }).code).toBe("AI_NOT_CONFIGURED");
  });
});
