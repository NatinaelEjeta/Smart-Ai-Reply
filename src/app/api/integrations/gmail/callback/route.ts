// GET /api/integrations/gmail/callback - Google redirects here after sign-in.
// Verifies the signed state, exchanges the code, checks both permissions were
// granted, then stores the refresh token encrypted. Always redirects back to
// the app with ?gmail=<status>. Tokens are never logged or returned.

import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto/encryption";
import {
  GMAIL_SCOPES,
  gmailFetch,
  packSecret,
  redirectUriFor,
  resolveCreds,
  unpackState,
} from "@/lib/gmail/client";

export const GET = withAuth(async (req, { user }) => {
  const url = new URL(req.url);
  const back = (status: string) => NextResponse.redirect(new URL(`/?gmail=${status}`, url));

  try {
    if (url.searchParams.get("error")) return back("denied");
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const st = code && state ? unpackState(state, user.id) : null;
    if (!code || !st) return back("invalid");

    const { clientId, clientSecret } = resolveCreds(st.creds);
    const redirectUri = redirectUriFor(req);
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const tokens = (await tokenRes.json().catch(() => null)) as
      | { access_token?: string; refresh_token?: string; scope?: string; error?: string }
      | null;
    if (tokens?.error === "invalid_client") return back("client");
    if (!tokenRes.ok || !tokens?.access_token) return back("error");
    if (!tokens.refresh_token) return back("no_refresh");

    const granted = (tokens.scope ?? "").split(" ");
    if (!GMAIL_SCOPES.every((s) => granted.includes(s))) return back("scope");

    const profile = await gmailFetch<{ emailAddress?: string }>(tokens.access_token, "/profile");
    const email = profile.emailAddress?.toLowerCase();
    if (!email) return back("error");

    const takenByOther = await db.connectedAccount.findFirst({
      where: { platform: "GMAIL", externalAccountId: email, userId: { not: user.id } },
      select: { id: true },
    });
    if (takenByOther) return back("in_use");

    const enc = encryptSecret(packSecret(tokens.refresh_token, st.creds));
    await db.$transaction(async (tx) => {
      const acc = await tx.connectedAccount.upsert({
        where: {
          userId_platform_externalAccountId: {
            userId: user.id,
            platform: "GMAIL",
            externalAccountId: email,
          },
        },
        create: {
          userId: user.id,
          platform: "GMAIL",
          externalAccountId: email,
          externalUsername: email,
          displayName: email,
          status: "ACTIVE",
          isDemo: false,
        },
        update: { status: "ACTIVE", displayName: email, externalUsername: email },
        select: { id: true },
      });
      await tx.oAuthToken.upsert({
        where: { connectedAccountId: acc.id },
        create: {
          connectedAccountId: acc.id,
          // For Gmail this column holds the REFRESH token (access tokens are short-lived).
          accessTokenCiphertext: enc.ciphertext,
          iv: enc.iv,
          authTag: enc.authTag,
          keyVersion: enc.keyVersion,
          scope: granted.join(" "),
        },
        update: {
          accessTokenCiphertext: enc.ciphertext,
          iv: enc.iv,
          authTag: enc.authTag,
          keyVersion: enc.keyVersion,
          scope: granted.join(" "),
          lastRefreshedAt: new Date(),
        },
      });
    });

    console.log(`[gmail] connected user=${user.id}`);
    return back("connected");
  } catch (error) {
    console.error(
      "[gmail] connect failed:",
      error instanceof ApiError ? error.code : error instanceof Error ? error.name : "unknown"
    );
    return back("error");
  }
});