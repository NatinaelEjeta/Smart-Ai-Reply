// AiStatusCard — settings surface for the AI provider (change request A).
// Shows provider config (counts only, no secrets), daily cap usage, data mode
// gating, and renders the explicit busy state. Includes a live probe ("Test AI")
// that exercises the same gate chain as real features.

"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CirclePause, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { AiBusyNotice, RealAccountsGateWarning } from "@/components/app/ai-busy-notice";
import { pingAi, useAiStatus, type AiBlockReason } from "@/hooks/use-ai-status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiClientError } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";

function UsageBar({
  label,
  used,
  cap,
}: {
  label: string;
  used: number;
  cap: number;
}) {
  const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">
          {used} / {cap}
        </span>
      </div>
      <Progress value={pct} aria-label={`${label}: ${used} of ${cap} requests used`} />
    </div>
  );
}

export function AiStatusCard() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useAiStatus();
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [pingErrorCode, setPingErrorCode] = useState<AiBlockReason | null>(null);

  const ping = useMutation({
    mutationFn: pingAi,
    onSuccess: (data) => {
      setPingErrorCode(null);
      setPingResult(
        `${data.provider}/${data.model} answered "${data.text}" in ${data.latencyMs}ms` +
          (data.fallbackAttempts > 0 ? ` after ${data.fallbackAttempts} fallback attempt(s).` : ".")
      );
      void qc.invalidateQueries({ queryKey: ["ai-status"] });
    },
    onError: (error) => {
      setPingResult(null);
      if (error instanceof ApiClientError) {
        setPingErrorCode(error.code as AiBlockReason);
        void qc.invalidateQueries({ queryKey: ["ai-status"] });
      } else {
        toast({
          variant: "destructive",
          title: "AI probe failed",
          description: error instanceof Error ? error.message : undefined,
        });
      }
    },
  });

  if (q.isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4" aria-hidden /> AI assistant
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3" aria-busy="true">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (q.isError || !q.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4" aria-hidden /> AI assistant
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-destructive">
            Failed to load AI status. {q.error instanceof Error && q.error.message}
          </p>
          <Button variant="outline" size="sm" onClick={() => q.refetch()}>
            <RefreshCw className="size-4" aria-hidden /> Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const s = q.data;
  const busyReasons: AiBlockReason[] = pingErrorCode
    ? Array.from(new Set([...s.demoBlockReasons, pingErrorCode]))
    : s.demoBlockReasons;
  const operational = s.demoReady && !pingErrorCode;
  const statusBadge = operational
    ? { label: "Operational", icon: BadgeCheck, className: "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" }
    : s.demoBlockReasons.includes("AI_NOT_CONFIGURED")
      ? { label: "Not configured", icon: CirclePause, className: "border-zinc-400 bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300" }
      : { label: "Busy / blocked", icon: CirclePause, className: "border-amber-600 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200" };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4" aria-hidden /> AI assistant
          </CardTitle>
          <CardDescription>
            Provider, daily request caps, and data-mode gating (change request A).
          </CardDescription>
        </div>
        <Badge variant="outline" className={statusBadge.className}>
          <statusBadge.icon className="mr-1 size-3.5" aria-hidden />
          {statusBadge.label}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <div>
            <span className="text-muted-foreground">Provider: </span>
            <span className="font-medium">{s.provider.label}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Keys configured: </span>
            <span className="font-medium tabular-nums">{s.provider.keys}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Data mode: </span>
            <Badge variant="outline" className="uppercase">
              {s.dataMode}
            </Badge>
          </div>
          <div>
            <span className="text-muted-foreground">Operator terms confirmed: </span>
            <span className="font-medium">{s.termsConfirmed ? "Yes" : "No"}</span>
          </div>
        </div>

        {s.provider.models.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Model fallback chain">
            <span className="text-sm text-muted-foreground">Model chain:</span>
            {s.provider.models.map((m, i) => (
              <span
                key={m}
                className="rounded-full border bg-muted px-2.5 py-0.5 font-mono text-xs text-muted-foreground"
              >
                {i + 1}. {m}
              </span>
            ))}
          </div>
        )}

        {s.provider.notes && (
          <p className="text-xs text-muted-foreground">{s.provider.notes}</p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <UsageBar label="Your requests today" used={s.usage.usedByYou} cap={s.usage.perUser} />
          <UsageBar label="Workspace requests today" used={s.usage.usedGlobal} cap={s.usage.global} />
        </div>
        <p className="text-xs text-muted-foreground">
          Caps reset at UTC midnight ({new Date(s.usage.resetsAt).toUTCString().slice(17, 25)} UTC).
          A request counts once, regardless of internal fallback attempts.
        </p>

        {busyReasons.length > 0 && (
          <AiBusyNotice
            reasons={busyReasons}
            resetsAt={s.usage.resetsAt}
            onRetry={() => ping.mutate()}
            retrying={ping.isPending}
          />
        )}

        {s.accounts.real > 0 && !s.realReady && (
          <RealAccountsGateWarning reasons={s.realBlockReasons} />
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="outline"
            size="sm"
            className="min-h-[44px]"
            onClick={() => ping.mutate()}
            disabled={ping.isPending}
          >
            {ping.isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="size-4" aria-hidden />
            )}
            Test AI connection
          </Button>
          {pingResult && (
            <p className="text-sm text-emerald-700 dark:text-emerald-400" role="status">
              {pingResult}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
