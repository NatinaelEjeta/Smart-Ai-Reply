// BYOK wizard — save & test (change request: "no green on failed test call",
// "consent required").
//
// Covers:
//   - consent gate (unticked checkbox, wrong version) refuses the save
//   - save without completing steps 1-3 is refused
//   - server-side format sanity check
//   - a failed Google test call produces NO green tick: step 4 stays
//     incomplete, no key stored, connected=false, mapped error code
//   - error classification: 400→KEY_INVALID, 429→KEY_QUOTA, 5xx→PROVIDER,
//     network throw/abort→NETWORK
//   - the success path completes step 4, stores AES-256-GCM ciphertext
//     (round-trips to the original key), and records last4 only

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import "../helpers/test-env";
import { db } from "@/lib/db";
import { GET as providerGET } from "@/app/api/settings/ai-provider/route";
import { POST as byokPOST } from "@/app/api/settings/ai-provider/byok/route";
import { authedRequest } from "../helpers/requests";
import {
  GOOGLE_OK_BODY,
  VALID_KEY,
  completeSteps1to3,
  makeVerifiedUser,
  mockGoogleFetch,
} from "../helpers/byok";
import { saveByokKey } from "@/lib/byok/service";
import { decryptSecret } from "@/lib/crypto/encryption";
import { BYOK_CONSENT_VERSION } from "@/lib/byok/consent";

const BASE = "http://localhost:3000/api/settings/ai-provider";
const BYOK = `${BASE}/byok`;

async function saveRequest(
  user: { id: string },
  body: Record<string, unknown>
) {
  return byokPOST(
    await authedRequest(BYOK, user, { method: "POST", body: JSON.stringify(body) }),
    { user }
  );
}

async function getState(user: { id: string }) {
  const res = await providerGET(await authedRequest(BASE, user), { user });
  return (await res.json()).data;
}

describe("BYOK save & test", () => {
  let user: Awaited<ReturnType<typeof makeVerifiedUser>>;
  const cleanups: Array<() => void> = [];

  beforeEach(async () => {
    await db.aiProviderSettings.deleteMany({});
    await db.user.deleteMany({});
    user = await makeVerifiedUser("Save Tester");
  });

  afterEach(() => {
    while (cleanups.length) cleanups.pop()?.();
  });

  test("unticked consent is refused (route gate, zod)", async () => {
    await completeSteps1to3(user.id);
    const res = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: false,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");

    const state = await getState(user);
    expect(state.byok.connected).toBe(false);
    expect(state.wizard.completedSteps).toEqual([1, 2, 3]); // step 4 NOT done
  });

  test("stale/mismatched consent version is refused (service gate)", async () => {
    await completeSteps1to3(user.id);
    expect(
      saveByokKey(user.id, {
        apiKey: VALID_KEY,
        consentAccepted: true,
        consentVersion: "byok-gemini-v0-ancient",
      })
    ).rejects.toMatchObject({ code: "BYOK_CONSENT_REQUIRED" });

    const state = await getState(user);
    expect(state.byok.connected).toBe(false);
  });

  test("save without completing steps 1-3 is refused", async () => {
    const restore = mockGoogleFetch(() => ({ status: 200, body: GOOGLE_OK_BODY }));
    cleanups.push(restore);

    const res = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("BYOK_STEPS_INCOMPLETE");

    const state = await getState(user);
    expect(state.byok.connected).toBe(false);
    expect(state.wizard.completedSteps).toEqual([]);
  });

  test("server-side format sanity check rejects non-Gemini-shaped keys", async () => {
    await completeSteps1to3(user.id);
    const res = await saveRequest(user, {
      apiKey: "not-even-remotely-a-key",
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("BYOK_INVALID_FORMAT");
  });

  test("Google 400 → no green tick: BYOK_KEY_INVALID, nothing stored", async () => {
    await completeSteps1to3(user.id);
    const calls: { url: string; keyHeader: string | null }[] = [];
    const restore = mockGoogleFetch(() => ({ status: 400, body: { error: { code: 400 } } }), calls);
    cleanups.push(restore);

    const res = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("BYOK_KEY_INVALID");

    const state = await getState(user);
    expect(state.wizard.completedSteps).toEqual([1, 2, 3]); // 4 stays incomplete
    expect(state.wizard.currentStep).toBe(4);
    expect(state.byok.connected).toBe(false);
    expect(state.byok.keyLast4).toBeNull();
    const failedRow = await db.aiProviderSettings.findUnique({ where: { userId: user.id } });
    expect(failedRow?.apiKeyCiphertext ?? null).toBeNull();
    expect(calls).toHaveLength(1); // exactly ONE minimal test request
  });

  test("classification: 429 → KEY_QUOTA, 5xx → PROVIDER_ERROR, network → NETWORK", async () => {
    await completeSteps1to3(user.id);

    const quota = mockGoogleFetch(() => ({ status: 429, body: { error: { code: 429 } } }));
    const quotaRes = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    quota();
    expect(quotaRes.status).toBe(429);
    expect((await quotaRes.json()).error.code).toBe("BYOK_KEY_QUOTA");

    const boom = mockGoogleFetch(() => ({ status: 503, body: { error: { code: 503 } } }));
    const boomRes = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    boom();
    expect(boomRes.status).toBe(502);
    expect((await boomRes.json()).error.code).toBe("BYOK_PROVIDER_ERROR");

    const net = mockGoogleFetch(() => ({
      throw: new Error("getaddrinfo EAI_AGAIN generativelanguage.googleapis.com"),
    }));
    const netRes = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    net();
    expect(netRes.status).toBe(502);
    expect((await netRes.json()).error.code).toBe("BYOK_NETWORK");

    const abort = mockGoogleFetch(() => ({
      throw: Object.assign(new Error("The operation was aborted"), { name: "AbortError" }),
    }));
    const abortRes = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    abort();
    expect((await abortRes.json()).error.code).toBe("BYOK_NETWORK");

    const state = await getState(user);
    expect(state.wizard.completedSteps).toEqual([1, 2, 3]); // never a green tick on failure
    expect(state.byok.connected).toBe(false);
  });

  test("success: step 4 completes, key stored encrypted, last4 only", async () => {
    await completeSteps1to3(user.id);
    const restore = mockGoogleFetch(() => ({ status: 200, body: GOOGLE_OK_BODY }));
    cleanups.push(restore);

    const res = await saveRequest(user, {
      apiKey: VALID_KEY,
      consentAccepted: true,
      consentVersion: BYOK_CONSENT_VERSION,
    });
    expect(res.status).toBe(200);
    const payload = (await res.json()).data;
    expect(payload.wizard.complete).toBe(true);
    expect(payload.wizard.completedSteps).toEqual([1, 2, 3, 4]);
    expect(payload.wizard.currentStep).toBeNull();
    expect(payload.byok.connected).toBe(true);
    expect(payload.byok.keyLast4).toBe(VALID_KEY.slice(-4));
    expect(payload.byok.consentVersion).toBe(BYOK_CONSENT_VERSION);
    expect(JSON.stringify(payload)).not.toContain(VALID_KEY);

    // Stored ciphertext round-trips; plaintext lives only in the vault columns.
    const row = await db.aiProviderSettings.findUnique({ where: { userId: user.id } });
    expect(row?.apiKeyCiphertext).toBeTruthy();
    expect(row?.apiKeyCiphertext).not.toBe(VALID_KEY);
    expect(row?.keyValidatedAt).toBeTruthy();
    expect(decryptSecret({
      ciphertext: row!.apiKeyCiphertext!,
      iv: row!.apiKeyIv!,
      authTag: row!.apiKeyAuthTag!,
      keyVersion: row!.apiKeyKeyVersion,
    })).toBe(VALID_KEY);
  });
});
