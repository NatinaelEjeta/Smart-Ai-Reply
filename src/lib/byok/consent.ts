// Versioned BYOK consent (client-safe: pure constants, no env access).
//
// The consent text lives in the i18n wizard catalog (src/lib/i18n/wizard-messages.ts)
// so it renders in the user's guide language; the VERSION is the contract the
// server enforces. If the wording ever changes materially, bump this version —
// the wizard then requires re-consent because saved keys carry the version they
// were accepted under.

export const BYOK_CONSENT_VERSION = "byok-gemini-v1-2026-02";

/** Short human label rendered next to the checkbox. */
export const BYOK_CONSENT_LABEL_VERSION = "v1 (2026-02)";
