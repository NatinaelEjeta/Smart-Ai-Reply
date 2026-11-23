// Token vault — AES-256-GCM encryption at rest for platform OAuth/bot tokens.
// Key comes from TOKEN_ENCRYPTION_KEY (32 bytes, base64 or hex).
// keyVersion supports key rotation: re-encrypt rows after adding a new key version.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: number;
}

export class TokenVaultError extends Error {}

function loadKey(version: number): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (!raw) {
    throw new TokenVaultError("TOKEN_ENCRYPTION_KEY is not configured");
  }
  let key: Buffer;
  if (raw.length === 64 && /^[0-9a-fA-F]+$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    key = Buffer.from(raw, "base64");
  }
  if (key.length !== 32) {
    throw new TokenVaultError("TOKEN_ENCRYPTION_KEY must be 32 bytes");
  }
  // MVP: single active key version. Rotation support: decode versioned keys here.
  void version;
  return key;
}

export function encryptSecret(plaintext: string, keyVersion = 1): EncryptedPayload {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", loadKey(keyVersion), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    keyVersion,
  };
}

export function decryptSecret(payload: EncryptedPayload): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    loadKey(payload.keyVersion),
    Buffer.from(payload.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(payload.authTag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "base64")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}
