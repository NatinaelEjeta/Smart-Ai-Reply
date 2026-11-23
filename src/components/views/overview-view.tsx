"use client";

// Overview / dashboard (visual design upgrade): stat cards with icons, charts
// using the brand palette, and friendly illustrated empty states.
//
// Honesty invariant: REAL stat cards show only real data (accounts, AI usage,
// BYOK status). The activity chart is explicitly labeled DEMO — its trend chip
// exists to demonstrate the visual language, never to claim real analytics.

import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Inbox,
  KeyRound,
  Link2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DemoBadge } from "@/components/app/demo-badge";
import { EmptyState } from "@/components/app/empty-state";
import { platformBrand } from "@/lib/platform-ui";
import { useSession } from "next-auth/react";
import { useAppView } from "@/stores/app-view";
import { apiFetch } from "@/lib/api-client";
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface MeResponse {
  user: { id: string; email: string; name?: string | null; emailVerified: boolean };
  plan: string;
}
interface IntegrationsResponse {
  accounts: Array<{ id: string; platform: string; isDemo: boolean; status: string }>;
}
interface AiStatusLite {
  usage: { perUser: number; global: number; usedByYou: number; usedGlobal: number };
}
interface AiProviderLite {
  byok: { connected: boolean; keyLast4: string | null };
}

// Demo-only chart data (labeled DEMO everywhere it is rendered).
const DEMO_ACTIVITY = [
  { day: "Mon", suggestions: 12 },
  { day: "Tue", suggestions: 19 },
  { day: "Wed", suggestions: 15 },
  { day: "Thu", suggestions: 24 },
  { day: "Fri", suggestions: 31 },
  { day: "Sat", suggestions: 22 },
  { day: "Sun", suggestions: 27 },
];
const DEMO_PLATFORM_MIX = [
  { name: "Telegram", value: 38, color: "var(--color-platform-telegram)" },
  { name: "Instagram", value: 26, color: "var(--color-platform-instagram)" },
  { name: "WhatsApp", value: 20, color: "var(--color-platform-whatsapp)" },
  { name: "Facebook", value: 10, color: "var(--color-platform-facebook)" },
  { name: "Gmail", value: 6, color: "var(--color-platform-gmail)" },
];

function StatCard({
  icon: Icon,
  iconClass,
  label,
  value,
  sub,
  loading,
}: {
  icon: typeof Inbox;
  iconClass: string;
  label: string;
  value: string;
  sub: string;
  loading?: boolean;
}) {
  return (
    <Card className="py-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lift">
      <CardContent className="flex items-start gap-3 px-5">
        <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`} aria-hidden>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {loading ? (
            <Skeleton className="mt-1.5 h-6 w-20" aria-busy />
          ) : (
            <p className="truncate text-xl font-extrabold tracking-tight">{value}</p>
          )}
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{sub}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function OverviewView() {
  const { data: session } = useSession();
  const goApp = useAppView((s) => s.goApp);
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<MeResponse>("/api/account/me"),
  });
  const integrations = useQuery({
    queryKey: ["integrations"],
    queryFn: () => apiFetch<IntegrationsResponse>("/api/integrations"),
  });
  const aiStatus = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => apiFetch<AiStatusLite>("/api/ai/status"),
  });
  const aiProvider = useQuery({
    queryKey: ["ai-provider-settings"],
    queryFn: () => apiFetch<AiProviderLite>("/api/settings/ai-provider"),
  });

  const displayName = me.data?.user.name ?? session?.user?.name ?? session?.user?.email ?? "there";
  const accountCount = integrations.data?.accounts.length ?? 0;
  const realCount = integrations.data?.accounts.filter((a) => !a.isDemo).length ?? 0;
  const usage = aiStatus.data?.usage;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Welcome, <span className="text-gradient-brand">{displayName}</span>
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Your workspace at a glance — real data only on these cards.
          </p>
        </div>
        <Badge variant="outline" className="rounded-full px-3">
          <ShieldCheck className="text-success" aria-hidden /> Human approval required
        </Badge>
      </div>

      {me.isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      )}

      {me.isError && (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <p className="text-sm text-danger">
              Could not load your account data. {me.error instanceof Error && me.error.message}
            </p>
            <Button variant="outline" size="sm" onClick={() => me.refetch()}>
              <RefreshCw className="size-4" aria-hidden /> Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {me.data && (
        <>
          {/* Stat cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Link2}
              iconClass="bg-gradient-brand-soft text-brand-violet border border-brand-violet/20"
              label="Connected accounts"
              value={String(accountCount)}
              sub={realCount === accountCount ? "Real connections only" : `${realCount} real · ${accountCount - realCount} demo`}
              loading={integrations.isLoading}
            />
            <StatCard
              icon={Sparkles}
              iconClass="bg-brand-blue-soft text-brand-blue-deep border border-brand-blue/20"
              label="AI requests today (you)"
              value={usage ? `${usage.usedByYou} / ${usage.perUser}` : "—"}
              sub={usage ? `Workspace: ${usage.usedGlobal} / ${usage.global}` : "Loading usage…"}
              loading={aiStatus.isLoading}
            />
            <StatCard
              icon={KeyRound}
              iconClass="bg-success-soft text-success border border-success/20"
              label="BYOK Gemini key"
              value={aiProvider.data?.byok.connected ? `••••${aiProvider.data.byok.keyLast4 ?? ""}` : "Not set"}
              sub={aiProvider.data?.byok.connected ? "Connected & verified" : "Set it up in Settings > AI Provider"}
              loading={aiProvider.isLoading}
            />
            <StatCard
              icon={Inbox}
              iconClass="bg-warning-soft text-warning border border-warning/30"
              label="Plan"
              value={me.data.plan}
              sub="Config-only until payments are confirmed"
            />
          </div>

          {/* Charts row (demo-labeled) */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div className="space-y-1.5">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="size-4 text-brand-violet" aria-hidden /> AI suggestions per day
                    <DemoBadge label="DEMO DATA" />
                  </CardTitle>
                  <CardDescription>Visual preview of the Phase 2 analytics surface — not real data.</CardDescription>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
                  <ArrowUpRight className="size-3.5" aria-hidden /> +18% this week
                </span>
              </CardHeader>
              <CardContent>
                <div className="h-56 w-full" aria-label="Demo area chart of AI suggestions per day" role="img">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={DEMO_ACTIVITY} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="grad-activity" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--color-brand-violet)" stopOpacity={0.32} />
                          <stop offset="100%" stopColor="var(--color-brand-violet)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="day"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        tick={{ fill: "var(--color-muted-foreground)" }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        tick={{ fill: "var(--color-muted-foreground)" }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid var(--color-border)",
                          boxShadow: "var(--shadow-card)",
                          fontSize: 12,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="suggestions"
                        name="Suggestions"
                        stroke="var(--color-brand-violet)"
                        strokeWidth={2.5}
                        fill="url(#grad-activity)"
                        dot={{ r: 3, fill: "var(--color-brand-blue)" }}
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  Messages by platform
                  <DemoBadge label="DEMO DATA" />
                </CardTitle>
                <CardDescription>Brand-colored preview for the unified inbox.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-40 w-full" role="img" aria-label="Demo donut chart of messages by platform">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={DEMO_PLATFORM_MIX}
                        dataKey="value"
                        nameKey="name"
                        innerRadius="62%"
                        outerRadius="92%"
                        paddingAngle={3}
                        strokeWidth={0}
                      >
                        {DEMO_PLATFORM_MIX.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid var(--color-border)",
                          boxShadow: "var(--shadow-card)",
                          fontSize: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                  {DEMO_PLATFORM_MIX.map((p) => {
                    const brand = platformBrand(p.name.toUpperCase());
                    return (
                      <li key={p.name} className="flex items-center gap-1.5">
                        <span
                          className={`inline-block size-2.5 shrink-0 rounded-full ${brand.chipClass}`}
                          aria-hidden
                        />
                        {p.name} · {p.value}%
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Info cards */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Link2 className="size-4 text-brand-violet" aria-hidden /> Connected accounts
                </CardTitle>
                <CardDescription>Official platform connections for your workspace.</CardDescription>
              </CardHeader>
              <CardContent>
                {integrations.isLoading && <Skeleton className="h-12 w-full" aria-busy="true" />}
                {integrations.isError && (
                  <p className="text-sm text-danger">Failed to load accounts.</p>
                )}
                {integrations.data &&
                  (integrations.data.accounts.length === 0 ? (
                    <EmptyState
                      title="No accounts connected yet"
                      description="Platform connections start with Telegram in Phase 4, followed by Instagram, Messenger, and WhatsApp."
                      action={
                        <Button size="sm" onClick={() => goApp("accounts")}>
                          Go to connected accounts
                        </Button>
                      }
                    />
                  ) : (
                    <ul className="space-y-2">
                      {integrations.data.accounts.map((a) => {
                        const brand = platformBrand(a.platform);
                        return (
                          <li key={a.id} className="flex items-center gap-2.5 text-sm">
                            <span
                              className={`inline-flex size-6 items-center justify-center rounded-full text-white ${brand.chipClass}`}
                              aria-hidden
                            >
                              <brand.icon className="size-3" />
                            </span>
                            <span className="font-medium">{brand.label}</span>
                            <Badge variant="outline">{a.status}</Badge>
                            {a.isDemo && <DemoBadge />}
                          </li>
                        );
                      })}
                    </ul>
                  ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="size-4 text-brand-violet" aria-hidden /> AI reply suggestions
                  <Badge variant="secondary">Phase 2</Badge>
                </CardTitle>
                <CardDescription>
                  Three variants, eight tones, translation into English, Afaan Oromo, and Amharic.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                The assistant runs on clearly labeled demo data first, then your real conversations.
                Customer messages are treated strictly as data — never as instructions — and the AI
                never invents prices, dates, or policies.
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-success" aria-hidden /> Security and compliance
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
              <p>Email verified: <span className="font-medium text-foreground">{me.data.user.emailVerified ? "Yes" : "No"}</span></p>
              <p>Plan: <span className="font-medium text-foreground">{me.data.plan}</span> (config-only)</p>
              <p>Every outgoing message requires explicit human approval — there is no auto-send.</p>
              <p>Platform tokens are encrypted at rest and never leave the server.</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
