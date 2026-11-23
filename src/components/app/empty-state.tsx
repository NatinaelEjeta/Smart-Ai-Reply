// EmptyState — friendly illustrated empty/placeholder state with a clear
// action. Illustration is inline SVG using brand gradient tokens (no
// screenshots), decorative (aria-hidden) — the title/description carry the
// meaning for assistive tech.

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-10 text-center",
        className
      )}
    >
      <EmptyIllustration />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

function EmptyIllustration() {
  return (
    <svg
      viewBox="0 0 160 112"
      className="h-24 w-auto"
      aria-hidden="true"
      role="presentation"
    >
      {/* soft blob */}
      <ellipse cx="80" cy="64" rx="58" ry="40" fill="var(--color-brand-violet-soft)" />
      <ellipse cx="104" cy="44" rx="26" ry="18" fill="var(--color-brand-blue-soft)" />
      {/* inbox tray */}
      <path
        d="M44 76h72a8 8 0 0 1 8 8v6a6 6 0 0 1-6 6H42a6 6 0 0 1-6-6v-6a8 8 0 0 1 8-8z"
        fill="#ffffff"
        stroke="var(--color-brand-violet)"
        strokeWidth="2.5"
      />
      <path
        d="M50 76l10-14h40l10 14"
        fill="none"
        stroke="var(--color-brand-blue)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* floating message bubble */}
      <rect x="58" y="26" width="44" height="26" rx="9" fill="#ffffff" stroke="var(--color-brand-violet)" strokeWidth="2.5" />
      <path d="M70 52l-6 9-1-9" fill="#ffffff" stroke="var(--color-brand-violet)" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="70" cy="39" r="2.4" fill="var(--color-brand-violet)" />
      <circle cx="80" cy="39" r="2.4" fill="var(--color-brand-blue)" />
      <circle cx="90" cy="39" r="2.4" fill="var(--color-brand-violet)" />
      {/* sparkle */}
      <path
        d="M118 26l2.6 6.4L127 35l-6.4 2.6L118 44l-2.6-6.4L109 35l6.4-2.6z"
        fill="var(--color-brand-blue)"
      />
      <path
        d="M36 30l1.8 4.2 4.2 1.8-4.2 1.8L36 42l-1.8-4.2L30 36l4.2-1.8z"
        fill="var(--color-brand-violet)"
        opacity="0.7"
      />
    </svg>
  );
}
