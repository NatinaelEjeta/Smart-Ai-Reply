// Reads and decrypts the user's own Gemini key (BYOK). Server-side only.
// The plaintext key is returned to the caller in memory and must never be
// logged, cached, or put into error details.

import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto/encryption";
import { LlmError } from "@/lib/llm/types";

export async function getUserGeminiKey(userId: string): Promise<string | null> {
  const row = await db.aiProviderSettings.findUnique({ where: { userId } });
  if (
    !row ||
    !row.apiKeyCiphertext ||
    !row.apiKeyIv ||
    !row.apiKeyAuthTag ||
    !row.keyValidatedAt ||
    !row.consentAcceptedAt
  ) {
    return null;
  }
  try {
    return decryptSecret({
      ciphertext: row.apiKeyCiphertext,
      iv: row.apiKeyIv,
      authTag: row.apiKeyAuthTag,
      keyVersion: row.apiKeyKeyVersion,
    });
  } catch {
    // Do not silently fall back to the operator key when the user's own key
    // cannot be read.
    throw new LlmError(
      "AI_NOT_CONFIGURED",
      "Your saved Gemini key could not be read. Please remove it and add it again."
    );
  }
}