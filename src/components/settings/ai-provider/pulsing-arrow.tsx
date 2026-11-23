// PulsingArrow — decorative arrow pointing at the key input on first view
// (step 3). Static under prefers-reduced-motion; the pulse class is omitted
// entirely rather than relying on the OS to suppress it.

interface PulsingArrowProps {
  reducedMotion: boolean;
  /** Screen-reader description (e.g. "Arrow pointing at the key input"). */
  label: string;
  className?: string;
}

export function PulsingArrow({ reducedMotion, label, className = "" }: PulsingArrowProps) {
  return (
    <div
      data-motion={reducedMotion ? "static" : "animated"}
      className={`pointer-events-none flex flex-col items-center ${className}`}
      aria-hidden="false"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`size-7 rotate-90 fill-brand-violet ${
          reducedMotion ? "" : "animate-bounce motion-reduce:animate-none"
        }`}
      >
        <path d="M3 11h12.2l-4.6-4.6L12 5l7 7-7 7-1.4-1.4 4.6-4.6H3v-2z" />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  );
}
