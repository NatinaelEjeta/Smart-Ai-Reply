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
}

export function ConnectGmailDialog({ open, onOpenChange }: Props) {
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectUri =
    typeof window !== "undefined" ? `${window.location.origin}/api/integrations/gmail/callback` : "";

  async function handleConnect() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/integrations/gmail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: clientId.trim(), clientSecret: clientSecret.trim() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.data?.url) {
        setError(body?.error?.message ?? "Could not start the Google sign-in. Please try again.");
        return;
      }
      setClientSecret("");
      window.location.assign(body.data.url as string);
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const ready = clientId.trim().length > 10 && clientSecret.trim().length > 10;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect Gmail</DialogTitle>
          <DialogDescription>
            Replies are sent from your own Gmail address, only after you approve each one.
          </DialogDescription>
        </DialogHeader>

        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>In Google Cloud, enable the <b>Gmail API</b> and add your Gmail as a <b>Test user</b>.</li>
          <li>Create an <b>OAuth client ID</b> (Web application).</li>
          <li>
            Add this Authorized redirect URI: <b className="break-all">{redirectUri}</b>
          </li>
          <li>Paste the Client ID and Client secret below.</li>
        </ol>

        <Input
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="your-id.apps.googleusercontent.com"
          aria-label="Google Client ID"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
        />
        <Input
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="GOCSPX-your-secret"
          aria-label="Google Client secret"
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
        />

        {error ? (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : null}

        <Button onClick={handleConnect} disabled={busy || !ready}>
          {busy ? "Opening Google..." : "Continue to Google"}
        </Button>
        <p className="text-xs text-muted-foreground">
          The secret is stored encrypted and never shown again. Never share it with anyone.
        </p>
      </DialogContent>
    </Dialog>
  );
}