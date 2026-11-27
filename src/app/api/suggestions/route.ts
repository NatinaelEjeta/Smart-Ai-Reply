// POST /api/suggestions - generate 3 reply drafts for a REAL conversation.
// Body: { conversationId, regenerate?, language? }
// Goes through runAiRequest (caps, BYOK key, error codes). Nothing is sent here.

import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError, errors, ok } from "@/lib/api/errors";
import { withAuth } from "@/lib/api/guard";
import { db } from "@/lib/db";
import { REPLY_LANGUAGES, TONES } from "@/lib/domain";
import { runAiRequest } from "@/lib/llm/gateway";
import {
  buildSuggestionMessages,
  findUnverifiedNumbers,
  parseSuggestions,
} from "@/lib/llm/prompt-builder";
import { LlmError } from "@/lib/llm/types";

const bodySchema = z.object({
  conversationId: z.string().min(1),
  regenerate: z.boolean().optional(),
  language: z.string().optional(),
  tone: z.enum(TONES).optional(),
});

const SELECT = {
  id: true,
  variant: true,
  tone: true,
  language: true,
  body: true,
  lowConfidence: true,
  flags: true,
} as const;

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
      connectedAccount: { isDemo: false },
    },
    select: {
      id: true,
      channel: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 12,
        select: { id: true, direction: true, body: true },
      },
    },
  });
  if (!convo) throw errors.notFound("Conversation not found");

  const thread = [...convo.messages].reverse();
  const lastInbound = [...thread].reverse().find((m) => m.direction === "INBOUND");
  if (!lastInbound) throw errors.badRequest("There is no customer message to reply to yet.");

  if (!input.regenerate) {
    const existing = await db.replySuggestion.findMany({
      where: { messageId: lastInbound.id, userId: user.id, status: "NEW" },
      orderBy: { createdAt: "asc" },
      select: SELECT,
    });
    if (existing.length >= 3) return ok({ messageId: lastInbound.id, suggestions: existing });
  }

  const pref = await db.userPreference.findUnique({ where: { userId: user.id } });
  const wanted = input.language ?? pref?.defaultReplyLanguage ?? "en";
  const lang = REPLY_LANGUAGES.find((l) => l.code === wanted) ?? REPLY_LANGUAGES[0];
  const tone = input.tone ?? pref?.defaultTone ?? "professional";

  let result;
  try {
    result = await runAiRequest(
      user.id,
      {
        purpose: "AI_SUGGESTION",
        messages: buildSuggestionMessages(
          thread.map((m) => ({ direction: m.direction as "INBOUND" | "OUTBOUND", body: m.body })),
          lang.code,
          tone,
          convo.channel
        ),
        maxOutputTokens: 2048,
        temperature: 0.5,
      },
      { isDemo: false }
    );
  } catch (error) {
    if (error instanceof LlmError) {
      const status = error.code === "AI_CAP_USER" || error.code === "AI_CAP_GLOBAL" ? 429 : 503;
      throw new ApiError(status, error.code, error.message);
    }
    throw error;
  }

  let parsed;
  try {
    parsed = parseSuggestions(result.text);
  } catch (error) {
    if (error instanceof LlmError) throw new ApiError(503, error.code, error.message);
    throw error;
  }

  const context = thread.map((m) => m.body).join("\n");
  const drafts = [
    { variant: "PROFESSIONAL", tone: "professional", body: parsed.professional },
    { variant: "FRIENDLY", tone: "friendly", body: parsed.friendly },
    { variant: "SHORT", tone: "concise", body: parsed.short },
  ];

  const created = await db.$transaction([
    db.replySuggestion.updateMany({
      where: { messageId: lastInbound.id, userId: user.id, status: "NEW" },
      data: { status: "EXPIRED" },
    }),
    ...drafts.map((d) =>
      db.replySuggestion.create({
        data: {
          messageId: lastInbound.id,
          conversationId: convo.id,
          userId: user.id,
          variant: d.variant,
          tone: d.tone,
          language: lang.code,
          body: d.body,
          lowConfidence: lang.lowResource,
          flags: {
            needsInfo: parsed.needsInfo,
            unverifiedNumbers: findUnverifiedNumbers(d.body, context),
          } as Prisma.InputJsonObject,
          provider: result.provider,
          model: result.model,
          latencyMs: result.latencyMs,
        },
        select: SELECT,
      })
    ),
  ]);

  return ok({ messageId: lastInbound.id, suggestions: created.slice(1) });
});