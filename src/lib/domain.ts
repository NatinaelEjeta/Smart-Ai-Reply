// Domain constants — single source of truth for enum-like values.
// SQLite has no native Prisma enums; these String columns are validated here
// and by zod schemas (src/lib/validation/schemas.ts).

export const TONES = [
  "professional",
  "friendly",
  "concise",
  "empathetic",
  "formal",
  "enthusiastic",
  "direct",
  "apologetic",
  "romantic",
] as const;
export type Tone = (typeof TONES)[number];

export const VARIANTS = ["PROFESSIONAL", "FRIENDLY", "SHORT"] as const;
export type Variant = (typeof VARIANTS)[number];

// Extensible reply-language config (approved: replies/translation only, UI chrome stays English).
export interface ReplyLanguage {
  code: string;
  name: string;
  nativeName: string;
  lowResource: boolean; // outputs below a confidence threshold get a low-confidence badge
}

export const REPLY_LANGUAGES: ReplyLanguage[] = [
  { code: "en", name: "English", nativeName: "English", lowResource: false },
  { code: "om", name: "Afaan Oromo", nativeName: "Afaan Oromoo", lowResource: true },
  { code: "am", name: "Amharic", nativeName: "አማርኛ", lowResource: true },
];

export const REPLY_LANGUAGE_CODES = REPLY_LANGUAGES.map((l) => l.code);

export const PLATFORMS = ["TELEGRAM", "INSTAGRAM", "FACEBOOK", "WHATSAPP", "DEMO"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLANS = ["FREE", "STARTER", "PRO", "BUSINESS"] as const;
export type Plan = (typeof PLANS)[number];

export const CONNECTED_ACCOUNT_STATUSES = [
  "PENDING",
  "ACTIVE",
  "EXPIRED",
  "REVOKED",
  "ERROR",
  "DISABLED",
] as const;

export const MESSAGE_STATUSES = [
  "RECEIVED",
  "PENDING_APPROVAL",
  "QUEUED",
  "SENT",
  "DELIVERED",
  "READ",
  "FAILED",
  "CANCELED",
  "REJECTED",
] as const;

export const USAGE_KINDS = [
  "AI_SUGGESTION",
  "AI_TRANSLATE",
  "AI_GRAMMAR",
  "AI_ADJUST",
  "AI_COMPOSE", // change request A/B: AI-assisted compose (email adapter)
  "OUTBOUND_MESSAGE",
  "WEBHOOK_EVENT",
] as const;

// Phase roadmap per platform — surfaced in the UI so nothing is marked "working" while mocked.
export const PLATFORM_PHASE: Record<Exclude<Platform, "DEMO">, string> = {
  TELEGRAM: "Phase 4",
  INSTAGRAM: "Phase 5",
  FACEBOOK: "Phase 6",
  WHATSAPP: "Phase 7",
};
