// POST /api/settings/ai-provider/byok — Save & test (wizard step 4).
//
// Order of gates (all server-side):
//   1. zod body validation (incl. consentAccepted === true + consentVersion match)
//   2. wizard steps 1-3 complete
//   3. key format sanity
//   4. ONE minimal Google test request with the user's key
//   5. only on success: encrypt (AES-256-GCM) + persist + complete step 4
//
// Fail-closed: any failure persists nothing — the green tick appears only when
// the test succeeded. DELETE removes the stored key (steps 3-4 reset, consent
// cleared; steps 1-2 persist). The key is never logged and never returned.

import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { byokSaveSchema } from "@/lib/validation/schemas";
import { removeByokKey, saveByokKey } from "@/lib/byok/service";

export const POST = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const input = byokSaveSchema.parse(body);
  return ok(await saveByokKey(user.id, input));
});

export const DELETE = withAuth(async (_req, { user }) => {
  return ok(await removeByokKey(user.id));
});
