// GET /api/conversations - the signed-in user's real (non-demo) conversations
// with their recent messages. Every query includes userId, so one user can
// never read another user's data.

import { ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";

export const GET = withAuth(async (_req, { user }) => {
  const rows = await db.conversation.findMany({
    where: { userId: user.id, status: "OPEN", connectedAccount: { isDemo: false } },
    orderBy: { lastMessageAt: "desc" },
    take: 50,
    select: {
      id: true,
      channel: true,
      participantName: true,
      participantExternalId: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      unreadCount: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { id: true, direction: true, body: true, createdAt: true, status: true },
      },
    },
  });

  const conversations = rows.map((r) => ({ ...r, messages: [...r.messages].reverse() }));
  return ok({ conversations });
});