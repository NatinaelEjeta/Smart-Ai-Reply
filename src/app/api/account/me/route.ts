// GET /api/account/me — current user + preferences + plan. Single source for the shell.

import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { sanitizeUser } from "@/lib/auth/service";

export const GET = withAuth(async (_req, { user }) => {
  const [preference, subscription] = await Promise.all([
    db.userPreference.findUnique({ where: { userId: user.id } }),
    db.subscription.findUnique({ where: { userId: user.id } }),
  ]);
  return ok({
    user: sanitizeUser(user),
    preference,
    plan: subscription?.plan ?? "FREE",
  });
});
