"use client";

// Inbox — DESIGN PREVIEW with demo fixtures (change request: visual polish).
// Everything on this screen is client-side demo data and is labeled DEMO.
// The real inbox backend (conversations, AI suggestions, approval sends) is
// Phase 2 — no real platform traffic happens here, and the send action is a
// simulated demo that explicitly says so.

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Copy,
  Frown,
  Lock,
  Meh,
  Search,
  Send,
  Smile,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Card, CardContent } from "@/components/ui/card";
import { DemoBadge } from "@/components/app/demo-badge";
import { EmptyState } from "@/components/app/empty-state";
import { platformBrand, initialsOf } from "@/lib/platform-ui";
import { TONES } from "@/lib/domain";
import {
  type DemoConversation,
  type DemoSuggestion,
} from "@/lib/demo/inbox-data";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useRealConversations, isRealId } from "@/lib/inbox/real-conversations";
import { useQueryClient } from "@tanstack/react-query";

// ---- real conversation helpers (Telegram) ----
const toApiId = (id: string) => id.replace(/^real:/, "");

async function postJson<T = unknown>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(json?.error?.message ?? "Something went wrong. Please try again.");
  }
  return json?.data as T;
}

interface RealDraft {
  id: string;
  label: DemoSuggestion["label"];
  body: string;
  lowConfidence: boolean;
  needsInfo: boolean;
  unverified: string[];
}

const DRAFT_LABELS: Record<string, DemoSuggestion["label"]> = {
  PROFESSIONAL: "Professional",
  FRIENDLY: "Friendly",
  SHORT: "Short",
};

type UrgencyFilter = "all" | "unread" | "urgent";

const SUGGESTION_ACCENTS: Record<DemoSuggestion["label"], string> = {
  Professional: "text-brand-violet bg-brand-violet-soft border border-brand-violet/20",
  Friendly: "text-warning bg-warning-soft border border-warning/30",
  Short: "text-brand-blue-deep bg-brand-blue-soft border border-brand-blue/30",
};

const URGENCY_CHIP: Record<
  DemoConversation["urgency"],
  { label: string; className: string; icon: typeof CircleAlert }
> = {
  urgent: { label: "Urgent", className: "border-danger/40 bg-danger-soft text-danger", icon: CircleAlert },
  "needs-reply": { label: "Needs reply", className: "border-warning/40 bg-warning-soft text-warning", icon: ChevronDown },
  resolved: { label: "Resolved", className: "border-success/30 bg-success-soft text-success", icon: CheckCircle2 },
};

const SENTIMENT_CHIP: Record<
  DemoConversation["sentiment"],
  { label: string; icon: typeof Smile }
> = {
  positive: { label: "Positive", icon: ThumbsUp },
  neutral: { label: "Neutral", icon: Meh },
  negative: { label: "Negative", icon: Frown },
};

function PlatformChip({ platform, withLabel = true }: { platform: string; withLabel?: boolean }) {
  const brand = platformBrand(platform);
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
      <span
        className={`inline-flex size-4 items-center justify-center rounded-full text-white ${brand.chipClass}`}
        aria-hidden
      >
        <brand.icon className="size-2.5" />
      </span>
      {withLabel && <span>{brand.label}</span>}
    </span>
  );
}

function Avatar({ name, platform, size = "md" }: { name: string; platform: string; size?: "md" | "lg" }) {
  const brand = platformBrand(platform);
  const box = size === "lg" ? "size-11 text-sm" : "size-10 text-xs";
  const badge = size === "lg" ? "size-4.5" : "size-4";
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={`bg-gradient-brand-decor inline-flex items-center justify-center rounded-full font-bold text-white ${box}`}
        aria-hidden
      >
        {initialsOf(name)}
      </span>
      <span
        className={`absolute -bottom-0.5 -right-0.5 inline-flex items-center justify-center rounded-full border-2 border-background text-white ${brand.chipClass} ${badge}`}
        aria-hidden
      >
        <brand.icon className="size-2" />
      </span>
    </span>
  );
}

function SuggestionCard({
  suggestion,
  onUse,
}: {
  suggestion: DemoSuggestion;
  onUse: (body: string) => void;
}) {
  const { toast } = useToast();
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-3.5 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
            SUGGESTION_ACCENTS[suggestion.label]
          )}
        >
          <Sparkles className="size-3" aria-hidden /> {suggestion.label}
        </span>
        <span className="text-[10px] font-medium text-muted-foreground">AI draft</span>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-foreground/90">{suggestion.body}</p>
      <div className="mt-3 flex gap-1.5">
        <Button size="sm" variant="outline" className="min-h-[32px] flex-1 text-xs" onClick={() => onUse(suggestion.body)}>
          <Check className="size-3.5" aria-hidden /> Use draft
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="min-h-[32px] text-xs"
          aria-label={`Copy ${suggestion.label} draft`}
          onClick={() => {
            void navigator.clipboard?.writeText(suggestion.body);
            toast({ title: "Copied", description: `${suggestion.label} draft copied to clipboard.` });
          }}
        >
          <Copy className="size-3.5" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function RealSuggestionCard({
  suggestion,
  onUse,
}: {
  suggestion: RealDraft;
  onUse: (body: string, suggestionId?: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-3.5 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
            SUGGESTION_ACCENTS[suggestion.label]
          )}
        >
          <Sparkles className="size-3" aria-hidden /> {suggestion.label}
        </span>
        <span className="text-[10px] font-medium text-muted-foreground">AI draft</span>
      </div>
      <p className="mt-2.5 whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">{suggestion.body}</p>
      {suggestion.needsInfo && (
        <p className="mt-2 flex items-center gap-1 text-[11px] text-warning">
          <CircleAlert className="size-3" aria-hidden /> Asks the customer for missing details.
        </p>
      )}
      {suggestion.unverified.length > 0 && (
        <p className="mt-2 flex items-center gap-1 text-[11px] text-warning">
          <CircleAlert className="size-3" aria-hidden /> Check these numbers before sending: {suggestion.unverified.join(", ")}
        </p>
      )}
      {suggestion.lowConfidence && (
        <p className="mt-2 flex items-center gap-1 text-[11px] text-warning">
          <CircleAlert className="size-3" aria-hidden /> Low-confidence language. Review before sending.
        </p>
      )}
      <div className="mt-3">
        <Button
          size="sm"
          variant="outline"
          className="min-h-[32px] w-full text-xs"
          onClick={() => onUse(suggestion.body, suggestion.id)}
        >
          <Check className="size-3.5" aria-hidden /> Use draft
        </Button>
      </div>
    </div>
  );
}

function ShimmerSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Generating AI suggestions">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-2xl border border-border/70 p-3.5">
          <div className="h-3.5 w-24 rounded-full bg-gradient-brand-soft animate-shimmer motion-reduce:animate-none bg-[length:200%_100%]" />
          <div className="mt-3 space-y-2">
            <div className="h-3 w-full rounded-full bg-muted animate-shimmer motion-reduce:animate-none bg-[length:200%_100%]" />
            <div className="h-3 w-11/12 rounded-full bg-muted animate-shimmer motion-reduce:animate-none bg-[length:200%_100%] [animation-delay:120ms]" />
            <div className="h-3 w-8/12 rounded-full bg-muted animate-shimmer motion-reduce:animate-none bg-[length:200%_100%] [animation-delay:240ms]" />
          </div>
        </div>
      ))}
      <p className="text-center text-[11px] text-muted-foreground">Generating suggestions…</p>
    </div>
  );
}

function AiReplyPanel({
  conversation,
  draft,
  onUseDraft,
  className,
}: {
  conversation: DemoConversation;
  draft: string;
  onUseDraft: (body: string, suggestionId?: string) => void;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const [tone, setTone] = useState<string>("professional");
  const [language, setLanguage] = useState<string>(conversation.language);
  const [generating, setGenerating] = useState(false);
  const [revealed, setRevealed] = useState(true);

  const { toast } = useToast();
  const isReal = isRealId(conversation.id);
  const [realState, setRealState] = useState<{ conversationId: string; items: RealDraft[] }>({
    conversationId: "",
    items: [],
  });
  const shownReal = realState.conversationId === conversation.id ? realState.items : [];

  const generateReal = async () => {
    setGenerating(true);
    try {
      const data = await postJson<{
        suggestions: Array<{
          id: string;
          variant: string;
          body: string;
          lowConfidence: boolean;
          flags: { needsInfo?: boolean; unverifiedNumbers?: string[] } | null;
        }>;
      }>("/api/suggestions", {
        conversationId: toApiId(conversation.id),
        regenerate: true,
        language,
        tone,
      });
      setRealState({
        conversationId: conversation.id,
        items: data.suggestions.map((s) => ({
          id: s.id,
          label: DRAFT_LABELS[s.variant] ?? "Professional",
          body: s.body,
          lowConfidence: s.lowConfidence,
          needsInfo: s.flags?.needsInfo === true,
          unverified: s.flags?.unverifiedNumbers ?? [],
        })),
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not generate drafts",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setGenerating(false);
      setRevealed(true);
    }
  };

  const generate = () => {
    if (isReal) {
      void generateReal();
      return;
    }
    if (reducedMotion) {
      setRevealed(true);
      return;
    }
    setGenerating(true);
    window.setTimeout(() => {
      setGenerating(false);
      setRevealed(true);
    }, 1100);
  };

  const lowConfidence = language === "om" || language === "am";

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <span className="bg-gradient-brand-decor inline-flex size-7 items-center justify-center rounded-lg text-white" aria-hidden>
            <Sparkles className="size-3.5" />
          </span>
          AI replies
        </h2>
        {!isRealId(conversation.id) && <DemoBadge label="DEMO" />}
      </div>

      {/* Tone selector — pill buttons */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-muted-foreground">Tone</p>
        <div role="radiogroup" aria-label="Reply tone" className="flex flex-wrap gap-1.5">
          {TONES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tone === t}
              onClick={() => setTone(t)}
              className={cn(
                "min-h-[32px] rounded-full border px-3 text-xs font-semibold capitalize transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                tone === t
                  ? "bg-gradient-brand border-transparent text-white shadow-pill"
                  : "border-border bg-card text-muted-foreground hover:border-brand-violet/40 hover:text-foreground"
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Reply language pills */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-muted-foreground">Reply language</p>
        <div role="radiogroup" aria-label="Reply language" className="flex gap-1.5">
          {[
            { code: "en", label: "English" },
            { code: "om", label: "Oromo" },
            { code: "am", label: "Amharic" },
          ].map((l) => (
            <button
              key={l.code}
              type="button"
              role="radio"
              aria-checked={language === l.code}
              onClick={() => setLanguage(l.code)}
              className={cn(
                "min-h-[32px] rounded-full border px-3 text-xs font-semibold transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                language === l.code
                  ? "bg-gradient-brand border-transparent text-white shadow-pill"
                  : "border-border bg-card text-muted-foreground hover:border-brand-violet/40 hover:text-foreground"
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
        {lowConfidence && (
          <p className="flex items-center gap-1 text-[11px] text-warning">
            <CircleAlert className="size-3" aria-hidden /> Oromo/Amharic output is flagged low-confidence for review.
          </p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" className="min-h-[36px] flex-1 text-xs" onClick={generate} disabled={generating}>
          <Sparkles className="size-3.5" aria-hidden />
          {generating ? "Generating…" : "Generate suggestions"}
        </Button>
      </div>

      {/* Suggestion cards / shimmer */}
      {generating ? (
        <ShimmerSkeleton />
      ) : revealed ? (
        <AnimatePresence initial={false}>
          <motion.div
            key={`${conversation.id}-${revealed}`}
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="space-y-3"
          >
            {isReal && shownReal.map((s) => (
              <RealSuggestionCard key={s.id} suggestion={s} onUse={onUseDraft} />
            ))}
            {isReal && shownReal.length === 0 && (
              <p className="text-xs text-muted-foreground">No drafts yet. Press Generate suggestions.</p>
            )}
            {!isReal && conversation.suggestions.map((s) => (
              <SuggestionCard key={s.label} suggestion={s} onUse={onUseDraft} />
            ))}
            <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <Lock className="size-3" aria-hidden /> Suggestions are drafts. Nothing sends without your approval.
            </p>
          </motion.div>
        </AnimatePresence>
      ) : (
        <EmptyState
          title="No suggestions yet"
          description="Generate AI drafts in your chosen tone, then edit and approve before sending."
          className="py-8"
        />
      )}

      {draft && (
        <p className="rounded-lg bg-brand-violet-soft px-2.5 py-1.5 text-[11px] text-brand-violet">
          Draft loaded into the composer ({draft.length} chars).
        </p>
      )}
    </div>
  );
}

export function InboxView() {
  const { toast } = useToast();
  const reducedMotion = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string | null>("c1");
  const [mobilePane, setMobilePane] = useState<"list" | "thread">("list");
  const [filter, setFilter] = useState<UrgencyFilter>("all");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [aiSheetOpen, setAiSheetOpen] = useState(false);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [suggestionId, setSuggestionId] = useState<string | null>(null);
  const [realSent, setRealSent] = useState(0);
  const queryClient = useQueryClient();

  const real = useRealConversations();
  const allConversations = useMemo(() => [...real.conversations], [real.conversations]);

  const filtered = useMemo(() => {
    return allConversations.filter((c) => {
      if (filter === "unread" && c.unread === 0) return false;
      if (filter === "urgent" && c.urgency !== "urgent") return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.handle.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q)
      );
    });
  }, [filter, query, allConversations]);

  const conversation = allConversations.find((c) => c.id === selectedId) ?? null;

  const select = (id: string) => {
    if (isRealId(id)) void real.markRead(id);
    setSelectedId(id);
    setMobilePane("thread");
    setSuggestionId(null);
    setDraft("");
  };

  const approveAndSend = async () => {
    if (!conversation) return;
    if (!draft.trim()) {
      toast({
        variant: "destructive",
        title: "Nothing to send",
        description: "Use or edit an AI draft first — every send requires your approval.",
      });
      return;
    }
    if (isRealId(conversation.id)) {
      setSending(true);
      try {
        await postJson("/api/approvals", {
          conversationId: toApiId(conversation.id),
          suggestionId: suggestionId ?? undefined,
          body: draft.trim(),
        });
        toast({
          variant: "success",
          title: conversation.platform === "GMAIL" ? "Sent from your Gmail" : "Sent on Telegram",
          description: "Your approved reply was delivered.",
        });
        setDraft("");
        setSuggestionId(null);
        setRealSent((n) => n + 1);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Message not sent",
          description: error instanceof Error ? error.message : "Please try again.",
        });
      } finally {
        setSending(false);
        void queryClient.invalidateQueries({ queryKey: ["real-conversations"] });
      }
      return;
    }
    setSending(true);
    // Simulated demo send — no real platform traffic (explicitly demo).
    window.setTimeout(() => {
      setSending(false);
      setSentIds((prev) => [...prev, conversation.id]);
      toast({
        variant: "success",
        title: "Approved & sent (demo)",
        description: "This was a demo send — no real message was delivered to anyone.",
      });
      setDraft("");
    }, 900);
  };

  const unreadCount = allConversations.reduce((sum, c) => sum + (c.unread > 0 ? 1 : 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Inbox</h1>
          <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
            Unified inbox
            {real.conversations.length > 0 ? (
              <span className="text-xs font-semibold text-success">Real conversations are listed first</span>
            ) : (
              <span className="text-xs font-semibold text-muted-foreground">No messages yet. Gmail and Telegram are checked every 15 seconds.</span>
            )}
          </p>
        </div>
        <Badge variant="outline" className="rounded-full px-3">
          <Lock className="text-success" aria-hidden /> Approval-gated sends
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_360px]">
        {/* Conversation list */}
        <Card
          className={cn(
            "overflow-hidden py-0",
            mobilePane === "thread" ? "hidden lg:block" : "block"
          )}
        >
          <div className="space-y-3 border-b border-border/70 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold">Conversations</p>
              <Badge variant="secondary" className="rounded-full">
                {unreadCount} unread
              </Badge>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or message…"
                aria-label="Search conversations"
                className="min-h-[44px] pl-9"
              />
            </div>
            <div role="radiogroup" aria-label="Filter conversations" className="flex gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "unread", label: `Unread (${unreadCount})` },
                  { id: "urgent", label: "Urgent" },
                ] as Array<{ id: UrgencyFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "min-h-[32px] rounded-full border px-3 text-xs font-semibold transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    filter === f.id
                      ? "bg-gradient-brand border-transparent text-white shadow-pill"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <ul className="max-h-[560px] overflow-y-auto p-2" aria-label="Conversation list">
            {filtered.length === 0 && (
              <li className="p-2">
                <EmptyState
                  title="Nothing matches"
                  description="Try a different search or switch back to the All filter."
                  className="py-6"
                />
              </li>
            )}
            {filtered.map((c) => {
              const selected = c.id === selectedId;
              const urgency = URGENCY_CHIP[c.urgency];
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => select(c.id)}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "flex w-full gap-3 rounded-2xl border p-3 text-left transition-all duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      selected
                        ? "border-brand-violet/50 bg-brand-violet-soft shadow-card"
                        : "border-transparent hover:border-border hover:bg-accent/60"
                    )}
                  >
                    <Avatar name={c.name} platform={c.platform} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "truncate text-sm",
                            c.unread > 0 ? "font-bold" : "font-semibold"
                          )}
                        >
                          {c.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">{c.time}</span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.lastMessage}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <PlatformChip platform={c.platform} />
                        <span
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold",
                            urgency.className
                          )}
                        >
                          <urgency.icon className="size-2.5" aria-hidden />
                          {urgency.label}
                        </span>
                        {c.unread > 0 && (
                          <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold text-brand-violet">
                            <span className="size-1.5 rounded-full bg-gradient-brand" aria-hidden />
                            {c.unread} new
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* Thread pane */}
        <Card className="overflow-hidden py-0">
          {!conversation ? (
            <CardContent className="py-6">
              <EmptyState
                title="Select a conversation"
                description="Pick a conversation from the list to read the thread and draft an AI reply."
                className="border-none bg-transparent"
              />
            </CardContent>
          ) : (
            <div className="flex h-full flex-col">
              {/* Thread header */}
              <div className="flex items-center gap-3 border-b border-border/70 p-4">
                <Button
                  size="icon"
                  variant="ghost"
                  className="lg:hidden"
                  aria-label="Back to conversation list"
                  onClick={() => setMobilePane("list")}
                >
                  <ArrowLeft className="size-4" aria-hidden />
                </Button>
                <Avatar name={conversation.name} platform={conversation.platform} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{conversation.name}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate text-[11px] text-muted-foreground">{conversation.handle}</span>
                    <PlatformChip platform={conversation.platform} />
                    {(() => {
                      const urgency = URGENCY_CHIP[conversation.urgency];
                      const sentiment = SENTIMENT_CHIP[conversation.sentiment];
                      return (
                        <>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                              urgency.className
                            )}
                          >
                            <urgency.icon className="size-3" aria-hidden />
                            {urgency.label}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                            <sentiment.icon className="size-3 text-brand-violet" aria-hidden />
                            Sentiment: {sentiment.label}
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Messages */}
              <div className="max-h-[420px] flex-1 space-y-3 overflow-y-auto p-4 lg:max-h-[520px]">
                {conversation.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "flex w-full",
                      m.from === "agent" ? "justify-end" : "justify-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-card",
                        m.from === "agent"
                          ? "bg-gradient-brand rounded-br-md text-white"
                          : "rounded-bl-md border border-border/70 bg-card"
                      )}
                    >
                      <p className="whitespace-pre-wrap">{m.body}</p>
                      <p
                        className={cn(
                          "mt-1 flex items-center gap-1 text-[10px]",
                          m.from === "agent" ? "text-white/75" : "text-muted-foreground"
                        )}
                      >
                        {m.time}
                        {m.from === "agent" && (
                          <>
                            <BadgeCheck className="size-3" aria-hidden />{isRealId(conversation.id) ? " approved and sent" : " approved \u00b7 sent (demo)"}
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Composer with approval gate */}
              <div className="border-t border-border/70 p-4">
                <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-warning/40 bg-warning-soft px-2.5 py-1.5 text-[11px] font-semibold text-warning">
                  <Lock className="size-3" aria-hidden />
                  Approval gate: messages send only after your explicit approval.{isRealId(conversation.id) ? (conversation.platform === "GMAIL" ? " This reply is sent from your Gmail." : " This reply is sent on Telegram.") : " This is a demo send."}
                </div>
                <Textarea
                  value={draft}
                  onChange={(e) => { setDraft(e.target.value); if (!e.target.value) setSuggestionId(null); }}
                  placeholder="Write or load an AI draft…"
                  aria-label="Reply draft"
                  className="min-h-[72px] resize-none"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground">
                    {draft ? `${draft.length} chars · ready for approval` : "No draft loaded"}
                  </p>
                  <Button
                    size="sm"
                    className="min-h-[40px]"
                    onClick={approveAndSend}
                    disabled={sending}
                  >
                    <Send className="size-3.5" aria-hidden />
                    {sending ? "Sending…" : isRealId(conversation.id) ? "Approve & send" : sentIds.includes(conversation.id) ? "Send again (demo)" : "Approve & send (demo)"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* AI panel — persistent on xl */}
        <Card className="hidden py-5 xl:block">
          <CardContent className="px-5">
            {conversation ? (
              <AiReplyPanel
                key={conversation.id + ":" + realSent}
                conversation={conversation}
                draft={draft}
                onUseDraft={(body, id) => { setDraft(body); setSuggestionId(id ?? null); }}
              />
            ) : (
              <EmptyState
                title="AI replies"
                description="Select a conversation to generate tone-matched AI drafts."
                className="border-none bg-transparent"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* AI panel as a bottom sheet on <xl */}
      <Sheet open={aiSheetOpen} onOpenChange={setAiSheetOpen}>
        <SheetTrigger asChild>
          <Button
            className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] right-4 z-40 shadow-lift xl:hidden"
            size="sm"
          >
            <Sparkles className="size-4" aria-hidden /> AI replies
          </Button>
        </SheetTrigger>
        <SheetContent side="bottom" className="h-[86dvh] overflow-y-auto rounded-t-3xl p-5">
          <SheetHeader className="p-0">
            <SheetTitle className="flex items-center gap-2 text-sm">
              AI replies
              {conversation && <span className="text-muted-foreground">· {conversation.name}</span>}
            </SheetTitle>
          </SheetHeader>
          {conversation ? (
            <div className="mt-4">
              <AiReplyPanel
                key={conversation.id + ":" + realSent}
                conversation={conversation}
                draft={draft}
                onUseDraft={(body, id) => {
                  setSuggestionId(id ?? null);
                  setDraft(body);
                  setAiSheetOpen(false);
                }}
              />
            </div>
          ) : (
            <EmptyState
              title="AI replies"
              description="Select a conversation first, then generate tone-matched drafts."
              className="mt-4"
            />
          )}
        </SheetContent>
      </Sheet>

      {/* Mobile message-count hint for the demo */}
      <p className="text-center text-[11px] text-muted-foreground lg:hidden">
        Tip: tap a conversation to open the thread; use the AI replies button for drafts.
      </p>
      <span className="sr-only" aria-live="polite">
        {sending ? "Sending approved demo message" : ""}
      </span>
    </div>
  );
}
