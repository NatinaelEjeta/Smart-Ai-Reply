import { describe, expect, test } from "bun:test";
import "../helpers/test-env";
import {
  registerSchema,
  settingsPatchSchema,
  resetPasswordSchema,
  deleteAccountSchema,
} from "@/lib/validation/schemas";

describe("validation schemas", () => {
  test("register: accepts valid input, rejects weak passwords and bad emails", () => {
    const ok = registerSchema.safeParse({ email: "a@b.co", name: "A", password: "Password123" });
    expect(ok.success).toBe(true);

    const weak = registerSchema.safeParse({ email: "a@b.co", password: "short" });
    expect(weak.success).toBe(false);

    const noNumber = registerSchema.safeParse({ email: "a@b.co", password: "PasswordOnly" });
    expect(noNumber.success).toBe(false);

    const badEmail = registerSchema.safeParse({ email: "not-an-email", password: "Password123" });
    expect(badEmail.success).toBe(false);
  });

  test("settings: retention bounds and enum checks", () => {
    expect(
      settingsPatchSchema.safeParse({ preferences: { retentionDays: 90 } }).success
    ).toBe(true);
    expect(
      settingsPatchSchema.safeParse({ preferences: { retentionDays: 6 } }).success
    ).toBe(false);
    expect(
      settingsPatchSchema.safeParse({ preferences: { retentionDays: 366 } }).success
    ).toBe(false);
    expect(
      settingsPatchSchema.safeParse({ preferences: { defaultTone: "sarcastic" } }).success
    ).toBe(false);
    expect(
      settingsPatchSchema.safeParse({ preferences: { defaultTone: "empathetic" } }).success
    ).toBe(true);
    expect(
      settingsPatchSchema.safeParse({ preferences: { defaultReplyLanguage: "fr" } }).success
    ).toBe(false);
    expect(
      settingsPatchSchema.safeParse({ preferences: { defaultReplyLanguage: "om" } }).success
    ).toBe(true);
  });

  test("reset password requires strong new password", () => {
    expect(
      resetPasswordSchema.safeParse({ token: "1234567890abcdef", password: "Password123" }).success
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ token: "1234567890", password: "NoNumbersHere" }).success
    ).toBe(false);
  });

  test("delete account requires a password string", () => {
    expect(deleteAccountSchema.safeParse({ password: "Password123" }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({}).success).toBe(false);
  });
});
