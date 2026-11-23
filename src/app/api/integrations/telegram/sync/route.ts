// POST /api/integrations/telegram/sync - pull new messages for the user's
// Telegram bots via getUpdates and store them as conversations/messages.
//
// - Scoped to the signed-in user's own non-demo Telegram accounts.
// - The bot token is decrypted in memory only. It is never logged or returned.
// - Idempotent: the (conversationId, externalMessageId) unique key plus a saved
//   update offset mean re-running a sync never creates duplicates.
// - Message text is untrusted data. It is stored as-is and must be treated as
//   data, never as instructions, when it is later sent to an LLM.

import { Prisma } from "@prisma/client";
import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto/encryption";

interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}
interface TgMessage {
  message_id: number;
  date: number;
  text?: string;
  from?: TgUser;
  chat: { id: number; type: string; first_name?: string; last_name?: string; username?: string };
}
interface TgUpdate {
  update_id: number;
  message?: TgMessage;
}
interface GetUpdatesResponse {
  ok?: boolean;
  result?: TgUpdate[];
}

const MAX_BODY = 4000;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

function readOffset(metadata: unknown): number | undefined {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const v = (metadata as Record<string, unknown>).telegramOffset;
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return undefined;
}

export const POST = withAuth(async (_req, { user }) => {
  const accounts = await db.connectedAccount.findMany({
    where: { userId: user.id, platform: "TELEGRAM", status: "ACTIVE", isDemo: false },
    include: { oauthToken: true },
  });

  let saved = 0;
  let skipped = 0;
  const problems: string[] = [];

  for (const acc of accounts) {
    if (!acc.oauthToken) {
      problems.push("A bot has no stored token. Reconnect it.");
      continue;
    }

    let token: string;
    try {
      token = decryptSecret({
        ciphertext: acc.oauthToken.accessTokenCiphertext,
        iv: acc.oauthToken.iv,
        authTag: acc.oauthToken.authTag,
        keyVersion: acc.oauthToken.keyVersion,
      });
    } catch {
      problems.push("A bot token could not be read. Reconnect it.");
      continue;
    }

    const offset = readOffset(acc.metadata);
    const params = new URLSearchParams({
      limit: "50",
      timeout: "0",
      allowed_updates: JSON.stringify(["message"]),
    });
    if (offset !== undefined) params.set("offset", String(offset));

    let res: Response;
    try {
      // Telegram requires the token in the URL path. Never log this URL.
      res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?${params.toString()}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      problems.push("Could not reach Telegram.");
      continue;
    }

    if (res.status === 401) {
      await db.connectedAccount.update({ where: { id: acc.id }, data: { status: "ERROR" } });
      problems.push("Telegram rejected a bot token. Reconnect it.");
      continue;
    }
    if (res.status === 409) {
      problems.push("This bot has a webhook set, so polling is blocked.");
      continue;
    }
    if (!res.ok) {
      problems.push("Telegram returned an error. Try again.");
      continue;
    }

    const data = (await res.json().catch(() => null)) as GetUpdatesResponse | null;
    const updates = (data?.ok && data.result ? data.result : []).sort(
      (a, b) => a.update_id - b.update_id
    );

    let maxId = -1;
    for (const u of updates) {
      maxId = Math.max(maxId, u.update_id);
      const msg = u.message;
      if (!msg || msg.chat.type !== "private" || !msg.text || msg.from?.is_bot) {
        skipped += 1;
        continue;
      }

      const chatId = String(msg.chat.id);
      const name =
        [msg.chat.first_name, msg.chat.last_name].filter(Boolean).join(" ").trim() ||
        msg.chat.username ||
        chatId;
      const when = new Date(msg.date * 1000);
      const text = msg.text.slice(0, MAX_BODY);

      const convo = await db.conversation.upsert({
        where: {
          connectedAccountId_externalConversationId: {
            connectedAccountId: acc.id,
            externalConversationId: chatId,
          },
        },
        create: {
          userId: user.id,
          connectedAccountId: acc.id,
          externalConversationId: chatId,
          channel: "TELEGRAM",
          participantName: name,
          participantExternalId: msg.from ? String(msg.from.id) : chatId,
        },
        update: {},
        select: { id: true },
      });

      try {
        await db.$transaction([
          db.message.create({
            data: {
              conversationId: convo.id,
              userId: user.id,
              direction: "INBOUND",
              senderType: "CUSTOMER",
              status: "RECEIVED",
              body: text,
              externalMessageId: String(msg.message_id),
              createdAt: when,
            },
          }),
          db.conversation.update({
            where: { id: convo.id },
            data: {
              participantName: name,
              lastMessageAt: when,
              lastMessagePreview: text.slice(0, 140),
              unreadCount: { increment: 1 },
            },
          }),
        ]);
        saved += 1;
      } catch (error) {
        if (isUniqueViolation(error)) {
          skipped += 1;
          continue;
        }
        throw error;
      }
    }

    const prev =
      acc.metadata && typeof acc.metadata === "object" && !Array.isArray(acc.metadata)
        ? (acc.metadata as Record<string, unknown>)
        : {};
    await db.connectedAccount.update({
      where: { id: acc.id },
      data: {
        lastSyncedAt: new Date(),
        ...(maxId >= 0
          ? { metadata: { ...prev, telegramOffset: maxId + 1 } as Prisma.InputJsonObject }
          : {}),
      },
    });
  }

  console.log(`[telegram] sync user=${user.id} accounts=${accounts.length} saved=${saved} skipped=${skipped}`);
  return ok({ accounts: accounts.length, saved, skipped, problems });
});