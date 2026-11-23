"use client";

// Connected accounts (visual polish): brand-colored platform chips, honest
// phase badges, friendly empty state. Read-only in Phase 1 — connection flows
// arrive with the adapter phases (Telegram first). Nothing is presented as
// "working" while it is not implemented.

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Link2, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { DemoBadge } from "@/components/app/demo-badge";
import { EmptyState } from "@/components/app/empty-state";
import { apiFetch } from "@/lib/api-client";
import { ConnectTelegramDialog } from "@/components/accounts/connect-telegram-dialog";
import { ConnectGmailDialog } from "@/components/accounts/connect-gmail-dialog";
import { SyncTelegramButton } from "@/components/accounts/sync-telegram-button";
import { platformBrand } from "@/lib/platform-ui";
import { PLATFORM_PHASE, type Platform } from "@/lib/domain";

interface IntegrationsResponse {
  accounts: Array<{
    id: string;
    platform: string;
    displayName: string | null;
    externalUsername: string | null;
    status: string;
    isDemo: boolean;
    createdAt: string;
  }>;
}

const AVAILABLE: Array<{ platform: Platform | "GMAIL"; description: string; phase: string }> = [
  { platform: "TELEGRAM", description: "Telegram Bot API — your own bot token", phase: "Available" },
  { platform: "INSTAGRAM", description: "Instagram professional accounts only", phase: "Phase 5" },
  { platform: "FACEBOOK", description: "Facebook Pages via Messenger platform", phase: "Phase 6" },
  { platform: "WHATSAPP", description: "WhatsApp Cloud API (business numbers)", phase: "Phase 7" },
  { platform: "GMAIL", description: "Gmail via Google OAuth - replies are sent from your own address", phase: "Available" },
];

const GMAIL_NOTICES: Record<string, { ok: boolean; title: string; text: string }> = {
  connected: {
    ok: true,
    title: "Gmail connected",
    text: "New emails appear in the Inbox within about 15 seconds. Replies are sent only after you approve them.",
  },
  denied: { ok: false, title: "Gmail not connected", text: "The Google sign-in was cancelled." },
  scope: {
    ok: false,
    title: "Gmail not connected",
    text: "Google did not grant both permissions. Connect again and tick every box (read and send).",
  },
  no_refresh: {
    ok: false,
    title: "Gmail not connected",
    text: "Google did not return a long-lived login. Remove this app at myaccount.google.com/permissions, then connect again.",
  },
  in_use: { ok: false, title: "Gmail not connected", text: "That Gmail address is already connected to another account." },
  invalid: { ok: false, title: "Gmail not connected", text: "The sign-in link expired or did not match. Try again." },
  client: {
    ok: false,
    title: "Gmail not connected",
    text: "Google rejected the Client ID or Client secret. Copy them again from Google Cloud and retry.",
  },
  error: { ok: false, title: "Gmail not connected", text: "Something went wrong. Check the server log and try again." },
};

export function AccountsView() {
  const queryClient = useQueryClient();
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [gmailOpen, setGmailOpen] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; title: string; text: string } | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const g = p.get("gmail");
    if (!g) return;
    setNotice(GMAIL_NOTICES[g] ?? GMAIL_NOTICES.error);
    p.delete("gmail");
    const qs = p.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
    void queryClient.invalidateQueries({ queryKey: ["integrations"] });
  }, [queryClient]);

  function connectGmail() {
    setGmailOpen(true);
  }

  async function disconnectGmail(accountId: string) {
    if (
      !window.confirm(
        "Disconnect this Gmail account? Its stored login and the conversations imported from it will be deleted from this app."
      )
    )
      return;
    try {
      const res = await fetch("/api/integrations/gmail", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        window.alert(body?.error?.message ?? "Could not disconnect. Please try again.");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["integrations"] });
      await queryClient.invalidateQueries({ queryKey: ["real-conversations"] });
    } catch {
      window.alert("Network problem. Please try again.");
    }
  }

  async function disconnectTelegram(accountId: string) {
    if (!window.confirm("Disconnect this Telegram bot? Its stored token will be deleted.")) return;
    try {
      const res = await fetch("/api/integrations/telegram", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        window.alert(body?.error?.message ?? "Could not disconnect. Please try again.");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["integrations"] });
    } catch {
      window.alert("Network problem. Please try again.");
    }
  }
  const q = useQuery({
    queryKey: ["integrations"],
    queryFn: () => apiFetch<IntegrationsResponse>("/api/integrations"),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Connected accounts</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Official APIs and permissions only. Personal inboxes are never accessed — only eligible
          professional accounts, pages, and business numbers are supported.
        </p>
      </div>

      <Alert>
        <AlertTriangle className="size-4" aria-hidden />
        <AlertTitle>Telegram and Gmail are available now</AlertTitle>
        <AlertDescription>
          Account connection is implemented platform by platform, verified against real APIs before
          it is marked working. Nothing below is a mock.
        </AlertDescription>
      </Alert>

      {notice && (
        <Alert className={notice.ok ? undefined : "border-danger/40"}>
          <AlertTitle>{notice.title}</AlertTitle>
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      )}

      {/* Existing accounts */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="size-4 text-brand-violet" aria-hidden /> Your accounts
          </CardTitle>
          <CardDescription>Scoped to your workspace only.</CardDescription>
        </CardHeader>
        <CardContent>
          {q.isLoading && <Skeleton className="h-16 w-full" aria-busy="true" />}
          {q.isError && (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-danger">
                Failed to load accounts. {q.error instanceof Error && q.error.message}
              </p>
              <Button variant="outline" size="sm" onClick={() => q.refetch()}>
                <RefreshCw className="size-4" aria-hidden /> Retry
              </Button>
            </div>
          )}
          {q.data && q.data.accounts.length === 0 && (
            <EmptyState
              title="No accounts connected yet"
              description="When you connect a platform, it appears here with its status and — for demo entries — a permanent DEMO label."
              className="border-solid"
            />
          )}
          {q.data && q.data.accounts.length > 0 && (
            <ul className="space-y-3">
              {q.data.accounts.map((a) => {
                const brand = platformBrand(a.platform);
                return (
                  <li
                    key={a.id}
                    className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-3 transition-all duration-150 hover:shadow-card"
                  >
                    <span
                      className={`inline-flex size-9 items-center justify-center rounded-xl text-white ${brand.chipClass}`}
                      aria-hidden
                    >
                      <brand.icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {a.displayName ?? a.externalUsername ?? brand.label}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{brand.label}</p>
                    </div>
                    <Badge variant="outline">{a.status}</Badge>
                    {a.isDemo && <DemoBadge />}
                    {a.platform === "TELEGRAM" && <SyncTelegramButton />}
                    {a.platform === "GMAIL" && a.status !== "ACTIVE" && (
                      <Button size="sm" variant="outline" onClick={() => void connectGmail()}>
                        Reconnect
                      </Button>
                    )}
                    {a.platform === "GMAIL" && (
                      <Button size="sm" variant="outline" onClick={() => void disconnectGmail(a.id)}>
                        Disconnect
                      </Button>
                    )}
                    {a.platform === "TELEGRAM" && (
                      <Button size="sm" variant="outline" onClick={() => disconnectTelegram(a.id)}>
                        Disconnect
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Connectable platforms (disabled, honest phases) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Available platforms</CardTitle>
          <CardDescription>Each is built on its official API and enabled when verified.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {AVAILABLE.map(({ platform, description, phase }) => {
            const brand = platformBrand(platform);
            return (
              <div
                key={platform}
                className="flex items-center gap-3 rounded-2xl border border-border/70 p-3 transition-all duration-150 hover:shadow-card"
              >
                <span
                  className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-white ${brand.chipClass}`}
                  aria-hidden
                >
                  <brand.icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{brand.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{description}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={platform !== "TELEGRAM" && platform !== "GMAIL"}
                  onClick={platform === "TELEGRAM" ? () => setTelegramOpen(true) : platform === "GMAIL" ? () => void connectGmail() : undefined}
                >
                  Connect
                </Button>
                <Badge variant="secondary">{phase}</Badge>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <ConnectGmailDialog open={gmailOpen} onOpenChange={setGmailOpen} />

      <ConnectTelegramDialog
        open={telegramOpen}
        onOpenChange={setTelegramOpen}
        onConnected={() => queryClient.invalidateQueries({ queryKey: ["integrations"] })}
      />

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5 text-success" aria-hidden />
        Tokens are encrypted at rest (AES-256-GCM) and never exposed to the browser.
      </p>
    </div>
  );
}
