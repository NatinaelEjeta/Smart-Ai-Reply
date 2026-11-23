// POST /api/auth/reset-password — consume reset token, set new password,
// invalidate existing sessions (tokenVersion bump).

import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api/errors";
import { resetPassword } from "@/lib/auth/service";
import { resetPasswordSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const { token, password } = resetPasswordSchema.parse(body);
    await resetPassword(token, password);
    return ok({ reset: true });
  } catch (error) {
    return handleApiError(error);
  }
}
