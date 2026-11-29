// BYOK wizard service — ALL wizard state changes live here (route handlers stay thin).
//
// Invariants enforced server-side (the UI can never mark a step complete by
// forging a request):
//   - Steps complete strictly in order: step N requires steps 1..N-1 done.
//   - Step 4 is NEVER completed directly. It flips only inside saveByokKey()
//     after Google's one-shot key test succeeds ("green tick ONLY if the test
//     succeeds").
//   - A key is stored ONLY on a successful test call (fail-closed): a failed
//     validation leaves zero state behind — no key, no consent, no step change.
//   - The raw key exists in exactly two places: the incoming request body and
//     the AES-256-GCM ciphertext columns. It is never logged, never returned,
//     and never persisted anywhere else. Responses carry keyLast4 only.

import { db } from "@/lib/db";
import { ApiError } from "@/lib/api/errors";
import { encryptSecret, type EncryptedPayload } from "@/lib/crypto/encryption";
import { BYOK_CONSENT_VERSION, BYOK_CONSENT_LABEL_VERSION } from "./consent";
import { looksLikeGeminiKey } from "./key-format";
import { validateGeminiKey } from "./gemini-key-check";
import { readAiStudioUrl, readKeyCheckTimeoutMs } from "./config";
import type {
  AiProviderSettingsResponse,
  ByokErrorCode,
  WizardStep,
} from "./types";
import type { AiProviderSettings } from "@prisma/client";

const STEP_ORDER: WizardStep[] = [1, 2, 3, 4];

function toPayload(
  row: AiProviderSettings | null,
  aiStudioUrl: string
): AiProviderSettingsResponse {
  const done = new Set<WizardStep>();
  if (row) {
    if (row.step1Done) done.add(1);
    if (row.step2Done) done.add(2);
    if (row.step3Done) done.add(3);
    if (row.step4Done) done.add(4);
  }
  const completedSteps = STEP_ORDER.filter((s) => done.has(s));
  const currentStep = (STEP_ORDER.find((s) => !done.has(s)) ?? null) as WizardStep | null;

  return {
    config: {
      aiStudioUrl,
      consentVersion: BYOK_CONSENT_VERSION,
      consentLabelVersion: BYOK_CONSENT_LABEL_VERSION,
    },
    wizard: {
      completedSteps,
      currentStep,
      complete: completedSteps.length === STEP_ORDER.length,
    },
    byok: {
      provider: row?.provider ?? "gemini",
      connected: Boolean(row?.apiKeyCiphertext && row.keyValidatedAt),
      keyLast4: row?.apiKeyLast4 ?? null,
      keyValidatedAt: row?.keyValidatedAt?.toISOString() ?? null,
      consentVersion: row?.consentVersion ?? null,
      consentAcceptedAt: row?.consentAcceptedAt?.toISOString() ?? null,
    },
  };
}

export async function getAiProviderSettings(userId: string): Promise<AiProviderSettingsResponse> {
  const [row, aiStudioUrl] = await Promise.all([
    db.aiProviderSettings.findUnique({ where: { userId } }),
    Promise.resolve(readAiStudioUrl()),
  ]);
  return toPayload(row, aiStudioUrl);
}

/**
 * Completes a wizard step. Steps 1-3 only — step 4 belongs to saveByokKey().
 * Idempotent: re-confirming an already-complete step is a no-op success.
 */
export async function completeWizardStep(
  userId: string,
  step: WizardStep
): Promise<AiProviderSettingsResponse> {
  if (step === 4) {
    throw new ApiError(
      400,
      "BYOK_STEP4_NOT_COMPLETABLE",
      "Step 4 completes only after the key test succeeds via the save endpoint."
    );
  }

  const existing = await db.aiProviderSettings.findUnique({ where: { userId } });
  const done = new Set<WizardStep>();
  if (existing) {
    if (existing.step1Done) done.add(1);
    if (existing.step2Done) done.add(2);
    if (existing.step3Done) done.add(3);
    if (existing.step4Done) done.add(4);
  }

  if (!done.has(step)) {
    // Strict ordering: every earlier step must already be complete.
    for (const prior of STEP_ORDER.slice(0, step - 1)) {
      if (!done.has(prior)) {
        throw new ApiError(
          409,
          "BYOK_STEPS_INCOMPLETE",
          `Complete step ${prior} before step ${step}.`
        );
      }
    }
  }

  await db.aiProviderSettings.upsert({
    where: { userId },
    create: {
      userId,
      wizardStartedAt: new Date(),
      ...(step === 1 ? { step1Done: true } : {}),
      ...(step === 2 ? { step2Done: true } : {}),
      ...(step === 3 ? { step3Done: true } : {}),
    },
    update: {
      wizardStartedAt: existing?.wizardStartedAt ?? new Date(),
      ...(step === 1 ? { step1Done: true } : {}),
      ...(step === 2 ? { step2Done: true } : {}),
      ...(step === 3 ? { step3Done: true } : {}),
    },
  });

  return getAiProviderSettings(userId);
}

export interface SaveByokInput {
  apiKey: string;
  consentAccepted: boolean;
  consentVersion: string;
}

const HTTP_STATUS_BY_KEY_ERROR: Record<ByokErrorCode, number> = {
  BYOK_KEY_INVALID: 400,
  BYOK_KEY_QUOTA: 429,
  BYOK_NETWORK: 502,
  BYOK_PROVIDER_ERROR: 502,
  BYOK_INVALID_FORMAT: 400,
  BYOK_CONSENT_REQUIRED: 400,
  BYOK_STEPS_INCOMPLETE: 409,
  BYOK_NOT_CONFIGURED: 404,
};

function keyCheckError(code: ByokErrorCode): ApiError {
  return new ApiError(
    HTTP_STATUS_BY_KEY_ERROR[code],
    code,
    keyCheckMessage(code)
  );
}

/**
 * Save & test. The green tick happens ONLY when Google's test call succeeds.
 * On any failure nothing is persisted (fail-closed).
 */
export async function saveByokKey(
  userId: string,
  input: SaveByokInput
): Promise<AiProviderSettingsResponse> {
  // 1. Consent gate — unticked checkbox or a stale/mismatched version is refused.
  if (input.consentAccepted !== true || input.consentVersion !== BYOK_CONSENT_VERSION) {
    throw new ApiError(
      400,
      "BYOK_CONSENT_REQUIRED",
      "You must tick the consent checkbox (current version) before the key can be saved."
    );
  }

  // 2. Wizard gate — steps 1-3 must be complete server-side.
  const existing = await db.aiProviderSettings.findUnique({ where: { userId } });
  if (!existing || !existing.step1Done || !existing.step2Done || !existing.step3Done) {
    throw new ApiError(
      409,
      "BYOK_STEPS_INCOMPLETE",
      "Complete steps 1-3 of the wizard before saving the key."
    );
  }

  // 3. Server-side sanity format check (the client hint is advisory only).
  const apiKey = input.apiKey.trim();
  if (!looksLikeGeminiKey(apiKey)) {
    throw new ApiError(
      400,
      "BYOK_INVALID_FORMAT",
      "That doesn't look like a Google API key — keys usually start with \"AQ.\" or \"AIza\"."
    );
  }

  // 4. One minimal test request against Google with the user's key.
  const check = await validateGeminiKey(apiKey, { timeoutMs: readKeyCheckTimeoutMs() });
  if (!check.ok) {
    const code = check.error ?? "BYOK_PROVIDER_ERROR";
    console.warn(`[byok] save rejected user=${userId} reason=${code}`);
    throw keyCheckError(code);
  }

  // 5. Success → encrypt and persist. Plaintext never leaves this block except
  //    into the vault; logs carry userId + last4 only.
  const encrypted: EncryptedPayload = encryptSecret(apiKey);
  const now = new Date();
  await db.aiProviderSettings.upsert({
    where: { userId },
    create: {
      userId,
      wizardStartedAt: now,
      provider: "gemini",
      apiKeyCiphertext: encrypted.ciphertext,
      apiKeyIv: encrypted.iv,
      apiKeyAuthTag: encrypted.authTag,
      apiKeyKeyVersion: encrypted.keyVersion,
      apiKeyLast4: apiKey.slice(-4),
      keyValidatedAt: now,
      consentVersion: input.consentVersion,
      consentAcceptedAt: now,
      step1Done: true,
      step2Done: true,
      step3Done: true,
      step4Done: true,
      wizardCompletedAt: now,
    },
    update: {
      provider: "gemini",
      apiKeyCiphertext: encrypted.ciphertext,
      apiKeyIv: encrypted.iv,
      apiKeyAuthTag: encrypted.authTag,
      apiKeyKeyVersion: encrypted.keyVersion,
      apiKeyLast4: apiKey.slice(-4),
      keyValidatedAt: now,
      consentVersion: input.consentVersion,
      consentAcceptedAt: now,
      step1Done: true,
      step2Done: true,
      step3Done: true,
      step4Done: true,
      wizardCompletedAt: now,
    },
  });

  console.log(`[byok] key saved user=${userId} last4=${apiKey.slice(-4)}`);
  return getAiProviderSettings(userId);
}

function keyCheckMessage(code: ByokErrorCode): string {
  switch (code) {
    case "BYOK_KEY_INVALID":
      return "Google rejected this key (invalid, disabled, or restricted). Double-check you copied the whole key.";
    case "BYOK_KEY_QUOTA":
      return "Your Google project is out of quota for this key right now. Check quotas/billing in Google AI Studio, then try again.";
    case "BYOK_NETWORK":
      return "Could not reach Google to test the key. Check your connection and try again.";
    default:
      return "Google had a temporary problem (server error). Please try again.";
  }
}

/**
 * Removes the stored key. Steps 3-4 reset (the "key pasted and verified"
 * conditions no longer hold); steps 1-2 persist. The consent record is cleared
 * together with the key — re-adding a key requires fresh consent.
 */
export async function removeByokKey(userId: string): Promise<AiProviderSettingsResponse> {
  const existing = await db.aiProviderSettings.findUnique({ where: { userId } });
  if (!existing || !existing.apiKeyCiphertext) {
    throw new ApiError(404, "BYOK_NOT_CONFIGURED", "No BYOK key is currently stored.");
  }

  await db.aiProviderSettings.update({
    where: { userId },
    data: {
      apiKeyCiphertext: null,
      apiKeyIv: null,
      apiKeyAuthTag: null,
      apiKeyKeyVersion: 1,
      apiKeyLast4: null,
      keyValidatedAt: null,
      consentVersion: null,
      consentAcceptedAt: null,
      step3Done: false,
      step4Done: false,
      wizardCompletedAt: null,
    },
  });

  console.log(`[byok] key removed user=${userId}`);
  return getAiProviderSettings(userId);
}
