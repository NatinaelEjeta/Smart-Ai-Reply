// BYOK wizard — step gating (change request: "step gating").
// Exercises the real route handlers with signed JWTs: a step can never be
// marked complete unless all earlier steps are complete, steps complete only
// via the wizard endpoint (steps 1-3), and step 4 is never completable
// directly — it flips only through the save endpoint after Google's test call.

import { beforeEach, describe, expect, test } from "bun:test";
import "../helpers/test-env";
import { db } from "@/lib/db";
import { GET as providerGET } from "@/app/api/settings/ai-provider/route";
import { POST as wizardPOST } from "@/app/api/settings/ai-provider/wizard/route";
import { authedRequest } from "../helpers/requests";
import { makeVerifiedUser } from "../helpers/byok";
import { completeWizardStep } from "@/lib/byok/service";

const BASE = "http://localhost:3000/api/settings/ai-provider";

async function completeStep(user: { id: string }, step: number) {
  return wizardPOST(
    await authedRequest(`${BASE}/wizard`, user, {
      method: "POST",
      body: JSON.stringify({ step }),
    }),
    { user }
  );
}

describe("BYOK wizard step gating", () => {
  let user: Awaited<ReturnType<typeof makeVerifiedUser>>;

  beforeEach(async () => {
    await db.aiProviderSettings.deleteMany({});
    await db.user.deleteMany({});
    user = await makeVerifiedUser("Gating Tester");
  });

  test("steps cannot be completed out of order", async () => {
    const res = await completeStep(user, 2);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("BYOK_STEPS_INCOMPLETE");

    const stillFresh = await providerGET(await authedRequest(BASE, user), { user });
    const fresh = await stillFresh.json();
    expect(fresh.data.wizard.completedSteps).toEqual([]);
    expect(fresh.data.wizard.currentStep).toBe(1);
  });

  test("steps complete in order, idempotently; state persists per user", async () => {
    const first = await completeStep(user, 1);
    expect(first.status).toBe(200);
    const d1 = (await first.json()).data;
    expect(d1.wizard.completedSteps).toEqual([1]);
    expect(d1.wizard.currentStep).toBe(2);

    // Step 3 still refused after only step 1 (+ idempotent repeat of step 1).
    expect((await completeStep(user, 3)).status).toBe(409);
    const repeat = await completeStep(user, 1);
    expect(repeat.status).toBe(200);
    expect((await repeat.json()).data.wizard.completedSteps).toEqual([1]);

    await completeStep(user, 2);
    const third = await completeStep(user, 3);
    expect(third.status).toBe(200);
    const d3 = (await third.json()).data;
    expect(d3.wizard.completedSteps).toEqual([1, 2, 3]);
    expect(d3.wizard.currentStep).toBe(4);
    expect(d3.wizard.complete).toBe(false);

    // Persistence: a fresh GET reflects the same progress.
    const res = await providerGET(await authedRequest(BASE, user), { user });
    const persisted = (await res.json()).data;
    expect(persisted.wizard.completedSteps).toEqual([1, 2, 3]);
    expect(persisted.config.aiStudioUrl).toMatch(/^https:\/\/aistudio\.google\.com/);
    expect(persisted.byok.connected).toBe(false);
    expect(persisted.byok.keyLast4).toBeNull();
  });

  test("step 4 can never be completed via the wizard endpoint", async () => {
    for (const step of [1, 2, 3]) {
      expect((await completeStep(user, step)).status).toBe(200);
    }

    // Route layer: zod only accepts steps 1-3 for the wizard endpoint.
    const res = await completeStep(user, 4);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");

    // Service layer (defense-in-depth): even a direct call is refused.
    expect(completeWizardStep(user.id, 4)).rejects.toMatchObject({
      code: "BYOK_STEP4_NOT_COMPLETABLE",
    });

    const state = (await (await providerGET(await authedRequest(BASE, user), { user })).json()).data;
    expect(state.wizard.completedSteps).toEqual([1, 2, 3]); // not 4
    expect(state.byok.connected).toBe(false);
  });

  test("invalid step payloads are rejected", async () => {
    for (const step of [0, 4, 99, "two"]) {
      const res = await completeStep(user, step as number);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    }
  });

  test("users cannot see or mutate each other's wizard progress", async () => {
    const other = await makeVerifiedUser("Other User");
    await completeStep(user, 1);

    const otherRes = await providerGET(await authedRequest(BASE, other), { user: other });
    const otherState = (await otherRes.json()).data;
    expect(otherState.wizard.completedSteps).toEqual([]);
  });
});
