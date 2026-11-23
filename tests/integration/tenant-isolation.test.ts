// ACCEPTANCE TEST (Phase 1): a user cannot access another user's data.
// Exercises the real API route handlers with signed JWTs for two different users.

import { beforeEach, describe, expect, test } from "bun:test";
import "../helpers/test-env";
import { db } from "@/lib/db";
import { registerUser, verifyEmail, changePassword } from "@/lib/auth/service";
import { requireAuth } from "@/lib/api/guard";
import { ApiError } from "@/lib/api/errors";
import { authedRequest, plainRequest } from "../helpers/requests";
import { GET as integrationsGET } from "@/app/api/integrations/route";
import { GET as settingsGET, PATCH as settingsPATCH } from "@/app/api/settings/route";

let counter = 0;
const uniqueEmail = () => `iso-${Date.now()}-${counter++}@test.example`;

async function makeVerifiedUser(name: string) {
  const { user, verificationToken } = await registerUser({
    email: uniqueEmail(),
    name,
    password: "Password123",
  });
  await verifyEmail(verificationToken);
  return user;
}

describe("tenant isolation", () => {
  let alice: Awaited<ReturnType<typeof makeVerifiedUser>>;
  let bob: Awaited<ReturnType<typeof makeVerifiedUser>>;

  beforeEach(async () => {
    await db.user.deleteMany({});
    alice = await makeVerifiedUser("Alice");
    bob = await makeVerifiedUser("Bob");

    // Each user owns one connected account (Alice: DEMO, Bob: DEMO with different id).
    await db.connectedAccount.create({
      data: { userId: alice.id, platform: "DEMO", externalAccountId: "alice-demo", isDemo: true, status: "ACTIVE" },
    });
    await db.connectedAccount.create({
      data: { userId: bob.id, platform: "DEMO", externalAccountId: "bob-demo", isDemo: true, status: "ACTIVE" },
    });
  });

  test("unauthenticated request is rejected", async () => {
    const res = await integrationsGET(plainRequest("http://localhost:3000/api/integrations"));
    expect(res.status).toBe(401);
  });

  test("garbage session cookie is rejected", async () => {
    const req = plainRequest("http://localhost:3000/api/integrations", {
      headers: { cookie: "next-auth.session-token=not-a-real-jwt" },
    });
    const res = await integrationsGET(req);
    expect(res.status).toBe(401);
  });

  test("each user sees only their own connected accounts", async () => {
    const aliceRes = await integrationsGET(
      await authedRequest("http://localhost:3000/api/integrations", alice)
    );
    expect(aliceRes.status).toBe(200);
    const aliceBody = (await aliceRes.json()) as { data: { accounts: Array<{ externalAccountId?: string }> } };
    const aliceAccounts = await db.connectedAccount.findMany({ where: { userId: alice.id } });
    expect(aliceBody.data.accounts.length).toBe(1);
    expect(aliceAccounts.length).toBe(1);
    expect(aliceAccounts[0].externalAccountId).toBe("alice-demo");

    const bobRes = await integrationsGET(
      await authedRequest("http://localhost:3000/api/integrations", bob)
    );
    const bobBody = (await bobRes.json()) as { data: { accounts: Array<{ externalAccountId?: string }> } };
    expect(bobBody.data.accounts.length).toBe(1);
    // Bob must never see Alice's account row.
    expect(JSON.stringify(bobBody.data)).not.toContain("alice-demo");
    expect(JSON.stringify(aliceBody.data)).not.toContain("bob-demo");
  });

  test("settings are scoped per user: Alice's patch never leaks into Bob's settings", async () => {
    const patchReq = await authedRequest("http://localhost:3000/api/settings", alice, {
      method: "PATCH",
      body: JSON.stringify({
        profile: { name: "Alice Patched" },
        preferences: { retentionDays: 30, timezone: "Africa/Nairobi" },
      }),
    });
    const patchRes = await settingsPATCH(patchReq);
    expect(patchRes.status).toBe(200);

    // Bob's settings are untouched.
    const bobRes = await settingsGET(await authedRequest("http://localhost:3000/api/settings", bob));
    const bobBody = (await bobRes.json()) as { data: { user: { name?: string }; preference: { retentionDays: number; timezone: string } } };
    expect(bobBody.data.user.name).toBe("Bob");
    expect(bobBody.data.preference.retentionDays).toBe(90); // default, not Alice's 30

    // Alice's settings reflect her patch.
    const aliceRes = await settingsGET(await authedRequest("http://localhost:3000/api/settings", alice));
    const aliceBody = (await aliceRes.json()) as { data: { user: { name?: string }; preference: { retentionDays: number } } };
    expect(aliceBody.data.user.name).toBe("Alice Patched");
    expect(aliceBody.data.preference.retentionDays).toBe(30);
    expect(JSON.stringify(aliceBody.data)).not.toContain("bob-demo");
  });

  test("invalid settings payload is rejected with validation details", async () => {
    const req = await authedRequest("http://localhost:3000/api/settings", alice, {
      method: "PATCH",
      body: JSON.stringify({ preferences: { retentionDays: 2 } }), // below minimum
    });
    const res = await settingsPATCH(req);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  test("password change revokes existing sessions (tokenVersion check)", async () => {
    // A JWT minted with tokenVersion 0 is valid now...
    const req = await authedRequest("http://localhost:3000/api/integrations", alice, {
      method: "GET",
    });
    const user = await requireAuth(req);
    expect(user.id).toBe(alice.id);

    // ...but after a password change (tokenVersion → 1), the same JWT is dead.
    await changePassword(alice.id, "Password123", "NewPassword456");
    try {
      await requireAuth(req);
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(401);
    }
  });
});
