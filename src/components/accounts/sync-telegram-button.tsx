"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function SyncTelegramButton() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/integrations/telegram/sync", { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setNote(body?.error?.message ?? "Could not check for messages.");
        return;
      }
      const d = body?.data;
      const problem = Array.isArray(d?.problems) && d.problems.length > 0 ? " " + d.problems[0] : "";
      setNote(`${d?.saved ?? 0} new message(s).${problem}`);
    } catch {
      setNote("Network problem. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex items-center gap-2">
      <Button size="sm" variant="outline" onClick={run} disabled={busy}>
        {busy ? "Checking..." : "Check for messages"}
      </Button>
      {note ? (
        <span role="status" className="text-xs text-muted-foreground">
          {note}
        </span>
      ) : null}
    </span>
  );
}