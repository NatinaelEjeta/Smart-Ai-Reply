// Gemini key format hint (client-safe). Google now issues keys starting with
// "AQ." and is phasing out "AIza", so the prefix is NOT checked. The real
// validation is the test request in gemini-key-check.ts.
export const GEMINI_KEY_PATTERN = /^\S{20,300}$/;

export function looksLikeGeminiKey(value: string): boolean {
  return GEMINI_KEY_PATTERN.test(value.trim());
}