// POST   /api/integrations/telegram  - connect a Telegram bot by token.
// DELETE /api/integrations/telegram  - disconnect one of the user's bots.
//
// The token is verified with Telegram's getMe, then stored encrypted
// (AES-256-GCM). It is never logged and never returned to the browser.
// This only CONNECTS the bot. Receiving messages is a separate step.

import { z } from "zod";
import { ApiError, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto/encryption";

const connectSchema = z.object({ botToken: z.string().trim().min(20).max(200) });
const disconnectSchema = z.object({ accountId: z.string().min(1).max(100) });

// Hint only. The real check is Telegram's getMe.
const TOKEN_HINT = /^\d{5,15}:[A-Za-z0-9_-]{20,100}$/;

interface GetMeResponse {
  ok?: boolean;
  result?: { id: number; is_bot?: boolean; first_name?: string; username?: string };
}

type BotCheck =
  | { ok: true; id: string; username: string | null; name: string | null }
  | { ok: false; reason: "invalid" | "unreachable" };

async function checkBotToken(token: string): Promise<BotCheck> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    // Telegram requires the token in the URL path. Never log this URL.
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (res.status === 401 || res.status === 404) return { ok: false, reason: "invalid" };
    if (!res.ok) return { ok: false, reason: "unreachable" };
    const data = (await res.json()) as GetMeResponse;
    if (!data.ok || !data.result || data.result.is_bot === false) {
      return { ok: false, reason: "invalid" };
    }
    return {
      ok: true,
      id: String(data.result.id),
      username: data.result.username ?? null,
      name: data.result.first_name ?? null,
    };
  } catch (error) {
    console.warn(`[telegram] token check failed: ${error instanceof Error ? error.name : "unknown"}`);
    return { ok: false, reason: "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

export const POST = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const { botToken } = connectSchema.parse(body);

  if (!TOKEN_HINT.test(botToken)) {
    throw new ApiError(
      400,
      "TELEGRAM_TOKEN_FORMAT",
      "That does not look like a Telegram bot token. It looks like 123456789:ABC... and comes from @BotFather."
    );
  }

  const check = await checkBotToken(botToken);
  if (!check.ok) {
    if (check.reason === "invalid") {
      throw new ApiError(400, "TELEGRAM_TOKEN_INVALID", "Telegram rejected this token. Copy it again from @BotFather.");
    }
    throw new ApiError(502, "TELEGRAM_UNREACHABLE", "Could not reach Telegram to check the token. Try again.");
  }

  // One bot can only be polled by one account.
  const takenByOther = await db.connectedAccount.findFirst({
    where: { platform: "TELEGRAM", externalAccountId: check.id, userId: { not: user.id } },
    select: { id: true },
  });
  if (takenByOther) {
    throw new ApiError(409, "TELEGRAM_BOT_IN_USE", "This bot is already connected to another account.");
  }

  const enc = encryptSecret(botToken);
  const account = await db.$transaction(async (tx) => {
    const acc = await tx.connectedAccount.upsert({
      where: {
        userId_platform_externalAccountId: {
          userId: user.id,
          platform: "TELEGRAM",
          externalAccountId: check.id,
        },
      },
      create: {
        userId: user.id,
        platform: "TELEGRAM",
        externalAccountId: check.id,
        externalUsername: check.username,
        displayName: check.name ?? check.username,
        status: "ACTIVE",
        isDemo: false,
      },
      update: {
        externalUsername: check.username,
        displayName: check.name ?? check.username,
        status: "ACTIVE",
      },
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
    await tx.oAuthToken.upsert({
      where: { connectedAccountId: acc.id },
      create: {
        connectedAccountId: acc.id,
        accessTokenCiphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
      },
      update: {
        accessTokenCiphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
        lastRefreshedAt: new Date(),
      },
    });
    return acc;
  });

  console.log(`[telegram] bot connected user=${user.id} bot=${check.username ?? check.id}`);
  return ok({ account }, 201);
});

export const DELETE = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const { accountId } = disconnectSchema.parse(body);

  // Ownership is part of the query: other users' accounts can never match.
  const result = await db.connectedAccount.deleteMany({
    where: { id: accountId, userId: user.id, platform: "TELEGRAM" },
  });
  if (result.count === 0) {
    throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  }
  console.log(`[telegram] bot disconnected user=${user.id}`);
  return ok({ removed: true });
});