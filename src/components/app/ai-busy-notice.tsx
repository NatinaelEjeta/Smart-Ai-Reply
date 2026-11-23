// AiBusyNotice — the explicit "AI busy / unavailable" state (change request A).
// Reused by every AI surface so rate limits, outages, and gating are never
// silent failures. Maps machine-readable block reasons to human copy.

"use client";

import { Clock, Landmark, Loader2, ShieldAlert, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AiBlockReason } from "@/hooks/use-ai-status";

function reasonCopy(reason: AiBlockReason, resetsAt?: string): {
  title: string;
  description: string;
  icon: typeof Clock;
} {
  const reset = resetsAt
    ? new Date(resetsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : undefined;
  switch (reason) {
    case "AI_CAP_USER":
      return {
        title: "AI is busy — daily limit reached",
        description: reset
          ? `You have used all of your AI requests for today. They reset at ${reset} (UTC midnight).`
          : "You have used all of your AI requests for today. They reset at UTC midnight.",
        icon: Clock,
      };
    case "AI_CAP_GLOBAL":
      return {
        title: "AI is busy — workspace limit reached",
        description: reset
          ? `The workspace has used its shared AI requests for today. Try again after ${reset} (UTC midnight).`
          : "The workspace has used its shared AI requests for today. Try again after UTC midnight.",
        icon: Clock,
      };
    case "AI_DATA_MODE_BLOCKED":
      return {
        title: "AI is paused for real accounts",
        description:
          "The workspace runs in demo data mode (AI_DATA_MODE=demo). Real connected accounts are blocked until the operator switches to real mode.",
        icon: ShieldAlert,
      };
    case "AI_TERMS_REQUIRED":
      return {
        title: "Operator confirmation required",
        description:
          "Sending customer content to the AI provider is blocked until the operator explicitly confirms the provider's data terms (AI_PROVIDER_TERMS_CONFIRMED=true).",
        icon: ShieldAlert,
      };
    case "AI_NOT_CONFIGURED":
      return {
        title: "AI is not configured",
        description:
          "No AI provider is active. The operator must set LLM_PROVIDER=gemini and GEMINI_API_KEYS.",
        icon: Wrench,
      };
    case "AI_ALL_PROVIDERS_FAILED":
      return {
        title: "AI is busy — try again shortly",
        description:
          "All AI models and keys failed (rate limits or outage). ReplyMate backed off and gave up safely; nothing was sent.",
        icon: Clock,
      };
    default:
      return {
        title: "AI is temporarily unavailable",
        description: "The AI provider returned an unexpected error. Please try again.",
        icon: Clock,
      };
  }
}

export function AiBusyNotice({
  reasons,
  resetsAt,
  onRetry,
  retrying,
}: {
  reasons: AiBlockReason[];
  resetsAt?: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  const primary = reasons[0] ?? "AI_PROVIDER_ERROR";
  const copy = reasonCopy(primary, resetsAt);
  const extra = reasons.length > 1 ? reasons.slice(1).join(", ").replaceAll("AI_", "") : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-md border border-amber-500/50 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-950/40 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <copy.icon className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{copy.title}</p>
          <p className="mt-0.5 text-sm text-amber-800/90 dark:text-amber-300/90">
            {copy.description}
          </p>
          {extra && (
            <p className="mt-1 text-xs text-amber-700/80 dark:text-amber-400/80">
              Also: {extra}
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={retrying}
          className="min-h-[44px] shrink-0 border-amber-600/50 text-amber-900 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/40"
        >
          {retrying ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Try again
        </Button>
      )}
    </div>
  );
}

/** Warning for real connected accounts while the provider is gated. */
export function RealAccountsGateWarning({ reasons }: { reasons: AiBlockReason[] }) {
  const gated = reasons.some(
    (r) => r === "AI_DATA_MODE_BLOCKED" || r === "AI_TERMS_REQUIRED" || r === "AI_NOT_CONFIGURED"
  );
  if (!gated) return null;
  const copy = reasonCopy(reasons[0]);
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-md border border-orange-500/50 bg-orange-50 p-4 dark:border-orange-500/40 dark:bg-orange-950/40"
    >
      <Landmark className="mt-0.5 size-5 shrink-0 text-orange-600 dark:text-orange-400" aria-hidden />
      <div>
        <p className="text-sm font-semibold text-orange-900 dark:text-orange-200">
          {copy.title}
        </p>
        <p className="mt-0.5 text-sm text-orange-800/90 dark:text-orange-300/90">
          {copy.description}
        </p>
      </div>
    </div>
  );
}
