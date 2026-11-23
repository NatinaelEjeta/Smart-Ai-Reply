// BYOK wizard — secret handling (change request: "key never in responses or
// logs").
//
// During both a successful and a failed save:
//   - every console line (log/warn/error) is inspected — the raw key value may
//     never appear anywhere in server output
//   - every HTTP response body is inspected — the raw key may never be
//     returned (keyLast4 is expected and asserted)
//   - the outbound Google request URL is inspected — the key rides only in the
//     x-goog-api-key HEADER, never in the URL

import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import "../helpers/test-env";
import { db } from "@/lib/db";
import { POST as byokPOST } from "@/app/api/settings/ai-provider/byok/route";
import { authedRequest } from "../helpers/requests";
import {
  GOOGLE_OK_BODY,
  VALID_KEY,
  completeSteps1to3,
  makeVerifiedUser,
  mockGoogleFetch,
} from "../helpers/byok";
import { BYOK_CONSENT_VERSION } from "@/lib/byok/consent";

const BYOK = "http://localhost:3000/api/settings/ai-provider/byok";
const LAST4 = VALID_KEY.slice(-4);

describe("BYOK key secrecy", () => {
  let user: Awaited<ReturnType<typeof makeVerifiedUser>>;

  beforeEach(async () => {
    await db.aiProviderSettings.deleteMany({});
    await db.user.deleteMany({});
    user = await makeVerifiedUser("Secrecy Tester");
    await completeSteps1to3(user.id);
  });

  test("raw key never appears in logs or responses; travels only in the header", async () => {
    const consoleLines: string[] = [];
    const log = spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      consoleLines.push(args.map(String).join(" "));
    });
    const warn = spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
      consoleLines.push(args.map(String).join(" "));
    });
    const error = spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      consoleLines.push(args.map(String).join(" "));
    });

    const bodies: string[] = [];
    const calls: { url: string; keyHeader: string | null }[] = [];
    // First attempt fails at Google (429), second succeeds — both are inspected.
    let attempt = 0;
    const restoreFetch = mockGoogleFetch(
      () => (++attempt === 1 ? { status: 429, body: { error: { code: 429 } } } : { status: 200, body: GOOGLE_OK_BODY }),
      calls
    );

    try {
      const failRes = await byokPOST(
        await authedRequest(BYOK, user, {
          method: "POST",
          body: JSON.stringify({
            apiKey: VALID_KEY,
            consentAccepted: true,
            consentVersion: BYOK_CONSENT_VERSION,
          }),
        }),
        { user }
      );
      bodies.push(JSON.stringify(await failRes.json()));

      const okRes = await byokPOST(
        await authedRequest(BYOK, user, {
          method: "POST",
          body: JSON.stringify({
            apiKey: VALID_KEY,
            consentAccepted: true,
            consentVersion: BYOK_CONSENT_VERSION,
          }),
        }),
        { user }
      );
      bodies.push(JSON.stringify(await okRes.json()));
      expect(okRes.status).toBe(200);
    } finally {
      log.mockRestore();
      warn.mockRestore();
      error.mockRestore();
      restoreFetch();
    }

    // Responses: last4 allowed, raw key forbidden.
    for (const body of bodies) {
      expect(body).not.toContain(VALID_KEY);
    }
    expect(bodies[1]).toContain(LAST4);

    // Logs: no key value anywhere in server output.
    for (const line of consoleLines) {
      expect(line).not.toContain(VALID_KEY);
    }
    // The success line records userId + last4 only (observable behavior).
    expect(consoleLines.some((l) => l.includes("[byok] key saved") && l.includes(LAST4))).toBe(true);

    // Transport: key only in the header, never in the URL.
    expect(calls.length).toBe(2);
    for (const call of calls) {
      expect(call.url).not.toContain(VALID_KEY);
      expect(call.keyHeader).toBe(VALID_KEY);
    }
  });
});
