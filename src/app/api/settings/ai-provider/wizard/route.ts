// POST /api/settings/ai-provider/wizard — complete a wizard step (1-3).
//
// Server-side gating guarantees a step can never be marked complete unless its
// condition was actually met AND all earlier steps are complete (the client's
// confirm buttons are a convenience, not the authority). Step 4 is rejected
// here — it completes ONLY through the byok save endpoint after Google's test
// call succeeds.

import { withAuth } from "@/lib/api/guard";
import { wizardStepSchema } from "@/lib/validation/schemas";
import { completeWizardStep } from "@/lib/byok/service";

export const POST = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const { step } = wizardStepSchema.parse(body);
  return Response.json({ data: await completeWizardStep(user.id, step) });
});
