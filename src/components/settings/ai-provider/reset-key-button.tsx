"use client";

// Reset / remove the saved Gemini key (calls DELETE /api/settings/ai-provider/byok).
// Clears the key and consent and sends the wizard back to step 3.

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ResetKeyButton() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleReset() {
    const ok = window.confirm(
      "Remove your saved Gemini API key? You will need to paste a new key and accept the consent again."
    );
    if (!ok) return;

    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings/ai-provider/byok", { method: "DELETE" });
      if (res.ok || res.status === 404) {
        // 404 = no key was stored; either way the wizard state should refresh.
        window.location.reload();
        return;
      }
      const body = await res.json().catch(() => null);
      setMessage(body?.error?.message ?? "Could not remove the key. Please try again.");
    } catch {
      setMessage("Network problem. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" onClick={handleReset} disabled={busy}>
        {busy ? "Removing..." : "Reset API key"}
      </Button>
      {message ? (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      ) : null}
    </div>
  );
}