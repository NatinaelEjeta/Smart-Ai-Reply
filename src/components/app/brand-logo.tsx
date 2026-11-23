// BrandLogo — gradient logo mark + wordmark. Used in the shell, landing, and
// auth views so the brand is consistent. Decorative gradient on the mark;
// the wordmark stays high-contrast text.

import { Bot } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({
  size = "sm",
  showWordmark = true,
  className,
}: {
  size?: "sm" | "md";
  showWordmark?: boolean;
  className?: string;
}) {
  const markSize = size === "md" ? "size-10 rounded-2xl" : "size-8 rounded-xl";
  const iconSize = size === "md" ? "size-5" : "size-4";
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        className={cn(
          "bg-gradient-brand-decor flex shrink-0 items-center justify-center text-white shadow-pill",
          markSize
        )}
        aria-hidden
      >
        <Bot className={iconSize} />
      </span>
      {showWordmark && (
        <span
          className={cn(
            "font-bold tracking-tight text-foreground",
            size === "md" ? "text-lg" : "text-sm"
          )}
        >
          ReplyMate&nbsp;AI
        </span>
      )}
      {size === "md" && <span className="sr-only">ReplyMate AI</span>}
    </span>
  );
}
