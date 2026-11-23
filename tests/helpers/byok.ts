// Shared helpers for the BYOK wizard integration tests.

import { db } from "@/lib/db";
import { completeWizardStep } from "@/lib/byok/service";

/** Matches /^AIza[0-9A-Za-z_-]{30,}$/ (server format sanity + client hint). */
export const VALID_KEY = "AIzaSyTestKey1234567890abcdefghijklmnopQR";

export const GOOGLE_OK_BODY = { models: [{ name: "models/gemini-2.0-flash" }] };

export async function makeVerifiedUser(name = "BYOK User") {
  return db.user.create({
    data: {
      email: `byok-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.example`,
      name,
      emailVerifiedAt: new Date(),
    },
  });
}

export async function completeSteps1to3(userId: string): Promise<void> {
  await completeWizardStep(userId, 1);
  await completeWizardStep(userId, 2);
  await completeWizardStep(userId, 3);
}

export interface RecordedGoogleCall {
  url: string;
  keyHeader: string | null;
}

/**
 * Replaces globalThis.fetch with a scripted Google responses stub that records
 * every call. Returns a restore function.
 */
export function mockGoogleFetch(
  script: (n: number) => { status: number; body: unknown } | { throw: Error },
  calls: RecordedGoogleCall[] = []
): () => void {
  const original = globalThis.fetch;
  let n = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    n += 1;
    calls.push({
      url: String(input),
      keyHeader: (init?.headers as Record<string, string>)?.["x-goog-api-key"] ?? null,
    });
    const outcome = script(n);
    if ("throw" in outcome) throw outcome.throw;
    return new Response(JSON.stringify(outcome.body), {
      status: outcome.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}
