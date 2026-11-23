// Loads the user's REAL conversations and adapts them to the shape the inbox
// UI already renders (DemoConversation). Also pulls new Telegram messages every
// 15 seconds while the page is open (getUpdates polling, no public URL needed).

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import type { DemoConversation } from "@/lib/demo/inbox-data";

interface ApiConversation {
  id: string;
  channel: string;
  participantName: string | null;
  participantExternalId: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  messages: Array<{
    id: string;
    direction: "INBOUND" | "OUTBOUND";
    body: string;
    createdAt: string;
    status: string;
  }>;
}

const REAL_PREFIX = "real:";

/** True for conversations loaded from the database (not demo fixtures). */
export function isRealId(id: string): boolean {
  return id.startsWith(REAL_PREFIX);
}

function shortAgo(iso: string | null): string {
  if (!iso) return "";
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function clock(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toViewModel(c: ApiConversation): DemoConversation {
  const shown = c.messages.filter((m) => m.status !== "FAILED");
  const last = shown[shown.length - 1];
  const awaitingReply = !last || last.direction === "INBOUND";
  const name = c.participantName ?? "Unknown";
  return {
    id: REAL_PREFIX + c.id,
    platform: (c.channel === "GMAIL" ? "GMAIL" : "TELEGRAM") as DemoConversation["platform"],
    name,
    handle: c.channel === "GMAIL" ? (c.participantExternalId ?? "Gmail") : "Telegram",
    // Not analyzed yet: real urgency/sentiment/language detection needs the AI step.
    urgency: awaitingReply ? "needs-reply" : "resolved",
    sentiment: "neutral",
    unread: c.unreadCount,
    lastMessage: c.lastMessagePreview ?? "",
    time: shortAgo(c.lastMessageAt),
    language: "en",
    messages: shown.map((m) => ({
      id: m.id,
      from: m.direction === "INBOUND" ? "customer" : "agent",
      body: m.body,
      time: clock(m.createdAt),
    })),
    suggestions: [],
  };
}

export function useRealConversations() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["real-conversations"],
    queryFn: async () => {
      // Pull new Telegram messages first. A failed sync must not block the list.
      await Promise.all([
        fetch("/api/integrations/telegram/sync", { method: "POST" }).catch(() => null),
        fetch("/api/integrations/gmail/sync", { method: "POST" }).catch(() => null),
      ]);
      const data = await apiFetch<{ conversations: ApiConversation[] }>("/api/conversations");
      return data.conversations.map(toViewModel);
    },
    refetchInterval: 15_000,
  });

  async function markRead(conversationId: string) {
    await fetch("/api/conversations/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: conversationId.replace(REAL_PREFIX, "") }),
    }).catch(() => null);
    await qc.invalidateQueries({ queryKey: ["real-conversations"] });
  }

  return {
    conversations: q.data ?? [],
    isLoading: q.isLoading,
    isError: q.isError,
    refetch: q.refetch,
    markRead,
  };
}