// Step 1 — "Open Google AI Studio". The URL comes from server config via the
// settings API (never hardcoded); the link opens in a new tab safely. The step
// completes ONLY when the user confirms they are signed in — the server
// re-validates ordering.

"use client";

import { ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WizardMessages } from "@/lib/i18n/wizard-messages";

interface StepSignInProps {
  msg: WizardMessages;
  aiStudioUrl: string;
  pending: boolean;
  onConfirm: () => void;
}

export function StepSignIn({ msg, aiStudioUrl, pending, onConfirm }: StepSignInProps) {
  const s = msg.step1;
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">{s.description}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button asChild className="min-h-[44px] sm:w-auto">
          <a href={aiStudioUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden />
            {s.open}
          </a>
        </Button>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ExternalLink className="size-3" aria-hidden /> {s.newTab}
        </span>
      </div>
      <Button onClick={onConfirm} disabled={pending} className="min-h-[44px]">
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {s.confirm}
      </Button>
    </div>
  );
}
