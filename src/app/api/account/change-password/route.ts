// POST /api/account/change-password — requires current password; revokes other sessions.

import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { changePassword } from "@/lib/auth/service";
import { changePasswordSchema } from "@/lib/validation/schemas";

export const POST = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const { currentPassword, newPassword } = changePasswordSchema.parse(body);
  await changePassword(user.id, currentPassword, newPassword);
  return ok({ changed: true });
});
