import { describe, expect, test } from "bun:test";
import "../helpers/test-env";
import { hashPassword, verifyPassword } from "@/lib/crypto/password";

describe("password hashing (scrypt)", () => {
  test("hash and verify roundtrip", async () => {
    const hash = await hashPassword("Password123");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("Password123", hash)).toBe(true);
  });

  test("wrong password fails", async () => {
    const hash = await hashPassword("Password123");
    expect(await verifyPassword("WrongPass9", hash)).toBe(false);
  });

  test("unique salts: two hashes of the same password differ", async () => {
    const a = await hashPassword("Password123");
    const b = await hashPassword("Password123");
    expect(a).not.toBe(b);
    expect(await verifyPassword("Password123", a)).toBe(true);
    expect(await verifyPassword("Password123", b)).toBe(true);
  });

  test("malformed stored hash is rejected safely", async () => {
    expect(await verifyPassword("Password123", "")).toBe(false);
    expect(await verifyPassword("Password123", null)).toBe(false);
    expect(await verifyPassword("Password123", "bcrypt$garbage")).toBe(false);
    expect(await verifyPassword("Password123", "scrypt$1$1$1$zz$zz")).toBe(false);
  });
});
