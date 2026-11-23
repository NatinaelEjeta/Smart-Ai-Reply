// Step 3 — "Paste your key". Password input with show/hide toggle and a
// pulsing arrow on first view (static under reduced motion). The format check
// here is a HINT ONLY (icon + text, never color alone); the authoritative
// validation is the server-side test call in step 4. The raw key lives in
// React state only — never localStorage, never sent anywhere except the save
// endpoint.

"use client";

import { useState } from "react";
import { CheckCircle2, CircleAlert, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PulsingArrow } from "@/components/settings/ai-provider/pulsing-arrow";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { looksLikeGeminiKey } from "@/lib/byok/key-format";
import type { WizardMessages } from "@/lib/i18n/wizard-messages";

interface StepPasteKeyProps {
  msg: WizardMessages;
  value: string;
  onChange: (value: string) => void;
  pending: boolean;
  onConfirm: () => void;
}

export function StepPasteKey({ msg, value, onChange, pending, onConfirm }: StepPasteKeyProps) {
  const s = msg.step3;
  const reducedMotion = useReducedMotion();
  const [show, setShow] = useState(false);
  const [interacted, setInteracted] = useState(false);

  const trimmed = value.trim();
  const hintState: "empty" | "ok" | "bad" =
    trimmed.length === 0 ? "empty" : looksLikeGeminiKey(trimmed) ? "ok" : "bad";
  const hintId = "byok-key-hint";

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">{s.description}</p>

      <div className="relative space-y-2 pt-10">
        {!(interacted || trimmed.length > 0) && (
          <PulsingArrow
            reducedMotion={reducedMotion}
            label={s.arrowAria}
            className="absolute left-6 top-0"
          />
        )}
        <Label htmlFor="byok-api-key">{s.label}</Label>
        <div className="relative">
          <Input
            id="byok-api-key"
            type={show ? "text" : "password"}
            value={value}
            autoComplete="off"
            spellCheck={false}
            placeholder={s.placeholder}
            aria-describedby={hintId}
            onChange={(e) => {
              setInteracted(true);
              onChange(e.target.value);
            }}
            onFocus={() => setInteracted(true)}
            className={`min-h-[44px] pr-24 ${
              hintState === "ok"
                ? "border-emerald-600 focus-visible:ring-emerald-600"
                : hintState === "bad"
                  ? "border-amber-600 focus-visible:ring-amber-600"
                  : ""
            }`}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? s.hide : s.show}
            aria-pressed={show}
            className="absolute right-2 top-1/2 inline-flex min-h-[36px] -translate-y-1/2 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            {show ? s.hide : s.show}
          </button>
        </div>
        <p
          id={hintId}
          className={`flex items-start gap-1.5 text-xs ${
            hintState === "ok"
              ? "text-emerald-700 dark:text-emerald-400"
              : hintState === "bad"
                ? "text-amber-700 dark:text-amber-400"
                : "text-muted-foreground"
          }`}
          aria-live="polite"
        >
          {hintState === "ok" && <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
          {hintState === "bad" && <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
          <span>
            {hintState === "empty" ? s.hintEmpty : hintState === "ok" ? s.hintOk : s.hintBad}{" "}
            <span className="text-muted-foreground/80">{s.hintOnly}</span>
          </span>
        </p>
      </div>

      <div className="flex flex-col items-start gap-1.5">
        <Button onClick={onConfirm} disabled={pending || trimmed.length === 0} className="min-h-[44px]">
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {s.confirm}
        </Button>
        {trimmed.length === 0 && <p className="text-xs text-muted-foreground">{s.confirmNeedKey}</p>}
      </div>
    </div>
  );
}
