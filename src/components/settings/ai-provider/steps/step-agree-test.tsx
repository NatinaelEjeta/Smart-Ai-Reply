// Step 4 — "Agree and test". Versioned consent checkbox (starts UNTICKED) +
// Save. The backend performs the one minimal Google test request; the green
// tick appears ONLY if that call succeeds. Failures render a clear, mapped
// error (invalid key / quota / network / provider) and the wizard stays here —
// no state changes server-side (fail-closed).

"use client";

import { Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { WizardMessages } from "@/lib/i18n/wizard-messages";

interface StepAgreeTestProps {
  msg: WizardMessages;
  consentLabelVersion: string;
  consentChecked: boolean;
  onConsentChange: (checked: boolean) => void;
  /** Step 3 key present in local state — without it the save cannot run. */
  canSave: boolean;
  pending: boolean;
  /** Machine-readable error code from the last failed save attempt. */
  errorCode: string | null;
  onSave: () => void;
}

export function StepAgreeTest({
  msg,
  consentLabelVersion,
  consentChecked,
  onConsentChange,
  canSave,
  pending,
  errorCode,
  onSave,
}: StepAgreeTestProps) {
  const s = msg.step4;
  const errorText = errorCode
    ? (msg.errors[errorCode as keyof typeof msg.errors] ?? msg.errors.UNKNOWN)
    : null;

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">{s.description}</p>

      <div className="rounded-lg border bg-muted/30 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden />
            {s.consentHeading}
          </p>
          <Badge variant="outline" className="font-mono text-[10px]">
            {consentLabelVersion}
          </Badge>
        </div>
        <p className="max-h-44 overflow-y-auto rounded-md border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
          {s.consentText}
        </p>
        <div className="mt-3 flex items-start gap-2.5">
          <Checkbox
            id="byok-consent"
            checked={consentChecked}
            onCheckedChange={(checked) => onConsentChange(checked === true)}
            className="mt-0.5"
          />
          <Label htmlFor="byok-consent" className="cursor-pointer text-sm font-normal leading-snug">
            {s.consentCheckbox}
          </Label>
        </div>
      </div>

      {errorText && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert className="size-4" aria-hidden />
          <AlertTitle>{s.title}</AlertTitle>
          <AlertDescription>{errorText}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col items-start gap-1.5">
        <Button onClick={onSave} disabled={pending || !canSave || !consentChecked} className="min-h-[44px]">
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {pending ? s.saving : s.save}
        </Button>
        {!canSave && <p className="text-xs text-muted-foreground">{s.needKey}</p>}
        {!consentChecked && canSave && <p className="text-xs text-muted-foreground">{s.needConsent}</p>}
      </div>
    </div>
  );
}
