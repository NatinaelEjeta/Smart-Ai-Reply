"use client";

// Settings: profile, reply preferences (Phase 2 defaults), appearance, security,
// danger zone. All changes hit validated APIs; every action has loading + error +
// success feedback.

import { useState } from "react";
import { signOut } from "next-auth/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Monitor, Moon, RefreshCw, Sun, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useTheme } from "next-themes";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError, apiFetch, patchJson, postJson } from "@/lib/api-client";
import { TONES, VARIANTS, REPLY_LANGUAGES } from "@/lib/domain";
import { TIMEZONES } from "@/lib/timezones";
import { AiStatusCard } from "@/components/app/ai-status-card";
import { ByokWizard } from "@/components/settings/ai-provider/byok-wizard";

interface SettingsResponse {
  user: { id: string; email: string; name?: string | null; emailVerified: boolean };
  preference: {
    defaultTone: string;
    defaultVariant: string;
    defaultReplyLanguage: string;
    timezone: string;
    theme: string;
    aiAutoSuggest: boolean;
    retentionDays: number;
  } | null;
  plan: string;
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function ProfileSection({ data }: { data: SettingsResponse }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState(data.user.name ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (name.trim().length < 1) {
      toast({ variant: "destructive", title: "Name cannot be empty" });
      return;
    }
    setSaving(true);
    try {
      await patchJson("/api/settings", { profile: { name: name.trim() } });
      await qc.invalidateQueries({ queryKey: ["settings"] });
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast({ title: "Profile saved" });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not save profile",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profile</CardTitle>
        <CardDescription>
          {data.user.email} · Email verified: {data.user.emailVerified ? "Yes" : "No"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="settings-name">Display name</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="settings-name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
            <Button onClick={save} disabled={saving} className="min-h-[44px] sm:w-28">
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Save
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PreferencesSection({ data }: { data: SettingsResponse }) {
  const p = data.preference;
  const { toast } = useToast();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [tone, setTone] = useState(p?.defaultTone ?? "professional");
  const [variant, setVariant] = useState(p?.defaultVariant ?? "PROFESSIONAL");
  const [language, setLanguage] = useState(p?.defaultReplyLanguage ?? "en");
  const [timezone, setTimezone] = useState(p?.timezone ?? "UTC");
  const [retentionDays, setRetentionDays] = useState(String(p?.retentionDays ?? 90));
  const [autoSuggest, setAutoSuggest] = useState(p?.aiAutoSuggest ?? true);

  const save = async () => {
    const days = Number(retentionDays);
    if (!Number.isInteger(days) || days < 7 || days > 365) {
      toast({
        variant: "destructive",
        title: "Invalid retention",
        description: "Retention must be between 7 and 365 days.",
      });
      return;
    }
    setSaving(true);
    try {
      await patchJson("/api/settings", {
        preferences: {
          defaultTone: tone,
          defaultVariant: variant,
          defaultReplyLanguage: language,
          timezone,
          retentionDays: days,
          aiAutoSuggest: autoSuggest,
        },
      });
      await qc.invalidateQueries({ queryKey: ["settings"] });
      toast({ title: "Preferences saved" });
    } catch (error) {
      const message =
        error instanceof ApiClientError && error.details?.length
          ? error.details.map((d) => `${d.path}: ${d.message}`).join(", ")
          : error instanceof Error
            ? error.message
            : undefined;
      toast({ variant: "destructive", title: "Could not save preferences", description: message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Reply preferences</CardTitle>
        <CardDescription>
          Defaults for the Phase 2 AI assistant. Applied per conversation once the inbox ships.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="pref-tone">Default tone</Label>
            <Select value={tone} onValueChange={setTone}>
              <SelectTrigger id="pref-tone" aria-label="Default tone">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72 overflow-y-auto">
                {TONES.map((t) => (
                  <SelectItem key={t} value={t} className="capitalize">
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pref-variant">Default variant</Label>
            <Select value={variant} onValueChange={setVariant}>
              <SelectTrigger id="pref-variant" aria-label="Default variant">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VARIANTS.map((v) => (
                  <SelectItem key={v} value={v} className="capitalize">
                    {v.toLowerCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pref-language">Reply language</Label>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger id="pref-language" aria-label="Reply language">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REPLY_LANGUAGES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>
                    {l.name}
                    {l.lowResource ? " (flagged if unsure)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="pref-timezone">Timezone</Label>
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger id="pref-timezone" aria-label="Timezone">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72 overflow-y-auto">
                {TIMEZONES.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pref-retention">Message retention (days)</Label>
            <Input
              id="pref-retention"
              type="number"
              min={7}
              max={365}
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Message content older than this is permanently deleted (default 90). Suggestion
              metadata is retained for product analytics without message bodies.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-md border p-3">
          <div>
            <Label htmlFor="pref-autosuggest" className="text-sm font-medium">
              Auto-generate suggestions
            </Label>
            <p className="text-xs text-muted-foreground">
              Draft reply suggestions automatically when new messages arrive.
            </p>
          </div>
          <Switch
            id="pref-autosuggest"
            checked={autoSuggest}
            onCheckedChange={setAutoSuggest}
            aria-label="Auto-generate suggestions"
          />
        </div>

        <Button onClick={save} disabled={saving} className="min-h-[44px]">
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Save preferences
        </Button>
      </CardContent>
    </Card>
  );
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const options = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Appearance</CardTitle>
        <CardDescription>Applies immediately to this device.</CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Theme" className="flex gap-2">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={theme === o.id}
              onClick={() => setTheme(o.id)}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors ${
                theme === o.id
                  ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-200"
                  : "bg-background hover:bg-accent"
              }`}
            >
              <o.icon className="size-4" aria-hidden /> {o.label}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function SecuritySection() {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  const schema = z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "At least 8 characters")
      .regex(/[A-Za-z]/, "Must contain a letter")
      .regex(/[0-9]/, "Must contain a number"),
  });

  const submit = async () => {
    const parsed = schema.safeParse({ currentPassword: current, newPassword: next });
    if (!parsed.success) {
      toast({
        variant: "destructive",
        title: "Check the form",
        description: parsed.error.issues[0]?.message,
      });
      return;
    }
    setSubmitting(true);
    try {
      await postJson("/api/account/change-password", parsed.data);
      toast({
        title: "Password changed",
        description: "All sessions were signed out. Sign in with your new password.",
      });
      await signOut({ redirect: false });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not change password",
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Change password</CardTitle>
        <CardDescription>Changing your password signs you out everywhere.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="current-password">Current password</Label>
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <Button onClick={submit} disabled={submitting} className="min-h-[44px]">
            {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Update password
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function DangerZoneSection() {
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [open, setOpen] = useState(false);

  const confirm = async () => {
    if (!password) {
      toast({ variant: "destructive", title: "Password is required" });
      return;
    }
    setDeleting(true);
    try {
      await postJson("/api/account/delete", { password });
      toast({
        title: "Account deleted",
        description: "All data has been removed permanently.",
      });
      await signOut({ redirect: false });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Could not delete account",
        description: error instanceof Error ? error.message : undefined,
      });
      setDeleting(false);
    }
  };

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TriangleAlert className="size-4 text-destructive" aria-hidden /> Danger zone
        </CardTitle>
        <CardDescription>
          Deleting your account permanently removes: your profile, connected accounts and tokens,
          conversations, messages, suggestions, approvals, labels, and usage history. This cannot
          be undone.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="min-h-[44px]">
              Delete account
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                This action is permanent and cannot be undone. Enter your password to confirm.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <Label htmlFor="delete-password">Password</Label>
              <Input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  confirm();
                }}
                disabled={deleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Delete permanently
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

export function SettingsView() {
  const q = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch<SettingsResponse>("/api/settings"),
  });

  if (q.isLoading) return <SettingsSkeleton />;

  if (q.isError || !q.data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <p className="text-sm text-destructive">
              Failed to load settings. {q.error instanceof Error && q.error.message}
            </p>
            <Button variant="outline" size="sm" onClick={() => q.refetch()}>
              <RefreshCw className="size-4" aria-hidden /> Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <Badge variant="outline">{q.data.plan}</Badge>
      </div>
      <ProfileSection data={q.data} />
      <Separator />
      <PreferencesSection data={q.data} />
      <Separator />
      <AiStatusCard />
      <Separator />
      {/* Settings > AI Provider — BYOK onboarding wizard (change request). */}
      <section aria-label="AI Provider setup">
        <ByokWizard />
      </section>
      <Separator />
      <AppearanceSection />
      <SecuritySection />
      <DangerZoneSection />
    </div>
  );
}
