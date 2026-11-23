// Daily LLM request caps (change request A).
// Per-user and workspace-global caps counted against UsageRecord rows written by
// the gateway (attempts AND successes — a request that reaches the provider
// consumes budget even if every key×model target failed; this keeps a failing
// provider from being hammered all day).
//
// Day boundary: UTC midnight (documented; single workspace MVP).
// Cap values come from env via readLlmCaps() and are re-read per call.

import { db } from "@/lib/db";
import { readLlmCaps } from "./config";
import type { LlmPurpose } from "./types";
import { LlmError } from "./types";

export const AI_USAGE_KINDS: LlmPurpose[] = [
  "AI_SUGGESTION",
  "AI_TRANSLATE",
  "AI_GRAMMAR",
  "AI_ADJUST",
  "AI_COMPOSE",
];

export function dayStartUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function nextUtcMidnight(now: Date = new Date()): Date {
  const start = dayStartUtc(now);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

export interface LlmUsageToday {
  usedByYou: number;
  usedGlobal: number;
  resetsAt: string; // ISO
}

export async function getLlmUsageToday(
  userId: string,
  now: Date = new Date()
): Promise<LlmUsageToday> {
  const since = dayStartUtc(now);
  const where = { kind: { in: AI_USAGE_KINDS }, occurredAt: { gte: since } };
  const [usedByYou, usedGlobal] = await Promise.all([
    db.usageRecord.count({ where: { ...where, userId } }),
    db.usageRecord.count({ where }),
  ]);
  return { usedByYou, usedGlobal, resetsAt: nextUtcMidnight(now).toISOString() };
}

export interface LlmCapCheckResult {
  ok: boolean;
  caps: { perUser: number; global: number };
  usage: LlmUsageToday;
}

/**
 * Throws AI_CAP_USER / AI_CAP_GLOBAL when a cap is reached; returns the
 * snapshot otherwise. Caps are re-read from env on every call (test-friendly).
 */
export async function checkLlmCaps(
  userId: string,
  now: Date = new Date()
): Promise<LlmCapCheckResult> {
  const caps = readLlmCaps();
  const usage = await getLlmUsageToday(userId, now);

  if (usage.usedByYou >= caps.perUser) {
    throw new LlmError(
      "AI_CAP_USER",
      `You have reached today's AI request limit (${caps.perUser}). AI is busy — try again after ${usage.resetsAt}.`,
      { caps, usage }
    );
  }
  if (usage.usedGlobal >= caps.global) {
    throw new LlmError(
      "AI_CAP_GLOBAL",
      `The workspace has reached today's AI request limit (${caps.global}). AI is busy — try again after ${usage.resetsAt}.`,
      { caps, usage }
    );
  }
  return { ok: true, caps, usage };
}

export interface LlmUsageMetadata {
  provider: string;
  model: string;
  keyIndex: number;
  latencyMs: number;
  status: "OK" | "FAILED";
  errorCode?: string;
}

/** Records one logical AI request (success or failure) for caps + analytics. */
export async function recordLlmUsage(
  userId: string,
  purpose: LlmPurpose,
  meta: LlmUsageMetadata,
  occurredAt: Date = new Date()
): Promise<void> {
  await db.usageRecord.create({
    data: {
      userId,
      kind: purpose,
      quantity: 1,
      metadata: meta,
      occurredAt,
    },
  });
}
