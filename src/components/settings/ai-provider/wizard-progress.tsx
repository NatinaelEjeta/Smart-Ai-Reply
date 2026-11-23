// WizardProgress — the 4-node setup indicator.
// complete = green check + "Done", current = highlighted ring + "Current step",
// upcoming = muted + "Not started". Status is conveyed by icon + text, never
// by color alone. Purely display state; step panels handle interactivity.

"use client";

import { Check } from "lucide-react";

export type WizardNodeStatus = "complete" | "current" | "upcoming";

export interface WizardProgressProps {
  steps: Array<{ step: number; title: string; status: WizardNodeStatus }>;
  ariaLabel: string;
  labels: { done: string; current: string; notStarted: string };
}

export function WizardProgress({ steps, ariaLabel, labels }: WizardProgressProps) {
  return (
    <ol className="flex items-start" aria-label={ariaLabel}>
      {steps.map((s, i) => (
        <li
          key={s.step}
          className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
          aria-current={s.status === "current" ? "step" : undefined}
        >
          <div className="flex w-full items-center">
            <span
              aria-hidden
              className={`h-px flex-1 ${i === 0 ? "invisible" : ""} ${
                s.status === "upcoming" ? "bg-border" : "bg-gradient-brand"
              }`}
            />
            {s.status === "complete" ? (
              <span
                className="flex size-8 shrink-0 animate-check-pop items-center justify-center rounded-full bg-success text-white shadow-card motion-reduce:animate-none"
                aria-hidden
              >
                <Check className="size-4" />
              </span>
            ) : s.status === "current" ? (
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-brand-violet bg-background text-sm font-bold text-brand-violet ring-4 ring-brand-violet/15"
                aria-hidden
              >
                {s.step}
              </span>
            ) : (
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-full border bg-muted text-sm font-medium text-muted-foreground"
                aria-hidden
              >
                {s.step}
              </span>
            )}
            <span
              aria-hidden
              className={`h-px flex-1 ${i === steps.length - 1 ? "invisible" : ""} ${
                s.status !== "upcoming" || steps[i + 1]?.status !== "upcoming"
                  ? "bg-border"
                  : "bg-border"
              }`}
            />
          </div>
          <div className="max-w-[128px] text-center">
            <p
              className={`truncate text-xs font-medium leading-tight ${
                s.status === "upcoming" ? "text-muted-foreground/70" : "text-foreground"
              }`}
            >
              {s.title}
            </p>
            <p
              className={`text-[11px] leading-tight ${
                s.status === "complete"
                  ? "font-medium text-success"
                  : s.status === "current"
                    ? "font-medium text-foreground"
                    : "text-muted-foreground/70"
              }`}
            >
              {s.status === "complete"
                ? labels.done
                : s.status === "current"
                  ? labels.current
                  : labels.notStarted}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
