import { beforeEach, describe, expect, test } from "bun:test";
import "../helpers/test-env";
import { db } from "@/lib/db";
import {
  registerUser,
  verifyEmail,
  authenticate,
  requestPasswordReset,
  resetPassword,
  changePassword,
  deleteAccount,
  sanitizeUser,
} from "@/lib/auth/service";
import { ApiError } from "@/lib/api/errors";

let counter = 0;
const uniqueEmail = () => `user-${Date.now()}-${counter++}@test.example`;

describe("auth flow", () => {
  beforeEach(async () => {
    // Clean all tenant data between tests (cascades cover children).
    await db.user.deleteMany({});
  });

  test("register creates user with preference, FREE plan, system labels, and a verification token", async () => {
    const { user, verificationToken } = await registerUser({
      email: uniqueEmail(),
      name: "Test One",
      password: "Password123",
    });

    expect(user.id).toBeTruthy();
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash).toBeTruthy();

    const pref = await db.userPreference.findUnique({ where: { userId: user.id } });
    expect(pref?.retentionDays).toBe(90);
    expect(pref?.defaultTone).toBe("professional");

    const sub = await db.subscription.findUnique({ where: { userId: user.id } });
    expect(sub?.plan).toBe("FREE");

    const labels = await db.conversationLabel.findMany({ where: { userId: user.id } });
    expect(labels.length).toBe(4);
    expect(labels.every((l) => l.isSystem)).toBe(true);

    expect(typeof verificationToken).toBe("string");
    expect(verificationToken.length).toBeGreaterThan(20);
  });

  test("email is lowercased on registration and duplicate registration is rejected", async () => {
    const email = uniqueEmail();
    await registerUser({ email: email.toUpperCase(), password: "Password123" });

    try {
      await registerUser({ email, password: "Password123" });
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(409);
      expect((e as ApiError).code).toBe("EMAIL_IN_USE");
    }
  });

  test("login is blocked until email verification, then works", async () => {
    const email = uniqueEmail();
    const { verificationToken } = await registerUser({
      email,
      password: "Password123",
    });

    const before = await authenticate(email, "Password123");
    expect(before).toBeNull(); // unverified

    await verifyEmail(verificationToken);

    const after = await authenticate(email, "Password123");
    expect(after).not.toBeNull();
    expect(after?.tokenVersion).toBe(0);

    const wrongPw = await authenticate(email, "WrongPass999");
    expect(wrongPw).toBeNull();

    const unknown = await authenticate(`nope-${email}`, "Password123");
    expect(unknown).toBeNull();
  });

  test("verification token cannot be consumed twice", async () => {
    const { verificationToken } = await registerUser({
      email: uniqueEmail(),
      password: "Password123",
    });
    await verifyEmail(verificationToken);
    try {
      await verifyEmail(verificationToken);
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(400);
    }
  });

  test("password reset: unknown email is generic, known email resets and revokes sessions", async () => {
    const email = uniqueEmail();
    const { user, verificationToken } = await registerUser({ email, password: "Password123" });
    await verifyEmail(verificationToken);

    const unknown = await requestPasswordReset(`missing-${email}`);
    expect(unknown.sent).toBe(true);
    expect(unknown.resetToken).toBeUndefined();

    const known = await requestPasswordReset(email);
    expect(known.sent).toBe(true);
    expect(known.resetToken).toBeTruthy();

    await resetPassword(known.resetToken!, "NewPassword456");

    // tokenVersion bumped: the user record now has version 1
    const fresh = await db.user.findUnique({ where: { id: user.id } });
    expect(fresh?.tokenVersion).toBe(1);

    expect(await authenticate(email, "Password123")).toBeNull();
    expect(await authenticate(email, "NewPassword456")).not.toBeNull();
  });

  test("change password requires the current password and bumps tokenVersion", async () => {
    const email = uniqueEmail();
    const { user, verificationToken } = await registerUser({ email, password: "Password123" });
    await verifyEmail(verificationToken);

    try {
      await changePassword(user.id, "WrongPass9", "NewPassword456");
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(400);
    }

    await changePassword(user.id, "Password123", "NewPassword456");
    const fresh = await db.user.findUnique({ where: { id: user.id } });
    expect(fresh?.tokenVersion).toBe(1);
    expect(await authenticate(email, "NewPassword456")).not.toBeNull();
  });

  test("sanitizeUser never exposes secrets", () => {
    const fake = {
      id: "u1",
      email: "a@b.c",
      name: "A",
      passwordHash: "scrypt$1$2$3$salt$hash",
      tokenVersion: 7,
      emailVerifiedAt: new Date(),
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never;
    const out = sanitizeUser(fake);
    expect(JSON.stringify(out)).not.toContain("scrypt");
    expect(JSON.stringify(out)).not.toContain("tokenVersion");
  });

  test("delete account requires correct password and removes all tenant data", async () => {
    const email = uniqueEmail();
    const { user, verificationToken } = await registerUser({ email, password: "Password123" });
    await verifyEmail(verificationToken);

    // Seed tenant data: connected account → conversation → message.
    const account = await db.connectedAccount.create({
      data: {
        userId: user.id,
        platform: "DEMO",
        externalAccountId: "demo-acc-1",
        status: "ACTIVE",
        isDemo: true,
      },
    });
    const conversation = await db.conversation.create({
      data: {
        userId: user.id,
        connectedAccountId: account.id,
        externalConversationId: "conv-1",
        channel: "DEMO",
      },
    });
    const message = await db.message.create({
      data: {
        conversationId: conversation.id,
        userId: user.id,
        direction: "INBOUND",
        senderType: "CUSTOMER",
        status: "RECEIVED",
        body: "Hello!",
      },
    });

    // Wrong password must not delete.
    try {
      await deleteAccount(user.id, "WrongPass9");
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(400);
    }
    expect(await db.user.findUnique({ where: { id: user.id } })).not.toBeNull();

    await deleteAccount(user.id, "Password123");

    expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
    expect(await db.connectedAccount.findUnique({ where: { id: account.id } })).toBeNull();
    expect(await db.conversation.findUnique({ where: { id: conversation.id } })).toBeNull();
    expect(await db.message.findUnique({ where: { id: message.id } })).toBeNull();
    expect(await db.userPreference.findUnique({ where: { userId: user.id } })).toBeNull();
    expect(await authenticate(email, "Password123")).toBeNull();
  });
});
