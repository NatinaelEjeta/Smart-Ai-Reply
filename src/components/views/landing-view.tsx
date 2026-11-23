"use client";

// Public landing view (visual design upgrade): gradient hero, brand icon
// chips, honest product copy unchanged — official APIs, human approval,
// demo data labeling, eligible-account requirements.

import {
  BadgeCheck,
  Inbox,
  ShieldCheck,
  Sparkles,
  Languages,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AppFooter } from "@/components/app/footer";
import { BrandLogo } from "@/components/app/brand-logo";
import { useAppView } from "@/stores/app-view";

const FEATURES = [
  {
    icon: Inbox,
    title: "One inbox",
    body: "Messages from your connected platforms in a single, searchable place. No tab-hopping.",
    chipClass: "bg-gradient-brand text-white",
  },
  {
    icon: Sparkles,
    title: "Smarter replies",
    body: "AI drafts replies in three variants and eight tones, with translation and grammar help.",
    chipClass: "bg-gradient-brand-soft text-brand-violet border border-brand-violet/20",
  },
  {
    icon: ShieldCheck,
    title: "You always approve",
    body: "Nothing is ever sent automatically. Every outgoing message requires your explicit approval.",
    chipClass: "bg-success-soft text-success border border-success/20",
  },
];

const TRUST = [
  { icon: BadgeCheck, text: "Official platform APIs and permissions only — no scraping" },
  { icon: Languages, text: "Replies in English, Afaan Oromo, and Amharic" },
  { icon: Lock, text: "Platform tokens encrypted at rest; never exposed to the browser" },
];

export function LandingView({ onGetStarted }: { onGetStarted?: () => void }) {
  const goAuth = useAppView((s) => s.goAuth);

  return (
    <div className="relative min-h-screen flex flex-col bg-background">
      {/* Decorative brand blobs (reduced-motion safe: animation gated). */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-blob motion-reduce:animate-none absolute -top-24 -left-24 size-96 rounded-full bg-brand-violet/10 blur-3xl" />
        <div className="animate-blob motion-reduce:animate-none absolute -top-10 right-0 size-80 rounded-full bg-brand-blue/10 blur-3xl [animation-delay:2s]" />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4">
          <BrandLogo />
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              className="min-h-[44px]"
              onClick={() => goAuth("signin")}
            >
              Sign in
            </Button>
            <Button className="min-h-[44px]" onClick={onGetStarted ?? (() => goAuth("signup"))}>
              Get started
            </Button>
          </div>
        </div>
      </header>

      <main className="relative flex-1">
        {/* Hero */}
        <section className="mx-auto w-full max-w-6xl px-4 pt-16 pb-10 text-center md:pt-24">
          <Badge variant="secondary" className="mb-4 rounded-full px-3">
            AI drafts · You approve · Nothing sends itself
          </Badge>
          <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight text-balance md:text-6xl">
            One Inbox. <span className="text-gradient-brand">Smarter Replies.</span>{" "}
            Better Conversations.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground text-balance">
            Connect your eligible social accounts through official APIs, see every message in one
            place, and get AI-suggested replies — sent only after you approve them.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" className="min-h-[48px] px-6" onClick={() => goAuth("signup")}>
              Create your account
            </Button>
            <Button size="lg" variant="outline" className="min-h-[48px] px-6" onClick={() => goAuth("signin")}>
              I already have one
            </Button>
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto w-full max-w-6xl px-4 py-8" aria-label="Features">
          <div className="grid gap-4 md:grid-cols-3">
            {FEATURES.map((f) => (
              <Card key={f.title} className="p-0 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lift">
                <CardHeader>
                  <span
                    className={`mb-1 inline-flex size-10 items-center justify-center rounded-xl ${f.chipClass}`}
                    aria-hidden
                  >
                    <f.icon className="size-5" />
                  </span>
                  <CardTitle className="text-base">{f.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">{f.body}</CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Trust / compliance */}
        <section className="mx-auto w-full max-w-6xl px-4 py-8" aria-label="How ReplyMate works">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">How ReplyMate works — and what it does not do</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm text-muted-foreground md:grid-cols-2">
              {TRUST.map((t) => (
                <div key={t.text} className="flex items-start gap-3">
                  <t.icon className="mt-0.5 size-4 shrink-0 text-brand-violet" aria-hidden />
                  <span>{t.text}</span>
                </div>
              ))}
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <span>
                  We support eligible professional accounts, business pages, and business numbers
                  only — personal inboxes are never accessed.
                </span>
              </div>
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-blue" aria-hidden />
                <span>
                  Demo data is clearly labeled and always separated from your real platform
                  conversations.
                </span>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <div className="relative mx-auto w-full max-w-6xl px-4">
        <AppFooter />
      </div>
    </div>
  );
}
