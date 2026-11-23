// Message content retention (approved answer #7): 90 days default, configurable
// per user via UserPreference.retentionDays. Messages older than the cutoff are
// purged; suggestions/approvals cascade with their message.
// Scheduled execution arrives with the queue worker (Phase 2/3); the service and
// its tests land now so the policy is enforced from day one when data exists.

import { db } from "@/lib/db";

export interface PurgeSummary {
  usersScanned: number;
  messagesDeleted: number;
}

export async function purgeExpiredContent(userId?: string): Promise<PurgeSummary> {
  const users = await db.user.findMany({
    where: { deletedAt: null, ...(userId ? { id: userId } : {}) },
    select: {
      id: true,
      preference: { select: { retentionDays: true } },
    },
  });

  let messagesDeleted = 0;
  for (const user of users) {
    const days = user.preference?.retentionDays ?? 90;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const result = await db.message.deleteMany({
      where: { userId: user.id, createdAt: { lt: cutoff } },
    });
    messagesDeleted += result.count;
  }

  return { usersScanned: users.length, messagesDeleted };
}
