// POST /api/auth/forgot-password — issue a password reset token.
// Response is generic; the token is exposed in the response ONLY in dev mail
// mode (no real mail server), never when MAIL_DRIVER=resend.

import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api/errors";
import { requestPasswordReset } from "@/lib/auth/service";
import { isDevMail } from "@/lib/mail";
import { forgotPasswordSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const { email } = forgotPasswordSchema.parse(body);
    const result = await requestPasswordReset(email);
    return ok({
      sent: true,
      ...(isDevMail() && result.resetToken ? { devResetToken: result.resetToken } : {}),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
