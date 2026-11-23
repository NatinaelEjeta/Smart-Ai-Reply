// GET/PATCH /api/settings — read and update profile + preferences.
// Scoped strictly to the session user (tested in tenant-isolation suite).

import { NextRequest } from "next/server";
import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { sanitizeUser } from "@/lib/auth/service";
import { settingsPatchSchema } from "@/lib/validation/schemas";

async function loadSettings(userId: string) {
  const [preference, subscription] = await Promise.all([
    db.userPreference.findUnique({ where: { userId } }),
    db.subscription.findUnique({ where: { userId } }),
  ]);
  return { preference, plan: subscription?.plan ?? "FREE" };
}

export const GET = withAuth(async (_req, { user }) => {
  const userRow = await db.user.findUnique({ where: { id: user.id } });
  const { preference, plan } = await loadSettings(user.id);
  return ok({
    user: userRow ? sanitizeUser(userRow) : sanitizeUser(user),
    preference,
    plan,
  });
});

export const PATCH = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const patch = settingsPatchSchema.parse(body);

  if (patch.profile) {
    await db.user.update({
      where: { id: user.id },
      data: { name: patch.profile.name },
    });
  }

  if (patch.preferences) {
    await db.userPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...patch.preferences },
      update: patch.preferences,
    });
  }

  const [userRow, { preference, plan }] = await Promise.all([
    db.user.findUnique({ where: { id: user.id } }),
    loadSettings(user.id),
  ]);

  return ok({
    user: userRow ? sanitizeUser(userRow) : sanitizeUser(user),
    preference,
    plan,
  });
});
