// Zod schemas for every phase-1 API surface. All external input is validated here.

import { z } from "zod";
import { TONES, VARIANTS, REPLY_LANGUAGE_CODES } from "@/lib/domain";
import { BYOK_CONSENT_VERSION } from "@/lib/byok/consent";
import { WIZARD_LANGUAGE_CODES } from "@/lib/i18n/wizard-messages";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const emailSchema = z.email("Enter a valid email address").max(320);

export const registerSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(1, "Name is required").max(80).optional(),
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(10).max(200),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(128),
  newPassword: passwordSchema,
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Password is required").max(128),
});

export const settingsPatchSchema = z.object({
  profile: z
    .object({
      name: z.string().trim().min(1, "Name is required").max(80),
    })
    .optional(),
  preferences: z
    .object({
      defaultTone: z.enum(TONES).optional(),
      defaultVariant: z.enum(VARIANTS).optional(),
      defaultReplyLanguage: z.enum(REPLY_LANGUAGE_CODES as [string, ...string[]]).optional(),
      timezone: z.string().trim().min(1).max(64).optional(),
      retentionDays: z.number().int().min(7, "Minimum is 7 days").max(365, "Maximum is 365 days").optional(),
      aiAutoSuggest: z.boolean().optional(),
      // BYOK wizard guide language (en | om | am). General UI chrome stays
      // English (approved answer #6); this extends uiLanguage to the wizard
      // guide text per the BYOK change request.
      uiLanguage: z.enum(WIZARD_LANGUAGE_CODES as [string, ...string[]]).optional(),
    })
    .optional(),
});

// ─── BYOK wizard (Settings > AI Provider) ────────────────────────────────────

/** Completing steps 1-3 is client-confirmed but server-gated; step 4 is not allowed here. */
export const wizardStepSchema = z.object({
  step: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

export const byokSaveSchema = z.object({
  apiKey: z.string().trim().min(10, "Paste your API key").max(200),
  // Must be exactly true — an unticked or absent checkbox is refused.
  consentAccepted: z
    .boolean()
    .refine((v) => v === true, "You must tick the consent checkbox before saving."),
  consentVersion: z
    .string()
    .refine((v) => v === BYOK_CONSENT_VERSION, "Consent text version mismatch — reload the page."),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SettingsPatchInput = z.infer<typeof settingsPatchSchema>;
