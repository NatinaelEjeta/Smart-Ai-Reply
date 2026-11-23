// DemoBadge — the always-visible DEMO label. Semantics: icon + text (never
// color alone). Every demo/mocked surface must show one (non-negotiable rule).

import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function DemoBadge({
  label = "DEMO",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <Badge variant="warning" className={cn("gap-1 font-semibold", className)}>
      <FlaskConical className="size-3" aria-hidden />
      {label}
    </Badge>
  );
}
