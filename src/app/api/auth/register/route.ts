// POST /api/auth/register — create an account, issue email verification.
// Dev mail mode (MAIL_DRIVER=console) additionally returns the one-time
// verification token so the flow is testable without a mail server.

import { NextRequest } from "next/server";
import { errors, handleApiError, ok } from "@/lib/api/errors";
import { registerUser, sanitizeUser } from "@/lib/auth/service";
import { isDevMail } from "@/lib/mail";
import { registerSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const input = registerSchema.parse(body);

    const { user, verificationToken } = await registerUser(input);

    return ok(
      {
        user: sanitizeUser(user),
        ...(isDevMail() ? { devVerificationToken: verificationToken } : {}),
      },
      201
    );
  } catch (error) {
    // Map Prisma unique violation to a friendly conflict (race-safe).
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return handleApiError(errors.conflict("EMAIL_IN_USE", "An account with this email already exists."));
    }
    return handleApiError(error);
  }
}
