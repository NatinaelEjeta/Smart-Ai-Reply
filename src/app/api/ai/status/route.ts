// GET /api/ai/status — AI provider status for the settings card + AI surfaces.
// Auth-scoped; returns counts and model ids only, never key values.

import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { getAiStatus } from "@/lib/llm/gateway";

export const GET = withAuth(async (_req, { user }) => {
  const [real, demo] = await Promise.all([
    db.connectedAccount.count({ where: { userId: user.id, isDemo: false } }),
    db.connectedAccount.count({ where: { userId: user.id, isDemo: true } }),
  ]);
  const status = await getAiStatus(user.id, { real, demo });
  return ok(status);
});
