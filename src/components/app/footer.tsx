"use client";

// Sticky footer: sits at the bottom of short pages (mt-auto inside the flex column)
// and is pushed down naturally on long pages. Never overlays content.

import { cn } from "@/lib/utils";

export function AppFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        "mt-auto border-t py-4 text-xs text-muted-foreground",
        className
      )}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-medium text-foreground">ReplyMate AI</span> — One Inbox. Smarter
          Replies. Better Conversations.
        </p>
        <p>
          Official platform APIs only · Every reply requires human approval · Demo data is always
          labeled
        </p>
      </div>
    </footer>
  );
}
