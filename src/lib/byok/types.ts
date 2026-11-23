// BYOK wizard payload + error contract (client-safe shapes).
//
// SECURITY INVARIANT: no payload in this file may ever carry the raw API key.
// The server returns keyLast4 (display) only; the ciphertext never leaves the DB row.

export type WizardStep = 1 | 2 | 3 | 4;

export interface AiProviderConfigPublic {
  /** Google AI Studio API-key page, from server config (never hardcoded client-side). */
  aiStudioUrl: string;
  consentVersion: string;
  consentLabelVersion: string;
}

export interface WizardStatePublic {
  completedSteps: WizardStep[];
  /** First incomplete step; null once all four are done. */
  currentStep: WizardStep | null;
  complete: boolean;
}

export interface ByokStatePublic {
  provider: string;
  connected: boolean;
  keyLast4: string | null;
  keyValidatedAt: string | null;
  consentVersion: string | null;
  consentAcceptedAt: string | null;
}

export interface AiProviderSettingsResponse {
  config: AiProviderConfigPublic;
  wizard: WizardStatePublic;
  byok: ByokStatePublic;
}

export type ByokErrorCode =
  | "BYOK_CONSENT_REQUIRED" // checkbox unticked or wrong consent version
  | "BYOK_STEPS_INCOMPLETE" // earlier wizard steps not completed server-side
  | "BYOK_INVALID_FORMAT" // failed the server-side sanity format check
  | "BYOK_KEY_INVALID" // Google rejected the key (400/403)
  | "BYOK_KEY_QUOTA" // Google returned 429 (quota/billing on the user's project)
  | "BYOK_NETWORK" // could not reach Google to test the key
  | "BYOK_PROVIDER_ERROR" // Google 5xx during the test call
  | "BYOK_NOT_CONFIGURED"; // remove/replace requested without an existing key

export type KeyCheckErrorCode = Extract<
  ByokErrorCode,
  "BYOK_KEY_INVALID" | "BYOK_KEY_QUOTA" | "BYOK_NETWORK" | "BYOK_PROVIDER_ERROR"
>;

export interface KeyCheckResult {
  ok: boolean;
  error?: KeyCheckErrorCode;
  /** Google model count from the minimal probe (display only, optional). */
  modelCount?: number;
}
