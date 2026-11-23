// GET /api/integrations — connected platform accounts for the session user only.
// Phase 1: read-only surface (used by dashboard + tenant-isolation tests).
// Connect/disconnect flows arrive with the adapter phases (Telegram first).

import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";

export const GET = withAuth(async (_req, { user }) => {
  const accounts = await db.connectedAccount.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      platform: true,
      displayName: true,
      externalUsername: true,
      status: true,
      isDemo: true,
      createdAt: true,
    },
  });
  return ok({ accounts });
});
