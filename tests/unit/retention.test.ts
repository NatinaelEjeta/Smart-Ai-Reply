import { beforeEach, describe, expect, test } from "bun:test";
import "../helpers/test-env";
import { db } from "@/lib/db";
import { registerUser } from "@/lib/auth/service";
import { purgeExpiredContent } from "@/lib/retention";

let counter = 0;
const uniqueEmail = () => `ret-${Date.now()}-${counter++}@test.example`;

async function seedMessage(userId: string, conversationId: string, ageDays: number, body: string) {
  return db.message.create({
    data: {
      conversationId,
      userId,
      direction: "INBOUND",
      senderType: "CUSTOMER",
      status: "RECEIVED",
      body,
      createdAt: new Date(Date.now() - ageDays * 24 * 60 * 60 * 1000),
    },
  });
}

describe("message retention (approved answer #7)", () => {
  let userA: { id: string }; // retention 7 days
  let userB: { id: string }; // retention 90 days (default)

  beforeEach(async () => {
    await db.user.deleteMany({});

    const a = await registerUser({ email: uniqueEmail(), password: "Password123" });
    const b = await registerUser({ email: uniqueEmail(), password: "Password123" });
    await db.userPreference.update({ where: { userId: a.user.id }, data: { retentionDays: 7 } });
    userA = { id: a.user.id };
    userB = { id: b.user.id };

    const accA = await db.connectedAccount.create({
      data: { userId: userA.id, platform: "DEMO", externalAccountId: "a-demo", isDemo: true, status: "ACTIVE" },
    });
    const convA = await db.conversation.create({
      data: { userId: userA.id, connectedAccountId: accA.id, externalConversationId: "a-conv", channel: "DEMO" },
    });

    const accB = await db.connectedAccount.create({
      data: { userId: userB.id, platform: "DEMO", externalAccountId: "b-demo", isDemo: true, status: "ACTIVE" },
    });
    const convB = await db.conversation.create({
      data: { userId: userB.id, connectedAccountId: accB.id, externalConversationId: "b-conv", channel: "DEMO" },
    });

    // A (7-day retention): old message (100d) must be purged; recent kept.
    await seedMessage(userA.id, convA.id, 100, "A old message");
    await seedMessage(userA.id, convA.id, 1, "A recent message");

    // B (90-day retention): 80d-old message must be KEPT; 1d kept.
    await seedMessage(userB.id, convB.id, 80, "B old message");
    await seedMessage(userB.id, convB.id, 1, "B recent message");
  });

  test("purge respects each user's retentionDays", async () => {
    const summary = await purgeExpiredContent();
    expect(summary.messagesDeleted).toBe(1); // only A's 100d-old message

    const bodies = (await db.message.findMany()).map((m) => m.body);
    expect(bodies).toContain("A recent message");
    expect(bodies).toContain("B old message");
    expect(bodies).toContain("B recent message");
    expect(bodies).not.toContain("A old message");
  });

  test("purge for a single user does not touch other users", async () => {
    await purgeExpiredContent(userA.id);

    const bodies = (await db.message.findMany()).map((m) => m.body);
    expect(bodies).not.toContain("A old message");
    expect(bodies).toContain("B old message"); // untouched
  });
});
