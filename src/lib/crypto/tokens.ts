// One-time tokens (email verification, password reset).
// Plaintext tokens are returned once and never stored; only SHA-256 hashes hit the DB.

import { createHash, randomBytes } from "node:crypto";

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
