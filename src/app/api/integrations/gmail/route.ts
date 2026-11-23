// POST   /api/integrations/gmail  - returns the Google sign-in URL (OAuth, offline access).
//         Body: { clientId, clientSecret } typed in the Connect dialog (falls back to .env).
// DELETE /api/integrations/gmail  - disconnect a Gmail account (revokes the token at Google, best effort).
//
// Only the permissions needed are requested: read mail and send mail.
// Nothing is sent without an explicit approval in the inbox.

import { z } from "zod";
import { ApiError, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto/encryption";
import {
  GMAIL_SCOPES,
  packState,
  readSecret,
  redirectUriFor,
  resolveCreds,
} from "@/lib/gmail/client";

const startSchema = z.object({
  clientId: z.string().trim().min(10).max(250).optional(),
  clientSecret: z.string().trim().min(10).max(250).optional(),
});
const disconnectSchema = z.object({ accountId: z.string().min(1).max(100) });

export const POST = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => ({}));
  const input = startSchema.parse(body ?? {});

  if (Boolean(input.clientId) !== Boolean(input.clientSecret)) {
    throw new ApiError(400, "GMAIL_CREDS_INCOMPLETE", "Enter both the Client ID and the Client secret.");
  }
  if (input.clientId && !input.clientId.endsWith(".apps.googleusercontent.com")) {
    throw new ApiError(
      400,
      "GMAIL_CLIENT_ID_FORMAT",
      "That does not look like a Google Client ID. It ends with .apps.googleusercontent.com."
    );
  }

  const creds =
    input.clientId && input.clientSecret
      ? { clientId: input.clientId, clientSecret: input.clientSecret }
      : null;
  const { clientId } = resolveCreds(creds);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUriFor(req),
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state: packState(user.id, creds),
  });
  return ok({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

export const DELETE = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const { accountId } = disconnectSchema.parse(body);

  const acc = await db.connectedAccount.findFirst({
    where: { id: accountId, userId: user.id, platform: "GMAIL" },
    include: { oauthToken: true },
  });
  if (!acc) throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Account not found.");

  if (acc.oauthToken) {
    try {
      const { refresh } = readSecret(
        decryptSecret({
          ciphertext: acc.oauthToken.accessTokenCiphertext,
          iv: acc.oauthToken.iv,
          authTag: acc.oauthToken.authTag,
          keyVersion: acc.oauthToken.keyVersion,
        })
      );
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: refresh }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      // Best effort only. The local token is deleted below either way.
    }
  }

  await db.connectedAccount.deleteMany({ where: { id: acc.id, userId: user.id } });
  console.log(`[gmail] disconnected user=${user.id}`);
  return ok({ removed: true });
});