// POST /api/ai/ping — end-to-end AI availability probe.
//
// Runs a tiny request through the exact same gate chain as every other AI
// feature (config → caps → data-mode/terms → provider fallback chain → usage
// record). Its purpose is to make failure states VISIBLE: the UI calls this and
// renders the machine-readable error code as an explicit "AI busy — try again"
// state instead of failing silently. Carries no customer data (isDemo: true).

import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/guard";
import { runAiRequest } from "@/lib/llm/gateway";
import { LlmError } from "@/lib/llm/types";

const HTTP_STATUS_BY_CODE: Record<string, number> = {
  AI_NOT_CONFIGURED: 503,
  AI_CAP_USER: 429,
  AI_CAP_GLOBAL: 429,
  AI_DATA_MODE_BLOCKED: 403,
  AI_TERMS_REQUIRED: 403,
  AI_ALL_PROVIDERS_FAILED: 503,
  AI_PROVIDER_ERROR: 502,
};

export const POST = withAuth(async (_req, { user }) => {
  try {
    const result = await runAiRequest(
      user.id,
      {
        purpose: "AI_TRANSLATE",
        messages: [{ role: "user", content: "Reply with the single word: pong" }],
        maxOutputTokens: 256,
      },
      { isDemo: true }
    );
    return NextResponse.json(
      {
        data: {
          ok: true,
          text: result.text,
          provider: result.provider,
          model: result.model,
          keyIndex: result.keyIndex,
          latencyMs: result.latencyMs,
          fallbackAttempts: result.fallbackAttempts,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof LlmError) {
      const status = HTTP_STATUS_BY_CODE[error.code] ?? 503;
      return NextResponse.json(
        { error: { code: error.code, message: error.message, details: error.details } },
        { status }
      );
    }
    throw error; // handleApiError-style 500 via withAuth
  }
});
