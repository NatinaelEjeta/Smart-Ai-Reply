// Server-side BYOK configuration. Values come from env — components receive
// them via the settings API response and never hardcode URLs (change request).

const DEFAULT_AI_STUDIO_URL = "https://aistudio.google.com/apikey";

/** Google AI Studio page where users create/copy API keys (opened in a new tab). */
export function readAiStudioUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.AI_STUDIO_API_KEYS_URL ?? DEFAULT_AI_STUDIO_URL).trim();
  // Only https URLs are accepted; a misconfigured value falls back to the default.
  return raw.startsWith("https://") ? raw : DEFAULT_AI_STUDIO_URL;
}

const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com";

/** Generative Language API base (overridable for tests). */
export function readGeminiApiBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.GEMINI_API_BASE_URL ?? DEFAULT_GEMINI_BASE_URL).trim();
  return raw.startsWith("https://") ? raw.replace(/\/+$/, "") : DEFAULT_GEMINI_BASE_URL;
}

/** Timeout for the single validation request (kept short — it is a setup step). */
export function readKeyCheckTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.BYOK_KEY_CHECK_TIMEOUT_MS);
  return Number.isFinite(n) && n >= 1000 ? n : 10_000;
}
