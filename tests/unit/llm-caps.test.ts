// Daily LLM caps tests (change request A) — per-user and workspace-global.
// Runs against the throwaway test database (tests/helpers/test-env.ts).

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import "../helpers/test-env";

process.env.LLM_DAILY_CAP_PER_USER = "2";
process.env.LLM_DAILY_CAP_GLOBAL = "3";

import { db } from "@/lib/db";
import {
  checkLlmCaps,
  dayStartUtc,
  getLlmUsageToday,
  nextUtcMidnight,
  recordLlmUsage,
} from "@/lib/llm/caps";
import { LlmError } from "@/lib/llm/types";

const stamp = Date.now().toString(36);
let userA: { id: string };
let userB: { id: string };

beforeAll(async () => {
  userA = await db.user.create({
    data: { email: `caps-a-${stamp}@test.local`, emailVerifiedAt: new Date() },
    select: { id: true },
  });
  userB = await db.user.create({
    data: { email: `caps-b-${stamp}@test.local`, emailVerifiedAt: new Date() },
    select: { id: true },
  });
});

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } });
});

beforeEach(async () => {
  await db.usageRecord.deleteMany({ where: { userId: { in: [userA.id, userB.id] } } });
});

async function record(userId: string) {
  await recordLlmUsage(userId, "AI_SUGGESTION", {
    provider: "mock",
    model: "mock-echo",
    keyIndex: 0,
    latencyMs: 1,
    status: "OK",
  });
}

describe("daily LLM caps", () => {
  test("usage counts are per-user and workspace-global", async () => {
    await record(userA.id);
    await record(userA.id);

    const a = await getLlmUsageToday(userA.id);
    expect(a.usedByYou).toBe(2);
    expect(a.usedGlobal).toBe(2);

    const b = await getLlmUsageToday(userB.id);
    expect(b.usedByYou).toBe(0);
    expect(b.usedGlobal).toBe(2);
  });

  test("per-user cap blocks only the user who hit it", async () => {
    await record(userA.id);
    await record(userA.id); // user A is at cap (2/2)

    let thrown: unknown;
    try {
      await checkLlmCaps(userA.id);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(LlmError);
    expect((thrown as LlmError).code).toBe("AI_CAP_USER");

    // User B unaffected (2/3 global).
    const check = await checkLlmCaps(userB.id);
    expect(check.ok).toBe(true);
    expect(check.caps.perUser).toBe(2);
    expect(check.caps.global).toBe(3);
  });

  test("global cap blocks everyone once the workspace total is reached", async () => {
    await record(userA.id);
    await record(userA.id);
    await record(userB.id); // global now 3/3

    let thrown: unknown;
    try {
      await checkLlmCaps(userB.id);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as LlmError).code).toBe("AI_CAP_GLOBAL");

    try {
      await checkLlmCaps(userA.id);
    } catch (error) {
      thrown = error;
    }
    // User A is also past the user cap; either code is correct here — the point
    // is that NO ONE gets through when the global cap is hit.
    expect(["AI_CAP_GLOBAL", "AI_CAP_USER"]).toContain((thrown as LlmError).code);
  });

  test("checkLlmCaps returns a usable snapshot below the caps", async () => {
    await record(userA.id);
    const check = await checkLlmCaps(userA.id);
    expect(check.ok).toBe(true);
    expect(check.usage.usedByYou).toBe(1);
    expect(check.usage.usedGlobal).toBe(1);
  });

  test("reset boundary is the next UTC midnight", () => {
    const now = new Date("2026-03-10T23:59:59.000Z");
    const start = dayStartUtc(now);
    expect(start.toISOString()).toBe("2026-03-10T00:00:00.000Z");
    const reset = nextUtcMidnight(now);
    expect(reset.toISOString()).toBe("2026-03-11T00:00:00.000Z");
  });
});
