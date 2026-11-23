"use client";

// Single user-visible route (preview environment constraint).
// Every screen is an isolated view component (src/components/views/*) so it can be
// lifted into real routes later — see docs/ARCHITECTURE.md §9.

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useAppView } from "@/stores/app-view";
import { LandingView } from "@/components/views/landing-view";
import { AuthView } from "@/components/views/auth-view";
import { AppShell } from "@/components/app/shell";
import { OverviewView } from "@/components/views/overview-view";
import { InboxView } from "@/components/views/inbox-view";
import { AccountsView } from "@/components/views/accounts-view";
import { SettingsView } from "@/components/views/settings-view";
import { Skeleton } from "@/components/ui/skeleton";

function FullPageSkeleton() {
  return (
    <div className="min-h-screen flex flex-col" aria-busy="true" aria-label="Loading ReplyMate">
      <div className="flex-1 w-full max-w-5xl mx-auto px-4 py-16 space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-5 w-96 max-w-full" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const { data: session, status } = useSession();
  const view = useAppView((s) => s.view);
  const appTab = useAppView((s) => s.appTab);
  const goAuth = useAppView((s) => s.goAuth);
  const goAuthMode = useAppView((s) => s.goAuth);

  // Mail links (?verify=token / ?reset=token) land on / with a one-time token.
  // Prefill the auth view, then clean the URL so the token is not re-consumed on refresh.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verify = params.get("verify");
    const reset = params.get("reset");
    if (verify) goAuthMode("verify", verify);
    else if (reset) goAuthMode("reset", reset);
    if (verify || reset) window.history.replaceState({}, "", "/");
  }, [goAuthMode]);

  if (status === "loading") return <FullPageSkeleton />;

  if (session?.user) {
    return (
      <AppShell>
        {appTab === "overview" && <OverviewView />}
        {appTab === "inbox" && <InboxView />}
        {appTab === "accounts" && <AccountsView />}
        {appTab === "settings" && <SettingsView />}
      </AppShell>
    );
  }

  return view === "auth" ? <AuthView /> : <LandingView onGetStarted={() => goAuth("signup")} />;
}
