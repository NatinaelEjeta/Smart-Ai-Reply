// POST /api/conversations/read - mark one of the user's conversations as read.
// Ownership is part of the query, so another user's id matches nothing.

import { z } from "zod";
import { ApiError, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";

const schema = z.object({ conversationId: z.string().min(1).max(100) });

export const POST = withAuth(async (req, { user }) => {
  const body = await req.json().catch(() => null);
  const { conversationId } = schema.parse(body);

  const result = await db.conversation.updateMany({
    where: { id: conversationId, userId: user.id },
    data: { unreadCount: 0 },
  });
  if (result.count === 0) {
    throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
  }
  return ok({ read: true });
});