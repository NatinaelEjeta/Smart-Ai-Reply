// AiStudioIllustration — SVG/CSS animated guide of the Google AI Studio flow
// (Get API key → Create key → Copy). Purely presentational and props-driven:
// no hooks, no i18n imports, no network — so tests can render it directly.
//
// Accessibility & reduced motion:
// - The whole group carries an aria-label describing the flow; captions are
//   real text under each stage (meaning never depends on color alone — each
//   stage also has a numbered badge and a visible arrow).
// - With reducedMotion=true the component renders a STATIC variant (all three
//   stages fully visible with static arrows, no cycling, no pulse) and marks
//   itself data-motion="static". The parent owns the active-stage cycling.

interface AiStudioIllustrationProps {
  reducedMotion: boolean;
  /** 0 = Get API key, 1 = Create key, 2 = Copy. Parent cycles when animated. */
  activeStage: number;
  captions: { stage1: string; stage2: string; stage3: string };
  ariaLabel: string;
}

function PointerArrow({
  direction,
  animate,
  className = "",
}: {
  direction: "right" | "down" | "up";
  animate: boolean;
  className?: string;
}) {
  const rotation =
    direction === "down" ? "rotate-90" : direction === "up" ? "-rotate-90" : "";
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`size-6 fill-brand-violet ${rotation} ${
        animate ? "animate-bounce motion-reduce:animate-none" : ""
      } ${className}`}
    >
      <path d="M3 11h12.2l-4.6-4.6L12 5l7 7-7 7-1.4-1.4 4.6-4.6H3v-2z" />
    </svg>
  );
}

function WindowChrome({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-1.5 border-b bg-muted/60 px-3 py-2">
      <span className="size-2 rounded-full bg-red-400/80" aria-hidden />
      <span className="size-2 rounded-full bg-amber-400/80" aria-hidden />
      <span className="size-2 rounded-full bg-emerald-400/80" aria-hidden />
      <span className="ml-2 truncate text-[10px] font-medium text-muted-foreground">{title}</span>
    </div>
  );
}

function SkeletonBar({ className = "" }: { className?: string }) {
  return <div className={`h-2 rounded-full bg-muted-foreground/20 ${className}`} aria-hidden />;
}

export function AiStudioIllustration({
  reducedMotion,
  activeStage,
  captions,
  ariaLabel,
}: AiStudioIllustrationProps) {
  const isActive = (stage: number) =>
    reducedMotion || activeStage === stage ? true : false;

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-motion={reducedMotion ? "static" : "animated"}
      className="grid gap-3 sm:grid-cols-3"
    >
      {/* Stage 1 — sidebar: Get API key */}
      <div
        className={`overflow-hidden rounded-lg border bg-background transition-all duration-500 ${
          isActive(0) && activeStage === 0
            ? "ring-2 ring-brand-violet shadow-card"
            : reducedMotion
              ? ""
              : "opacity-55"
        }`}
      >
        <WindowChrome title="aistudio.google.com" />
        <div className="flex gap-3 p-3">
          <div className="w-24 shrink-0 space-y-1.5" aria-hidden>
            <SkeletonBar className="w-full" />
            <SkeletonBar className="w-4/5" />
            <div className="bg-gradient-brand-decor flex min-h-[28px] items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-white shadow-card">
              <svg viewBox="0 0 24 24" aria-hidden className="size-3 fill-none stroke-current stroke-2">
                <path d="M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
              </svg>
              Get API key
            </div>
            {/* Fixed-height slot keeps layout stable when the arrow appears. */}
            <div className="flex h-8 items-center justify-center">
              {(reducedMotion || activeStage === 0) && (
                <PointerArrow direction="up" animate={!reducedMotion} />
              )}
            </div>
            <SkeletonBar className="w-3/5" />
          </div>
          <div className="flex-1 space-y-2 pt-1" aria-hidden>
            <SkeletonBar className="h-3 w-3/4" />
            <SkeletonBar className="w-full" />
            <SkeletonBar className="w-full" />
            <SkeletonBar className="w-2/3" />
          </div>
        </div>
        <p className="border-t bg-muted/30 px-3 py-2 text-xs leading-snug text-muted-foreground">
          <span className="mr-1 inline-flex size-4 items-center justify-center rounded-full bg-brand-violet text-[10px] font-bold text-white" aria-hidden>
            1
          </span>
          {captions.stage1}
        </p>
      </div>

      {/* Stage 2 — dialog: Create API key */}
      <div
        className={`overflow-hidden rounded-lg border bg-background transition-all duration-500 ${
          isActive(1) && activeStage === 1
            ? "ring-2 ring-brand-violet shadow-card"
            : reducedMotion
              ? ""
              : "opacity-55"
        }`}
      >
        <WindowChrome title="Create API key" />
        <div className="relative p-3">
          <div className="space-y-2 py-1 opacity-40" aria-hidden>
            <SkeletonBar className="w-full" />
            <SkeletonBar className="w-5/6" />
            <SkeletonBar className="w-2/3" />
          </div>
          <div className="relative mx-auto w-4/5 rounded-md border bg-background p-3 shadow-sm" aria-hidden>
            <p className="text-[11px] font-semibold">Create API key</p>
            <div className="flex h-8 items-center justify-center">
              {(reducedMotion || activeStage === 1) && (
                <PointerArrow direction="down" animate={!reducedMotion} />
              )}
            </div>
            <div className="bg-gradient-brand-decor min-h-[28px] rounded-md px-2 py-1.5 text-center text-[10px] font-semibold text-white shadow-card">
              Create API key
            </div>
          </div>
        </div>
        <p className="border-t bg-muted/30 px-3 py-2 text-xs leading-snug text-muted-foreground">
          <span className="mr-1 inline-flex size-4 items-center justify-center rounded-full bg-brand-violet text-[10px] font-bold text-white" aria-hidden>
            2
          </span>
          {captions.stage2}
        </p>
      </div>

      {/* Stage 3 — copy the key */}
      <div
        className={`overflow-hidden rounded-lg border bg-background transition-all duration-500 ${
          isActive(2) && activeStage === 2
            ? "ring-2 ring-brand-violet shadow-card"
            : reducedMotion
              ? ""
              : "opacity-55"
        }`}
      >
        <WindowChrome title="Your API keys" />
        <div className="space-y-2 p-3">
          <div className="flex items-center gap-2" aria-hidden>
            <div className="min-h-[28px] flex-1 truncate rounded-md border bg-muted/40 px-2 py-1.5 font-mono text-[10px] text-muted-foreground">
              AQ.••••••••••••••••••
            </div>
            <div className="relative">
              {!reducedMotion && activeStage === 2 && (
                <PointerArrow direction="right" animate className="absolute -left-8 top-1/2 -translate-y-1/2" />
              )}
              {reducedMotion && (
                <PointerArrow direction="right" animate={false} className="absolute -left-8 top-1/2 -translate-y-1/2" />
              )}
              <div className="flex min-h-[28px] items-center gap-1 rounded-md border border-brand-blue bg-brand-blue-soft px-2 py-1 text-[10px] font-semibold text-brand-blue-deep">
                <svg viewBox="0 0 24 24" aria-hidden className="size-3 fill-none stroke-current stroke-2">
                  <rect x="9" y="9" width="12" height="12" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                Copy
              </div>
            </div>
          </div>
          <div
            className={`inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white transition-opacity duration-300 ${
              !reducedMotion && activeStage === 2 ? "opacity-100" : reducedMotion ? "opacity-100" : "opacity-0"
            }`}
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-3 fill-none stroke-current stroke-2">
              <path d="M20 6L9 17l-5-5" />
            </svg>
            Copied!
          </div>
          <div className="space-y-2" aria-hidden>
            <SkeletonBar className="w-4/5" />
            <SkeletonBar className="w-3/5" />
          </div>
        </div>
        <p className="border-t bg-muted/30 px-3 py-2 text-xs leading-snug text-muted-foreground">
          <span className="mr-1 inline-flex size-4 items-center justify-center rounded-full bg-brand-violet text-[10px] font-bold text-white" aria-hidden>
            3
          </span>
          {captions.stage3}
        </p>
      </div>
    </div>
  );
}
