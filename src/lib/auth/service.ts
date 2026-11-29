// Auth service — the single implementation of account lifecycle logic.
// Route handlers stay thin; all rules live here (and are unit/integration tested).

import { db } from "@/lib/db";
import { errors } from "@/lib/api/errors";
import { hashPassword, verifyPassword } from "@/lib/crypto/password";
import { generateToken, hashToken } from "@/lib/crypto/tokens";
import { getMailer } from "@/lib/mail";
import type { User } from "@prisma/client";

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1h

const SYSTEM_LABELS = ["Needs reply", "Billing", "VIP", "Resolved"];
const SYSTEM_LABEL_COLORS = ["amber", "violet", "emerald", "zinc"];

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function issueToken(
  userId: string,
  purpose: "EMAIL_VERIFY" | "PASSWORD_RESET",
  ttlMs: number
): Promise<string> {
  const token = generateToken();
  await db.verificationToken.create({
    data: {
      userId,
      purpose,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + ttlMs),
    },
  });
  return token;
}

async function consumeToken(
  purpose: "EMAIL_VERIFY" | "PASSWORD_RESET",
  token: string
): Promise<string> {
  const record = await db.verificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!record || record.purpose !== purpose || record.consumedAt || record.expiresAt < new Date()) {
    throw errors.badRequest("This link is invalid or has expired. Please request a new one.");
  }
  await db.verificationToken.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });
  return record.userId;
}

/** Client-safe projection of a user (never includes passwordHash or tokenVersion). */
export function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    emailVerified: Boolean(user.emailVerifiedAt),
    createdAt: user.createdAt,
  };
}

// ─── Registration + verification ─────────────────────────────────────────────

export interface RegisterResult {
  user: User;
  /** Plaintext verification token. Callers expose it ONLY in dev mail mode. */
  verificationToken: string;
}

export async function registerUser(input: {
  email: string;
  name?: string;
  password: string;
}): Promise<RegisterResult> {
  const email = input.email.toLowerCase();
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    // Soft-deleted accounts are not re-registrable in Phase 1 (documented gap).
    throw errors.conflict("EMAIL_IN_USE", "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);
  const user = await db.user.create({
    data: {
      email,
      name: input.name ?? null,
      passwordHash,
      preference: { create: {} },
      subscription: { create: { plan: "FREE", status: "ACTIVE" } },
      conversationLabels: {
        create: SYSTEM_LABELS.map((name, i) => ({
          name,
          color: SYSTEM_LABEL_COLORS[i],
          sortOrder: i,
          isSystem: true,
        })),
      },
    },
  });

  if (process.env.NODE_ENV === "production" && !process.env.RESEND_API_KEY) {
    // No mail service is configured, so there is no way to send a verification
    // email. Mark the account verified so registration can still work.
    const verified = await db.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });
    return { user: verified, verificationToken: "" };
  }

  const verificationToken = await issueToken(user.id, "EMAIL_VERIFY", EMAIL_VERIFY_TTL_MS);
  try {
    await getMailer().sendVerificationEmail(user.email, verificationToken);
  } catch {
    // Do not leave an unverified account behind when the email could not be sent.
    await db.user.delete({ where: { id: user.id } }).catch(() => null);
    console.error("[register] verification email failed; account rolled back");
    throw errors.badRequest("We could not send the verification email. Please try again later.");
  }
  return { user, verificationToken };
}

export async function verifyEmail(token: string): Promise<void> {
  const userId = await consumeToken("EMAIL_VERIFY", token);
  await db.user.update({
    where: { id: userId },
    data: { emailVerifiedAt: new Date() },
  });
}

// ─── Password reset ──────────────────────────────────────────────────────────

export interface PasswordResetRequestResult {
  sent: boolean;
  /** Plaintext reset token for dev mail mode. Callers expose it ONLY then. */
  resetToken?: string;
}

/** Always returns a generic result; never reveals whether the email exists in production mail mode. */
export async function requestPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!user || user.deletedAt || !user.passwordHash) {
    return { sent: true };
  }
  const resetToken = await issueToken(user.id, "PASSWORD_RESET", PASSWORD_RESET_TTL_MS);
  await getMailer().sendPasswordResetEmail(user.email, resetToken);
  return { sent: true, resetToken };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const userId = await consumeToken("PASSWORD_RESET", token);
  const passwordHash = await hashPassword(newPassword);
  await db.user.update({
    where: { id: userId },
    data: { passwordHash, tokenVersion: { increment: 1 } }, // revoke existing sessions
  });
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) throw errors.unauthorized();
  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) throw errors.badRequest("Current password is incorrect.");
  const passwordHash = await hashPassword(newPassword);
  await db.user.update({
    where: { id: userId },
    data: { passwordHash, tokenVersion: { increment: 1 } }, // revoke other sessions
  });
}

// ─── Sign-in (used by the Auth.js Credentials provider) ──────────────────────

export async function authenticate(
  email: string,
  password: string
): Promise<Pick<User, "id" | "email" | "name" | "tokenVersion"> | null> {
  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!user || user.deletedAt || !user.passwordHash) return null;
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return null;
  // Login is blocked until the email address is verified.
  if (!user.emailVerifiedAt) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    tokenVersion: user.tokenVersion,
  };
}

// ─── Account deletion (approved answer #7: content removed on account removal) ──

export async function deleteAccount(userId: string, password: string): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) throw errors.notFound("Account not found.");
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) throw errors.badRequest("Password is incorrect.");

  // All tenant data cascades from the User row (schema-level onDelete: Cascade):
  // preferences, subscription, usage records, tokens, connected accounts,
  // conversations, messages, suggestions, approvals, labels, webhook events.
  await db.user.delete({ where: { id: userId } });
  console.log(`[auth] account deleted user=${userId} email-hash=${hashToken(user.email).slice(0, 12)}`);
}
