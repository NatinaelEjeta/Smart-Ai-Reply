// POST /api/account/delete — requires password confirmation.
// Deletes the account and ALL tenant data (schema-level cascades): connected
// accounts, tokens, conversations, messages, suggestions, approvals, labels,
// webhook events, usage records, preferences, subscription (approved answer #7).

import { NextRequest } from "next/server";
import { handleApiError, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { deleteAccount } from "@/lib/auth/service";
import { deleteAccountSchema } from "@/lib/validation/schemas";

export const POST = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const { password } = deleteAccountSchema.parse(body);
  await deleteAccount(user.id, password);
  return ok({ deleted: true });
});
