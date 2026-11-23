// POST /api/auth/verify-email — consume a verification token.

import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api/errors";
import { verifyEmail } from "@/lib/auth/service";
import { verifyEmailSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const { token } = verifyEmailSchema.parse(body);
    await verifyEmail(token);
    return ok({ verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}
