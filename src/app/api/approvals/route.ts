// POST /api/approvals - the ONLY place a real outbound message is created/sent.
// Body: { conversationId, suggestionId?, body }
// Channels: TELEGRAM (Bot API sendMessage) and GMAIL (Gmail API, sent as a threaded reply).
// 1. Saves Message(PENDING_APPROVAL) + MessageApproval together (human decision on record).
// 2. Sends through the platform's official API.
// 3. Marks the message SENT, or FAILED with a reason. Tokens never leave memory.

import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError, errors, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto/encryption";
import {
  buildRawReply,
  getAccessToken,
  gmailFetch,
  header,
  parseAddress,
  type GmailMsg,
} from "@/lib/gmail/client";

const bodySchema = z.object({
  conversationId: z.string().min(1),
  suggestionId: z.string().min(1).optional(),
  body: z.string().trim().min(1, "Message is empty").max(4000, "Message is too long"),
});

interface TgSendResponse {
  ok?: boolean;
  error_code?: number;
  description?: string;
  result?: { message_id: number };
}

export const POST = withAuth(async (req, { user }) => {
  const json = await req.json().catch(() => {
    throw errors.badRequest("Invalid JSON");
  });
  const input = bodySchema.parse(json);

  const convo = await db.conversation.findFirst({
    where: {
      id: input.conversationId,
      userId: user.id,
      status: "OPEN",
      channel: { in: ["TELEGRAM", "GMAIL"] },
      connectedAccount: { isDemo: false },
    },
    include: { connectedAccount: { include: { oauthToken: true } } },
  });
  if (!convo) throw errors.notFound("Conversation not found");

  const account = convo.connectedAccount;
  if (account.platform !== convo.channel) throw errors.notFound("Conversation not found");

  const oauth = account.oauthToken;
  if (account.status !== "ACTIVE" || !oauth) {
    throw errors.conflict("ACCOUNT_NOT_ACTIVE", "This account is not active. Reconnect it first.");
  }

  let suggestion: { id: string; messageId: string; body: string } | null = null;
  if (input.suggestionId) {
    suggestion = await db.replySuggestion.findFirst({
      where: { id: input.suggestionId, userId: user.id, conversationId: convo.id },
      select: { id: true, messageId: true, body: true },
    });
    if (!suggestion) throw errors.notFound("Suggestion not found");
  }

  const finalBody = input.body;
  const action = suggestion && suggestion.body === finalBody ? "APPROVED" : "EDITED_APPROVED";

  // Approval record is created together with the message: no outbound message without one.
  const message = await db.message.create({
    data: {
      conversationId: convo.id,
      userId: user.id,
      direction: "OUTBOUND",
      senderType: "USER",
      status: "PENDING_APPROVAL",
      body: finalBody,
      approval: {
        create: {
          userId: user.id,
          suggestionId: suggestion?.id ?? null,
          action,
          finalBody,
          ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
          userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
        },
      },
    },
    select: { id: true },
  });

  const fail = async (reason: string, userMessage: string, status = 502): Promise<never> => {
    await db.message.update({
      where: { id: message.id },
      data: { status: "FAILED", errorReason: reason.slice(0, 200) },
    });
    throw new ApiError(status, "SEND_FAILED", userMessage, { messageId: message.id });
  };

  const sendTelegram = async (): Promise<string> => {
    let token: string;
    try {
      token = decryptSecret({
        ciphertext: oauth.accessTokenCiphertext,
        iv: oauth.iv,
        authTag: oauth.authTag,
        keyVersion: oauth.keyVersion,
      });
    } catch {
      return fail("token unreadable", "The bot token could not be read. Reconnect the bot.");
    }

    let res: Response;
    try {
      // Telegram needs the token in the URL path. Never log this URL.
      res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: convo.externalConversationId, text: finalBody }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      return fail("network error", "Could not reach Telegram. Try again.");
    }

    const data = (await res.json().catch(() => null)) as TgSendResponse | null;
    if (!res.ok || !data?.ok || !data.result) {
      if (res.status === 401) {
        await db.connectedAccount.update({ where: { id: account.id }, data: { status: "ERROR" } });
        return fail("telegram 401", "Telegram rejected the bot token. Reconnect the bot.");
      }
      if (res.status === 403) {
        return fail(
          data?.description ?? "telegram 403",
          "Telegram refused: this customer blocked the bot or has not started it."
        );
      }
      return fail(data?.description ?? `telegram ${res.status}`, "Telegram could not send the message.");
    }
    return String(data.result.message_id);
  };

  const sendGmail = async (): Promise<string> => {
    try {
      const accessToken = await getAccessToken(account);
      const thread = await gmailFetch<{ messages?: GmailMsg[] }>(
        accessToken,
        `/threads/${encodeURIComponent(convo.externalConversationId)}?format=metadata` +
          "&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Reply-To" +
          "&metadataHeaders=Message-ID&metadataHeaders=References"
      );
      const msgs = thread.messages ?? [];
      const self = account.externalAccountId.toLowerCase();
      const last =
        [...msgs].reverse().find((m) => parseAddress(header(m.payload, "From") ?? "")?.email !== self) ??
        msgs[msgs.length - 1];
      if (!last) throw new ApiError(404, "GMAIL_THREAD_NOT_FOUND", "This email thread was not found in Gmail.");

      const to =
        parseAddress(header(last.payload, "Reply-To") ?? header(last.payload, "From") ?? "") ??
        (convo.participantExternalId ? parseAddress(convo.participantExternalId) : null);
      if (!to) throw new ApiError(400, "GMAIL_NO_RECIPIENT", "Could not find who to reply to in this email.");

      const subject = header(last.payload, "Subject") ?? "(no subject)";
      const messageId = header(last.payload, "Message-ID");
      const references = [header(last.payload, "References"), messageId].filter(Boolean).join(" ");

      const raw = buildRawReply({
        to: to.email,
        subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`,
        body: finalBody,
        inReplyTo: messageId,
        references: references || null,
      });
      const sent = await gmailFetch<{ id: string }>(accessToken, "/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw, threadId: convo.externalConversationId }),
      });
      return sent.id;
    } catch (error) {
      if (error instanceof ApiError) return fail(error.code, error.message, error.status);
      return fail("gmail error", "Gmail could not send the message.");
    }
  };

  const externalId = convo.channel === "GMAIL" ? await sendGmail() : await sendTelegram();

  const now = new Date();
  const ops: Prisma.PrismaPromise<unknown>[] = [
    db.message.update({
      where: { id: message.id },
      data: { status: "SENT", externalMessageId: externalId, sentAt: now },
    }),
    db.conversation.update({
      where: { id: convo.id },
      data: { lastMessageAt: now, lastMessagePreview: finalBody.slice(0, 140), unreadCount: 0 },
    }),
    db.usageRecord.create({ data: { userId: user.id, kind: "OUTBOUND_MESSAGE" } }),
  ];
  if (suggestion) {
    ops.push(
      db.replySuggestion.updateMany({
        where: { messageId: suggestion.messageId, userId: user.id, status: "NEW" },
        data: { status: "DISMISSED" },
      }),
      db.replySuggestion.update({ where: { id: suggestion.id }, data: { status: "USED" } })
    );
  }
  await db.$transaction(ops);

  return ok({ messageId: message.id, status: "SENT", action });
});