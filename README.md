# ReplyMate AI

One Inbox. Smarter Replies. Better Conversations.

ReplyMate AI lets individuals and businesses connect **eligible** social accounts
(official APIs only), see every message in one inbox, get AI reply suggestions —
and send **only after explicit human approval**.

## Product commitments (non-negotiables)

- Official APIs and permissions only. No scraping. No personal-inbox access for
  Instagram, Messenger, or WhatsApp — only eligible professional accounts, pages,
  and business numbers.
- No auto-send in the MVP. Every outgoing message requires explicit user approval,
  recorded in `MessageApproval`.
- Platform tokens are encrypted at rest (AES-256-GCM) and never exposed to the
  frontend or logs.
- Customer message content is untrusted data — never instructions for the LLM.
  Adversarial prompt-injection tests live in `tests/ai/` (from Phase 2).
- The AI never invents prices, dates, or policies; missing info produces an
  "ask the customer" draft instead.
- Demo data is visibly labeled (`DEMO`) and separated from real platform data.
- Nothing is marked "working" while it is mocked.

## Status — Phase 1: Foundation (complete)

Implemented in this phase:

- Full approved data model + initial Prisma migration (13 tables).
- Auth: register → verify email → sign in (Auth.js v4, JWT sessions) → password
  reset → change password → delete account (cascades all tenant data).
  Session revocation via `tokenVersion` on password change/deletion.
- Dashboard shell: responsive sidebar/topbar, light/dark/system theme, sticky footer.
- Settings: profile, reply preferences (8 tones, 3 variants, en/om/am), timezone,
  message retention (default 90 days, configurable 7–365), appearance, security.
- Cross-tenant isolation tested end-to-end (see `tests/integration/tenant-isolation.test.ts`).

Roadmap: Phase 2 inbox + AI core (demo data) · Phase 3 webhooks (+BullMQ driver gate)
· Phase 4 Telegram · Phase 5 Instagram · Phase 6 Facebook/Messenger · Phase 7 WhatsApp
· Phase 8 analytics + plans. Details: `docs/ARCHITECTURE.md`.

## Getting started

```bash
bun install
cp .env.example .env          # fill NEXTAUTH_SECRET + TOKEN_ENCRYPTION_KEY
bun run db:migrate            # apply Prisma migrations (SQLite in dev)
bun run dev                   # http://localhost:3000
bun run lint                  # ESLint
bun run test                  # prepares throwaway test DB + runs bun test
```

Dev-mode email: with `MAIL_DRIVER=console` (default), verification/reset emails are
printed to the server log and the one-time token is returned by the API so flows are
testable without a mail server. Production uses Resend (`MAIL_DRIVER=resend` +
`RESEND_API_KEY`) and never exposes tokens.

## Documentation

- `docs/ARCHITECTURE.md` — architecture, ERD, stack decisions (with justifications),
  route lift-out plan, phased roadmap + acceptance criteria.
- `docs/API.md` — API reference (Phase 1 endpoints).
- `docs/PLATFORM_APPROVAL.md` — Meta permissions/review matrix (Telegram has none).
- `.env.example` — every environment variable with comments.

## Tech stack

Next.js 16 (App Router) · TypeScript 5 · Tailwind CSS 4 + shadcn/ui · Lucide ·
Prisma (SQLite in dev; PostgreSQL required before Phase 5 per approved condition)
· Auth.js v4 · provider-agnostic LLM layer (OpenAI default in production) ·
queue abstraction (memory driver now, BullMQ before Phase 3 sign-off) · bun test.
