// POST /api/integrations/gmail/sync - pull new inbox emails for the user's
// connected Gmail accounts and store them as conversations (one per Gmail thread).
//
// - Scoped to the signed-in user's own non-demo Gmail accounts.
// - Skips newsletters, promotions, automated senders and the user's own mail.
// - Idempotent: (conversationId, externalMessageId) is unique, and already-seen
//   or skipped message ids are not fetched again.
// - Email text is untrusted data. It is stored as-is and only ever passed to
//   the LLM as quoted data, never as instructions.

import { Prisma } from "@prisma/client";
import { ApiError, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import {
  extractText,
  getAccessToken,
  gmailFetch,
  header,
  isAutomated,
  parseAddress,
  type GmailMsg,
} from "@/lib/gmail/client";

const MAX_BODY = 4000;
const QUERY =
  "in:inbox newer_than:30d -category:promotions -category:social -category:updates -category:forums";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

function readSkipped(metadata: unknown): string[] {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const v = (metadata as Record<string, unknown>).gmailSkipped;
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  }
  return [];
}

export const POST = withAuth(async (_req, { user }) => {
  const accounts = await db.connectedAccount.findMany({
    where: { userId: user.id, platform: "GMAIL", status: "ACTIVE", isDemo: false },
    include: { oauthToken: true },
  });

  let saved = 0;
  let skipped = 0;
  const problems: string[] = [];

  for (const acc of accounts) {
    try {
      const token = await getAccessToken(acc);
      const list = await gmailFetch<{ messages?: Array<{ id: string }> }>(
        token,
        `/messages?${new URLSearchParams({ q: QUERY, maxResults: "25" }).toString()}`
      );
      const ids = (list.messages ?? []).map((m) => m.id);
      const skippedBefore = readSkipped(acc.metadata);

      const stored = ids.length
        ? await db.message.findMany({
            where: {
              userId: user.id,
              conversation: { connectedAccountId: acc.id },
              externalMessageId: { in: ids },
            },
            select: { externalMessageId: true },
          })
        : [];
      const storedSet = new Set(stored.map((m) => m.externalMessageId));
      const fresh = ids.filter((id) => !storedSet.has(id) && !skippedBefore.includes(id));

      const fetched = (
        await Promise.all(
          fresh.map((id) => gmailFetch<GmailMsg>(token, `/messages/${id}?format=full`).catch(() => null))
        )
      )
        .filter((m): m is GmailMsg => m !== null)
        .sort((a, b) => Number(a.internalDate ?? 0) - Number(b.internalDate ?? 0));

      const self = acc.externalAccountId.toLowerCase();
      const skippedNow: string[] = [];

      for (const m of fetched) {
        const labels = m.labelIds ?? [];
        const from = parseAddress(header(m.payload, "From") ?? "");
        const subject = (header(m.payload, "Subject") ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
        const text = extractText(m.payload) || (m.snippet ?? "");

        if (
          !labels.includes("INBOX") ||
          labels.includes("SENT") ||
          labels.includes("DRAFT") ||
          !from ||
          from.email === self ||
          (process.env.GMAIL_INCLUDE_AUTOMATED !== "true" && isAutomated(m)) ||
          (!text.trim() && !subject)
        ) {
          console.log("[gmail] skipped", JSON.stringify({ inbox: labels.includes("INBOX"), sent: labels.includes("SENT"), draft: labels.includes("DRAFT"), noFrom: !from, self: from?.email === self, automated: isAutomated(m), empty: !text.trim() && !subject }));
          console.log("[gmail] skipped", JSON.stringify({ inbox: labels.includes("INBOX"), sent: labels.includes("SENT"), draft: labels.includes("DRAFT"), noFrom: !from, self: from?.email === self, automated: isAutomated(m), empty: !text.trim() && !subject }));
          skippedNow.push(m.id);
          skipped += 1;
          continue;
        }

        const body = ((subject ? `Subject: ${subject}\n\n` : "") + text).slice(0, MAX_BODY);
        const when = new Date(Number(m.internalDate) || Date.now());
        const name = from.name ?? from.email;

        const convo = await db.conversation.upsert({
          where: {
            connectedAccountId_externalConversationId: {
              connectedAccountId: acc.id,
              externalConversationId: m.threadId,
            },
          },
          create: {
            userId: user.id,
            connectedAccountId: acc.id,
            externalConversationId: m.threadId,
            channel: "GMAIL",
            participantName: name,
            participantExternalId: from.email,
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
                body,
                externalMessageId: m.id,
                createdAt: when,
              },
            }),
            db.conversation.update({
              where: { id: convo.id },
              data: {
                participantName: name,
                lastMessageAt: when,
                lastMessagePreview: (subject || text).slice(0, 140),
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
          ...(skippedNow.length > 0
            ? {
                metadata: {
                  ...prev,
                  gmailSkipped: [...skippedBefore, ...skippedNow].slice(-200),
                } as Prisma.InputJsonObject,
              }
            : {}),
        },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        problems.push(error.message);
      } else {
        console.error("[gmail] sync failed:", error instanceof Error ? error.name : "unknown");
        problems.push("Gmail sync failed. Try again.");
      }
    }
  }

  console.log(`[gmail] sync user=${user.id} accounts=${accounts.length} saved=${saved} skipped=${skipped}`);
  return ok({ accounts: accounts.length, saved, skipped, problems });
});