import { afterEach, describe, expect, test } from "bun:test";
import "../helpers/test-env";
import { encryptSecret, decryptSecret, TokenVaultError } from "@/lib/crypto/encryption";
import { generateToken, hashToken } from "@/lib/crypto/tokens";

describe("token vault (AES-256-GCM)", () => {
  test("roundtrip", () => {
    const secret = "EAAG-super-secret-oauth-token-1234567890";
    const payload = encryptSecret(secret);
    expect(payload.ciphertext).not.toContain(secret);
    expect(payload.keyVersion).toBe(1);
    expect(decryptSecret(payload)).toBe(secret);
  });

  test("ciphertext and IV differ across encryptions", () => {
    const a = encryptSecret("same-plaintext");
    const b = encryptSecret("same-plaintext");
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(a.iv).not.toBe(b.iv);
  });

  test("tampered ciphertext or auth tag fails authentication", () => {
    const payload = encryptSecret("sensitive-token");
    const flipped = {
      ...payload,
      ciphertext: payload.ciphertext.slice(0, -4) + "AAAA",
    };
    expect(() => decryptSecret(flipped)).toThrow();
    const badTag = { ...payload, authTag: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" };
    expect(() => decryptSecret(badTag)).toThrow();
  });

  test("missing key throws a TokenVaultError (fail loud, never store plaintext)", () => {
    const original = process.env.TOKEN_ENCRYPTION_KEY;
    delete process.env.TOKEN_ENCRYPTION_KEY;
    try {
      expect(() => encryptSecret("x")).toThrow(TokenVaultError);
    } finally {
      process.env.TOKEN_ENCRYPTION_KEY = original;
    }
  });
});

describe("one-time tokens", () => {
  test("generateToken is random base64url", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{40,}$/);
  });

  test("hashToken is deterministic and does not reveal the token", () => {
    const t = "some-plain-token";
    expect(hashToken(t)).toBe(hashToken(t));
    expect(hashToken(t)).not.toContain(t);
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });
});
