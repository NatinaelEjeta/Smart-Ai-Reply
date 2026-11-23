// ByokWizard — the 4-step BYOK onboarding wizard (Settings > AI Provider).
//
// UX contract (change request):
// - Progress indicator with 4 nodes: completed = green check + "Done",
//   current = highlighted, upcoming = muted. Icon + text, never color alone.
// - A step completes ONLY when its condition is actually met; the server is
//   the authority (steps 1-3 via confirm endpoints with ordering gates, step 4
//   only after Google's test call succeeds).
// - Completed steps collapse but can reopen for review.
// - aria-live announcements on step completion; keyboard accessible.
// - Progress is persisted per user server-side; the raw key lives in React
//   state only and is never logged, stored client-side, or returned after save.

"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WizardProgress, type WizardNodeStatus } from "@/components/settings/ai-provider/wizard-progress";
import { StepSignIn } from "@/components/settings/ai-provider/steps/step-sign-in";
import { StepCreateKey } from "@/components/settings/ai-provider/steps/step-create-key";
import { StepPasteKey } from "@/components/settings/ai-provider/steps/step-paste-key";
import { StepAgreeTest } from "@/components/settings/ai-provider/steps/step-agree-test";
import { useAiProviderSettings } from "@/hooks/use-ai-provider-settings";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError, apiFetch, patchJson, postJson } from "@/lib/api-client";
import { BYOK_CONSENT_VERSION } from "@/lib/byok/consent";
import type { AiProviderSettingsResponse } from "@/lib/byok/types";
import {
  WIZARD_LANGUAGES,
  WIZARD_LANGUAGE_CODES,
  formatWizardMessage,
  getWizardMessages,
  type WizardLanguage,
  type WizardMessages,
} from "@/lib/i18n/wizard-messages";

interface SettingsLite {
  preference: { uiLanguage: string } | null;
}

function stepTitle(step: number, msg: WizardMessages): string {
  return [msg.step1.title, msg.step2.title, msg.step3.title, msg.step4.title][step - 1];
}

export function ByokWizard() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useAiProviderSettings();

  // Guide language — persisted per user via UserPreference.uiLanguage.
  // Derived (no state sync needed): the user's explicit choice this session
  // wins; otherwise the server-stored preference; otherwise English.
  const settingsQ = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch<SettingsLite>("/api/settings"),
  });
  const [chosenLang, setChosenLang] = useState<WizardLanguage | null>(null);
  const storedLang = settingsQ.data?.preference?.uiLanguage as WizardLanguage | undefined;
  const lang: WizardLanguage =
    chosenLang ??
    (storedLang && WIZARD_LANGUAGE_CODES.includes(storedLang) ? storedLang : "en");

  const changeLanguage = (next: WizardLanguage) => {
    setChosenLang(next);
    // Fire-and-forget: language is a nicety; the wizard works even if the
    // preference write fails (it reloads on next visit from the server value).
    patchJson("/api/settings", { preferences: { uiLanguage: next } })
      .then(() => qc.invalidateQueries({ queryKey: ["settings"] }))
      .catch(() => {});
  };

  const msg = getWizardMessages(lang);

  // Wizard panel state.
  const [openStep, setOpenStep] = useState<number | null>(null); // null = follow current step
  const [apiKey, setApiKey] = useState(""); // raw key: React state only, cleared on success
  const [consentChecked, setConsentChecked] = useState(false);
  const [saveErrorCode, setSaveErrorCode] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const data = q.data;
  const completed = new Set(data?.wizard.completedSteps ?? []);
  const currentStep = data?.wizard.currentStep ?? null;
  const expandedStep = openStep ?? currentStep;

  const statusOf = (step: number): WizardNodeStatus => {
    if (completed.has(step)) return "complete";
    if (step === currentStep) return "current";
    return "upcoming";
  };

  const invalidate = (payload: AiProviderSettingsResponse) => {
    qc.setQueryData(["ai-provider-settings"], payload);
    void qc.invalidateQueries({ queryKey: ["ai-status"] });
  };

  const wizardErrorText = (error: unknown): string => {
    const code = error instanceof ApiClientError ? error.code : "UNKNOWN";
    return msg.errors[code as keyof typeof msg.errors] ?? msg.errors.UNKNOWN;
  };

  const completeStep = useMutation({
    mutationFn: (step: number) =>
      postJson<AiProviderSettingsResponse>("/api/settings/ai-provider/wizard", { step }),
  });

  const confirmStep = (step: number) => {
    completeStep.mutate(step, {
      onSuccess: (payload) => {
        invalidate(payload);
        setOpenStep(null); // auto-follow the (new) current step
        setSaveErrorCode(null);
        setAnnouncement(
          formatWizardMessage(msg.progress.announceDone, { n: String(step), title: stepTitle(step, msg) })
        );
      },
      onError: (error) => {
        toast({
          variant: "destructive",
          title: stepTitle(step, msg),
          description: wizardErrorText(error),
        });
      },
    });
  };

  const saveKey = useMutation({
    mutationFn: () =>
      postJson<AiProviderSettingsResponse>("/api/settings/ai-provider/byok", {
        apiKey: apiKey.trim(),
        consentAccepted: consentChecked,
        consentVersion: BYOK_CONSENT_VERSION,
      }),
  });

  const save = () => {
    saveKey.mutate(undefined, {
      onSuccess: (payload) => {
        invalidate(payload);
        setApiKey(""); // plaintext leaves component memory immediately
        setConsentChecked(false);
        setSaveErrorCode(null);
        setOpenStep(null);
        setAnnouncement(msg.step4.successTitle);
        toast({
          title: msg.step4.successTitle,
          description: formatWizardMessage(msg.step4.successBody, {
            last4: payload.byok.keyLast4 ?? "••••",
          }),
        });
      },
      onError: (error) => {
        // Stays on step 4 — server persisted nothing on failure (fail-closed).
        const code = error instanceof ApiClientError ? error.code : "UNKNOWN";
        setSaveErrorCode(code);
        setAnnouncement(wizardErrorText(error));
      },
    });
  };

  const removeKey = useMutation({
    mutationFn: () =>
      apiFetch<AiProviderSettingsResponse>("/api/settings/ai-provider/byok", { method: "DELETE" }),
  });

  const remove = () => {
    removeKey.mutate(undefined, {
      onSuccess: (payload) => {
        invalidate(payload);
        setApiKey("");
        setConsentChecked(false);
        setOpenStep(3); // send the user straight back to re-paste
        setAnnouncement(msg.status.notConnected);
        toast({ title: msg.status.remove, description: msg.status.notConnected });
      },
      onError: (error) => {
        toast({
          variant: "destructive",
          title: msg.status.remove,
          description: wizardErrorText(error),
        });
      },
    });
  };

  if (q.isLoading || !data) {
    return (
      <Card aria-busy="true">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="size-4" aria-hidden /> {msg.title}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-5 w-72 max-w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (q.isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="size-4" aria-hidden /> {msg.title}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-destructive">
            {msg.errors.UNKNOWN} {q.error instanceof Error && q.error.message}
          </p>
          <Button variant="outline" size="sm" onClick={() => q.refetch()}>
            <RefreshCw className="size-4" aria-hidden /> Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const stepsForProgress = [1, 2, 3, 4].map((step) => ({
    step,
    title: stepTitle(step, msg),
    status: statusOf(step),
  }));
  const meta = WIZARD_LANGUAGES.find((l) => l.code === lang);
  const validatedDate = data.byok.keyValidatedAt
    ? new Date(data.byok.keyValidatedAt).toLocaleDateString(undefined, { dateStyle: "medium" })
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="size-4" aria-hidden /> {msg.title}
        </CardTitle>
        <CardDescription>{msg.subtitle}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* aria-live announcements for step completion / save results */}
        <div role="status" aria-live="polite" className="sr-only">
          {announcement}
        </div>

        {/* Guide language selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label id="byok-lang-label" className="flex items-center gap-2 text-sm font-medium">
            <Languages className="size-4 text-muted-foreground" aria-hidden />
            {msg.guideLanguageLabel}
          </label>
          <div className="flex items-center gap-2">
            {meta?.needsReview && (
              <Badge variant="outline" className="border-amber-600/50 text-amber-700 dark:text-amber-400">
                {msg.needsReviewBadge}
              </Badge>
            )}
            <Select value={lang} onValueChange={(v) => changeLanguage(v as WizardLanguage)}>
              <SelectTrigger aria-labelledby="byok-lang-label" className="w-[190px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WIZARD_LANGUAGES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>
                    {l.label}
                    {l.needsReview ? " *" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Connection status strip */}
        {data.byok.connected ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-600/40 bg-emerald-50 p-3 dark:bg-emerald-950/40">
            <div className="flex items-center gap-2.5">
              <BadgeCheck className="size-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                  {msg.status.connected} · {formatWizardMessage(msg.status.keyEnding, { last4: data.byok.keyLast4 ?? "" })}
                </p>
                {validatedDate && (
                  <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
                    {formatWizardMessage(msg.status.validated, { date: validatedDate })}
                  </p>
                )}
              </div>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="min-h-[44px]">
                  <Trash2 className="size-4" aria-hidden /> {msg.status.remove}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{msg.status.removeConfirmTitle}</AlertDialogTitle>
                  <AlertDialogDescription>{msg.status.removeConfirmBody}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={removeKey.isPending}>
                    {msg.status.removeConfirmCancel}
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(e) => {
                      e.preventDefault();
                      remove();
                    }}
                    disabled={removeKey.isPending}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {removeKey.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                    {msg.status.removeConfirmAction}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{msg.status.notConnected}</p>
        )}

        <WizardProgress
          steps={stepsForProgress}
          ariaLabel={msg.progress.label}
          labels={{ done: msg.progress.done, current: msg.progress.current, notStarted: msg.progress.notStarted }}
        />

        {/* Step panels */}
        <div className="space-y-3">
          {[1, 2, 3, 4].map((step) => {
            const status = statusOf(step);
            const title = stepTitle(step, msg);

            // Upcoming: locked, muted row.
            if (status === "upcoming") {
              return (
                <div
                  key={step}
                  className="flex items-center gap-3 rounded-lg border border-dashed p-3 text-muted-foreground/70"
                  aria-label={title}
                >
                  <Lock className="size-4 shrink-0" aria-hidden />
                  <span className="flex-1 text-sm">{title}</span>
                  <span className="text-xs">{msg.progress.notStarted}</span>
                </div>
              );
            }

            // Completed: collapsed summary, expandable for review.
            if (status === "complete") {
              const isOpen = expandedStep === step;
              const description = [
                msg.step1.description,
                msg.step2.description,
                msg.step3.description,
                msg.step4.description,
              ][step - 1];
              return (
                <Collapsible key={step} open={isOpen} onOpenChange={(o) => setOpenStep(o ? step : null)}>
                  <div className="rounded-lg border">
                    <CollapsibleTrigger asChild>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg p-3 text-left transition-colors hover:bg-accent"
                      >
                        <CheckCircle2
                          className="size-5 shrink-0 animate-check-pop text-success motion-reduce:animate-none"
                          aria-hidden
                        />
                        <span className="flex-1 text-sm font-medium">{title}</span>
                        <span className="text-xs font-medium text-success">
                          {msg.progress.done}
                        </span>
                        <ChevronDown
                          className={`size-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                          aria-hidden
                        />
                      </button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="border-t px-3 pb-3 pt-3">
                        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
                        <p className="mt-2 text-xs text-muted-foreground/80">{msg.status.reviewNote}</p>
                      </div>
                    </CollapsibleContent>
                  </div>
                </Collapsible>
              );
            }

            // Current: expanded interactive panel.
            return (
              <div key={step} className="rounded-lg border-2 border-emerald-600/60 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <span
                    className="flex size-7 items-center justify-center rounded-full border-2 border-emerald-600 bg-background text-xs font-bold text-emerald-700 dark:text-emerald-400"
                    aria-hidden
                  >
                    {step}
                  </span>
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <span className="sr-only">{msg.progress.current}</span>
                </div>
                {step === 1 && (
                  <StepSignIn
                    msg={msg}
                    aiStudioUrl={data.config.aiStudioUrl}
                    pending={completeStep.isPending}
                    onConfirm={() => confirmStep(1)}
                  />
                )}
                {step === 2 && (
                  <StepCreateKey msg={msg} pending={completeStep.isPending} onConfirm={() => confirmStep(2)} />
                )}
                {step === 3 && (
                  <StepPasteKey
                    msg={msg}
                    value={apiKey}
                    onChange={setApiKey}
                    pending={completeStep.isPending}
                    onConfirm={() => confirmStep(3)}
                  />
                )}
                {step === 4 && (
                  <StepAgreeTest
                    msg={msg}
                    consentLabelVersion={data.config.consentLabelVersion}
                    consentChecked={consentChecked}
                    onConsentChange={setConsentChecked}
                    canSave={apiKey.trim().length > 0}
                    pending={saveKey.isPending}
                    errorCode={saveErrorCode}
                    onSave={save}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Help panel */}
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="min-h-[44px] text-muted-foreground">
              <HelpCircle className="size-4" aria-hidden />
              {msg.help.title}
              <ChevronDown className="size-4" aria-hidden />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="list-disc space-y-1.5 rounded-lg border bg-muted/30 p-4 pl-9 text-xs leading-relaxed text-muted-foreground">
              {msg.help.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}
