// GET /api/settings/ai-provider — BYOK wizard state (change request).
// Returns wizard progress + connection status + client config (AI Studio URL,
// consent version). The raw key NEVER appears here — keyLast4 at most.

import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { getAiProviderSettings } from "@/lib/byok/service";

export const GET = withAuth(async (_req, { user }) => {
  return ok(await getAiProviderSettings(user.id));
});
