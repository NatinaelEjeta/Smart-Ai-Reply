// Step 2 — "Create and copy your key". Animated illustration of the AI Studio
// flow (Get API key → Create key → Copy) with a moving arrow; captions describe
// each click in words. Honors prefers-reduced-motion by rendering the static
// variant. Completes only on "I copied my key".

"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiStudioIllustration } from "@/components/settings/ai-provider/ai-studio-illustration";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { WizardMessages } from "@/lib/i18n/wizard-messages";

const STAGE_INTERVAL_MS = 2400;

interface StepCreateKeyProps {
  msg: WizardMessages;
  pending: boolean;
  onConfirm: () => void;
}

export function StepCreateKey({ msg, pending, onConfirm }: StepCreateKeyProps) {
  const s = msg.step2;
  const reducedMotion = useReducedMotion();
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    if (reducedMotion) return; // static rendering — no cycling
    const id = setInterval(() => setActiveStage((stage) => (stage + 1) % 3), STAGE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [reducedMotion]);

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">{s.description}</p>
      <AiStudioIllustration
        reducedMotion={reducedMotion}
        activeStage={activeStage}
        captions={{ stage1: s.stage1Caption, stage2: s.stage2Caption, stage3: s.stage3Caption }}
        ariaLabel={s.ariaLabel}
      />
      <Button onClick={onConfirm} disabled={pending} className="min-h-[44px]">
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {s.confirm}
      </Button>
    </div>
  );
}
