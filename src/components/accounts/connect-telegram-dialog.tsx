"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected: () => void;
}

export function ConnectTelegramDialog({ open, onOpenChange, onConnected }: Props) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConnect() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/integrations/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botToken: token.trim() }),
      });
      if (res.ok) {
        setToken("");
        onOpenChange(false);
        onConnected();
        return;
      }
      const body = await res.json().catch(() => null);
      setError(body?.error?.message ?? "Could not connect the bot. Please try again.");
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect a Telegram bot</DialogTitle>
          <DialogDescription>
            People message your bot, not your personal Telegram account.
          </DialogDescription>
        </DialogHeader>

        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Open Telegram and search for <b>@BotFather</b>.</li>
          <li>Send <b>/newbot</b> and choose a name and a username ending in &quot;bot&quot;.</li>
          <li>Copy the token BotFather gives you (it looks like 123456789:ABC...).</li>
          <li>Paste it below. Never share it with anyone.</li>
        </ol>

        <Input
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste your bot token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />

        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}

        <Button onClick={handleConnect} disabled={busy || token.trim().length < 20}>
          {busy ? "Checking with Telegram..." : "Connect bot"}
        </Button>
        <p className="text-xs text-muted-foreground">
          The token is checked with Telegram, then stored encrypted. It is never shown again.
        </p>
      </DialogContent>
    </Dialog>
  );
}