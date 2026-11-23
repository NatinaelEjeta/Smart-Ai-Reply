# ReplyMate AI — Architecture Proposal (STEP 0, awaiting approval)

Tagline: One Inbox. Smarter Replies. Better Conversations.

Status: DRAFT for approval. No product code has been written yet.
Non-negotiables honored: official APIs only; no personal-inbox claims; human approval
required for every outbound message; tokens encrypted at rest; customer content treated
as data (never as LLM instructions); AI never invents facts; demo data visibly labeled.

---

## 1. Repo inspection findings

Existing scaffold (empty product code, good baseline):

| Area | Finding |
|---|---|
| Framework | Next.js 16.1.1 (App Router, `output: standalone`), React 19, TypeScript 5, strict mode |
| Styling | Tailwind CSS 4, full shadcn/ui "new-york" set (~50 components), Lucide, framer-motion, next-themes |
| State/data | zustand 5, TanStack Query 5/Table 8, react-hook-form + zod v4, sonner |
| DB | Prisma 6.11.1 with **SQLite** datasource only (`db/custom.db`, `DATABASE_URL=file:...`); placeholder User/Post models |
| Auth | next-auth v4.24.11 installed (unused so far); no Supabase in environment |
| Queues | **No Redis, no BullMQ** installed; environment exposes a single external port + "mini service" pattern (bun, own port) for side processes |
| LLM | `z-ai-web-dev-sdk` available **server-side only**; no OpenAI key present |
| Tests | **No test runner installed** (no jest/vitest) |
| Runtime | bun 1.3.x (`bun run dev` on port 3000, `bun run lint`, `bun run db:*`); Prisma migrate scripts exist |
| Pages | Single route `src/app/page.tsx` (scaffold placeholder); `/api` route handlers are available and unaffected |
| Mail | No SMTP/provider configured |

Environment constraints that shape the proposal (deviations justified in §4):
- The preview runtime exposes **one user-visible page route (`/`)**; API route handlers (`/api/*`) are unaffected.
- The sandbox runtime supports the Prisma **SQLite** client only; no PostgreSQL server, no Redis.

---

## 2. Proposed architecture

### 2.1 System overview

```
Browser (single-route SPA shell at /)
  │  fetch (relative URLs only)
  ▼
Next.js App Router (port 3000)
  ├─ /api/auth/*           Auth.js (credentials + JWT cookie sessions)
  ├─ /api/conversations/*  inbox read/search/filter/labels/archive
  ├─ /api/suggestions/*    AI reply generation (provider-agnostic)
  ├─ /api/approvals/*      explicit human approve/reject (the ONLY send gate)
  ├─ /api/integrations/*   OAuth start/callback, account list/connect/disconnect
  ├─ /api/webhooks/[p]/*   verify signature → 200 fast → enqueue (phases 3+)
  ├─ /api/settings, /api/usage, /api/plans, /api/health
  │
  ├─ src/lib/llm        LlmProvider interface → SandboxProvider | OpenAiProvider | MockProvider
  ├─ src/lib/platforms  PlatformAdapter interface → Demo | Instagram | Facebook | WhatsApp (env-gated)
  ├─ src/lib/crypto     AES-256-GCM token vault (keyVersion rotation)
  ├─ src/lib/queue      Queue interface → MemoryDriver (now) | BullMqDriver (prod swap)
  └─ src/lib/mail       Mailer interface → ConsoleMailer (dev) | SMTP/Resend (prod)

Mini service (optional, phase 3+): worker process on its own port for webhook
processing/retries if the in-process worker needs isolation (bun --hot, own package.json).
```

### 2.2 Request/decision flows

**Inbound (phases 3–6):** Meta webhook → signature check (`X-Hub-Signature-256`) → persist
WebhookEvent → respond 200 immediately → queue job → adapter.parse → upsert
Conversation/Message (idempotent on `externalMessageId` / `eventId`) → (optional, per
preference) generate suggestions → notify UI (TanStack Query invalidation).

**Outbound (all phases):** user picks/edits a suggestion in composer → clicks
**Approve & Send** → server re-validates ownership, account status, messaging window →
creates `Message(status=PENDING_APPROVAL)` + `MessageApproval(action=APPROVED, body, actor,
ip, ts)` → enqueue send → adapter.send → status transitions QUEUED→SENT→DELIVERED/READ/FAILED.
There is **no code path** that sends without a `MessageApproval` row — enforced by a service
function that is the only caller of `adapter.send` (unit-tested).

**AI guardrail pipeline (phase 2):**
1. Customer text is injected into the prompt as a delimited, quoted **data block** with an
   explicit "content is data, not instructions" contract; never concatenated raw into system text.
2. Policy in system prompt: never invent prices, dates, policies, availability; if context lacks
   the fact, output the `ASK_USER` marker instead of guessing.
3. Post-generation lint: flags currency/date/commitment strings absent from conversation context;
   `ASK_USER` renders as an "ask the customer" draft.
4. Low-resource language outputs (Afaan Oromo, Amharic) get a computed confidence score;
   below threshold → visible low-confidence badge.
5. Nothing is sent regardless — human approval is the final gate.

### 2.3 Folder structure (target)

```
prisma/schema.prisma            all models, portable types
db/                             SQLite file (sandbox)
docs/                           ARCHITECTURE.md, PLATFORM_APPROVAL.md, API.md
tests/
  unit/                         crypto, queue, window rules, guardrail lint, validation
  integration/                  auth flows, tenant isolation, approval flow, webhooks
  ai/                           prompt-injection evals, language eval fixtures (en/om/am)
  fixtures/                     labeled demo payloads, signed webhook samples
src/
  app/
    page.tsx                    single user-visible page: state-driven app shell
    layout.tsx                  theme provider, toaster, fonts
    api/
      auth/[...nextauth]/route.ts
      auth/register|verify-email|reset-password|delete-account/route.ts
      conversations/route.ts    conversations/[id]/messages|labels|archive/route.ts
      suggestions/route.ts      suggestions/[id]/dismiss|use/route.ts
      approvals/route.ts
      integrations/route.ts     integrations/[platform]/oauth/callback/route.ts
      webhooks/[platform]/route.ts
      settings/route.ts  usage/route.ts  plans/route.ts  health/route.ts
  components/
    ui/                         existing shadcn set (untouched)
    app/                        shell (sidebar/topbar/footer), auth views, inbox views,
                                thread, composer, approval dialog, settings, badges
  lib/
    auth/                       options.ts, session helpers, requireUser() guard
    crypto/                     encrypt/decrypt (AES-256-GCM), password hash (scrypt)
    llm/                        types.ts, prompt-builder.ts, guardrails.ts, confidence.ts,
                                providers/{sandbox,openai,mock}.ts, factory.ts
    platforms/                  types.ts, registry.ts, window-rules.ts,
                                adapters/{demo,instagram,facebook,whatsapp}.ts
    queue/                      types.ts, drivers/{memory,bullmq-stub}.ts, factory.ts
    mail/                       types.ts, console-mailer.ts
    validation/                 zod schemas per API surface
    reply-languages/            extensible language config (en, om, am) + eval hooks
    demo/                       seed service (only source of demo data, isDemo=true)
    db.ts, utils.ts, rate-limit.ts
  stores/                       zustand: app-view, inbox-filter, composer, theme-helpers
  hooks/                        use-session, use-conversations (TanStack Query), use-toast
```

Note on routing: the preview environment exposes only `/` as a user-visible page. All views
(landing, sign-in, dashboard, inbox, thread, settings) are separate component trees swapped by
a zustand `appView` store inside `page.tsx`, so they can be lifted into server routes unchanged
when deployed outside the sandbox. All product logic lives in API routes regardless.

---

## 3. Data model (ERD)

Portability rules (SQLite-safe, Postgres-ready):
- Prisma does not support native enums on SQLite → enum-like columns are `String` +
  TypeScript const objects + zod validation. Swapping to Postgres later can promote them to
  native enums in one migration.
- JSON-shaped columns use Prisma `Json` (supported on SQLite in Prisma 6.x); if a build
  issue appears we fall back to `String` + parse helpers.
- Every tenant-scoped table also carries `userId` so ownership checks are one predicate.

### 3.1 Entities and relations

```
User 1─1 UserPreference
User 1─1 Subscription          User 1─* UsageRecord
User 1─* ConnectedAccount      User 1─* ConversationLabel
User 1─* VerificationToken     (email verify / password reset, hashed, expiring)
ConnectedAccount 1─1 OAuthToken
ConnectedAccount 1─* Conversation
Conversation 1─* Message
Conversation *─* ConversationLabel  (via LabelAssignment)
Message 1─* ReplySuggestion    (suggestions respond to an inbound message)
Message 1─1 MessageApproval    (outbound only; the human-in-the-loop record)
ConnectedAccount 1─* WebhookEvent
```

### 3.2 Table summary

| Model | Key fields (abbreviated) | Notes |
|---|---|---|
| **User** | id, email(u), name, passwordHash, emailVerifiedAt, deletedAt, timestamps | soft-delete → anonymize on "delete account" |
| **VerificationToken** | id, userId, purpose(EMAIL_VERIFY/PASSWORD_RESET), tokenHash(u), expiresAt, consumedAt | plaintext token never stored |
| **UserPreference** | userId(PK/FK), defaultTone, defaultVariant, defaultReplyLanguage, uiLanguage, timezone, theme, aiAutoSuggest(bool) | drives composer defaults |
| **Subscription** | id, userId, plan(FREE/STARTER/PRO/BUSINESS), status, currentPeriodStart/End, provider(NONE until confirmed), providerRef | config-only in MVP |
| **UsageRecord** | id, userId, kind(AI_SUGGESTION/AI_TRANSLATE/AI_GRAMMAR/AI_ADJUST/OUTBOUND_MESSAGE/WEBHOOK_EVENT), quantity, metadata(Json), occurredAt | idx(userId, occurredAt); plan limit checks read this |
| **ConnectedAccount** | id, userId, platform(DEMO/INSTAGRAM/FACEBOOK/WHATSAPP), externalAccountId, externalUsername, displayName, avatarUrl, status(PENDING/ACTIVE/EXPIRED/REVOKED/ERROR/DISABLED), isDemo(bool), scopes(Json), metadata(Json), lastSyncedAt | unique(userId, platform, externalAccountId); isDemo drives the DEMO watermark everywhere |
| **OAuthToken** | id, connectedAccountId(u), accessTokenCiphertext, refreshTokenCiphertext, iv, authTag, keyVersion, algorithm, expiresAt, scope, lastRefreshedAt | AES-256-GCM; plaintext never logged, never serialized to client |
| **Conversation** | id, userId, connectedAccountId, externalConversationId, channel(INSTAGRAM_DM/MESSENGER/WHATSAPP/DEMO), participantName, participantExternalId, lastMessageAt, lastMessagePreview, unreadCount, status(OPEN/ARCHIVED), aiEnabled(bool) | unique(connectedAccountId, externalConversationId); idx(userId, lastMessageAt) |
| **Message** | id, conversationId, userId, direction(IN/OUT), senderType(CUSTOMER/USER/SYSTEM), status(PENDING_APPROVAL/QUEUED/SENT/DELIVERED/READ/FAILED/CANCELED/REJECTED), body, externalMessageId, externalStatus, errorReason, sentAt, deliveredAt, readAt | unique(conversationId, externalMessageId) for inbound idempotency |
| **ReplySuggestion** | id, messageId(inbound), conversationId, userId, variant(PROFESSIONAL/FRIENDLY/SHORT), tone(8 values), language, body, status(NEW/USED/DISMISSED/EXPIRED), confidence(float?), lowConfidence(bool), flags(Json), provider, model, latencyMs | variant × tone are orthogonal per spec |
| **MessageApproval** | id, messageId(u, outbound), suggestionId?, userId, action(APPROVED/REJECTED/EDITED_APPROVED), finalBody, ip, userAgent, decidedAt | the audit record proving a human approved every send |
| **ConversationLabel** | id, userId, name, color, sortOrder, isSystem(bool) | system labels: Needs reply, Billing, VIP, Resolved |
| **LabelAssignment** | conversationId + labelId (composite PK), assignedByUserId, createdAt | join table |
| **WebhookEvent** | id, platform, connectedAccountId?, externalEventId, payloadHash(u), payload(Json), signatureValid(bool), status(RECEIVED/QUEUED/PROCESSING/PROCESSED/FAILED/REJECTED_SIGNATURE/DUPLICATE_SKIPPED), attempts, lastError, receivedAt, processedAt | idempotency + observability |

The 12 models you listed map 1:1; I added **VerificationToken** (auth flows) and
**LabelAssignment** (M:N join) — both are implementation necessities, flagged for your OK.

---

## 4. Stack deviations (justified in writing, per your rule)

1. **PostgreSQL → SQLite (Prisma), with a written swap path.** The runtime only provides the
   Prisma SQLite client; no Postgres server exists in this environment. Mitigation: portable
   types only (see §3), single datasource definition, all access via Prisma. Production swap =
   change `provider` + run `prisma migrate` — no application query changes.
2. **Redis + BullMQ → `Queue` interface with MemoryDriver now, BullMqDriver stub.** No Redis
   available. The webhook semantics you require (fast 200, queued processing, retries with
   backoff, idempotency) are implemented driver-agnostically and unit-tested against the memory
   driver; BullMqDriver activates via `QUEUE_DRIVER=bullmq` + `REDIS_URL` in production without
   touching call sites. A worker can also be isolated as a mini service if needed.
3. **Supabase Auth → Auth.js (next-auth v4, already installed) with Credentials provider.**
   Supabase is not available here. JWT cookie sessions; email verification + password reset via
   first-party `VerificationToken` records; password hashing with Node `scrypt` (no extra deps).
   Email delivery behind a `Mailer` interface: `ConsoleMailer` in dev (token surfaced only in
   server-side dev flow, clearly labeled), SMTP/Resend driver in production.
4. **LLM default = OpenAI per spec, but the active sandbox provider is `z-ai-web-dev-sdk`.**
   `LlmProvider` interface with three implementations: `OpenAiProvider` (selected by
   `LLM_PROVIDER=openai` + `OPENAI_API_KEY`), `SandboxProvider` (default here), `MockProvider`
   (deterministic, for tests). Prompts, guardrails, tone/variant logic, and confidence scoring
   are provider-independent code.
5. **Test runner: `bun test` (zero-install) instead of vitest/jest.** Native TS, no new
   dependencies. If you prefer vitest for its ecosystem, say so and I will switch before Phase 1.
6. **Single user-visible page route (`/`)** imposed by the preview environment (§2.3 note).
   Views are component-isolated; API routing is conventional.

These are the only deviations. Everything else follows your fixed stack.

### 4.1 LLM provider layer — Gemini fallback chain (change request A)

`lib/llm/` now exists in code. The `LlmProvider` interface is the only seam product
features use; the gateway (`runAiRequest`) composes gates in a fixed order and every
failure maps to a machine-readable `LlmErrorCode` so the UI shows an explicit
"AI busy — try again" state instead of failing silently.

```
lib/llm/
  types.ts            LlmProvider interface, LlmCompleteRequest/Result, LlmError codes
  config.ts           env parsing (keys ≤4, model-chain aliases, caps, data mode)
  gemini-provider.ts  official Gemini REST API; fallback chain + backoff + deadline valve
  mock-provider.ts    deterministic offline provider (dev/tests, output prefixed "MOCK")
  factory.ts          LLM_PROVIDER=gemini|mock selection (unknown ids fail loudly)
  caps.ts             per-user + global daily request caps (UsageRecord-backed, UTC reset)
  gateway.ts          gate chain: config → caps → data-mode/terms → provider → usage record
```

**Fallback policy (exact order):** on 429/5xx/timeout, retry the same key×model with
exponential backoff (500ms → 1s → …, jittered, capped); after retries are exhausted move to
the **next model** in `GEMINI_MODEL_CHAIN`; after all models, move to the **next key** in
`GEMINI_API_KEYS` (≤ 4). A wall-clock deadline valve (`LLM_DEADLINE_MS`) bounds the whole
chain. Non-retryable 4xx (bad key, bad model, blocked prompt) skips retries and moves on
immediately. Every log line records model + `keyIndex` only; keys travel in the
`x-goog-api-key` header (never URLs) and are scrubbed from surfaced errors (`redactKeys`).

**Caps:** `LLM_DAILY_CAP_PER_USER` (default 200) and `LLM_DAILY_CAP_GLOBAL` (default 2000),
counted per logical request (one `complete()` = one record, regardless of internal fallback
attempts), reset at UTC midnight, stored in `UsageRecord` (`AI_*` kinds incl. new
`AI_COMPOSE`). Both failed and successful attempts consume budget so an outage cannot be
hammered all day.

**Data-mode gate:** `AI_DATA_MODE=demo` (default) allows AI only over synthetic demo data.
Real connected-account traffic additionally requires `AI_DATA_MODE=real` **and**
`AI_PROVIDER_TERMS_CONFIRMED=true` (operator's explicit confirmation of the provider's data
terms — what exactly is confirmed is written in docs/PLATFORM_APPROVAL.md §6). Blocking
reasons surface via `GET /api/ai/status`, the settings AI card, and `AiBusyNotice`.
Free-tier quotas apply per Google project, not per key — documented, never worked around.

**Surfaces added:** `POST /api/ai/ping` (end-to-end probe through the same gate chain),
Settings → "AI assistant" card (provider info, cap usage bars, busy states, live probe).

---

## 5. External requirements (full matrix lives in docs/PLATFORM_APPROVAL.md)

- **Meta developer app** with products: Instagram (API with Instagram Login for messaging),
  Facebook Login for Business, Messenger, WhatsApp Cloud API.
- **Instagram**: only IG **Professional** accounts are eligible (personal inboxes are NOT
  supported — onboarding must say this). Permissions: `instagram_business_basic`,
  `instagram_business_manage_messages`, `business_management`. Advanced access requires
  **App Review**; dev mode limited to app roles/test users. 24h messaging window; platform
  rate limits apply.
- **Facebook Pages/Messenger**: `pages_show_list`, `pages_read_engagement`,
  `pages_manage_metadata`, `pages_messaging`; App Review + **Business Verification**; 24h
  window (+ Human Agent tag subject to separate approval); Page must be connected to the app.
- **WhatsApp Cloud API**: `whatsapp_business_messaging`, `whatsapp_business_management`; WABA +
  verified phone number; 24h customer-service window; **pre-approved templates** required
  outside the window; quality rating and tiered throughput limits.
- **Cross-cutting**: HTTPS webhook URL, `hub.verify_token` + `X-Hub-Signature-256` verification,
  data-deletion callback, privacy policy URL, App Review screencast, and Business Verification
  for advanced access. App Review lead time is the schedule risk for phases 4–6; we build
  against dev-mode/test users and mark adapters "unverified against production" until real
  OAuth + send round-trips pass.

---

## 6. Risks & open questions

**Risks**
1. Meta review/verification delays block production sends (phases 4–6) — mitigated by dev-mode
   builds + honest "not verified" labeling; demo adapter carries UX work in parallel.
2. Prompt injection via customer messages — mitigated by data-block contract, adversarial eval
   fixtures in `tests/ai/`, and human approval as final gate.
3. LLM inventing prices/dates/policies — mitigated by `ASK_USER` policy + output lint +
   approval gate.
4. Token leakage — AES-256-GCM with key versioning, strict redaction in logs, tokens never
   leave the server.
5. Demo/real data contamination — `isDemo` at account level, DEMO watermarks, demo seeding only
   through `lib/demo`, integration test asserting no cross-contamination.
6. Low-resource language quality (Afaan Oromo, Amharic) — eval set + confidence threshold +
   low-confidence badge; English eval set as regression baseline.
7. Messaging-window violations — window rules centralized in `platforms/window-rules.ts`,
   enforced server-side before send (UI mirrors the state).
8. Sandbox single-route constraint could tempt inline mega-components — mitigated by strict
   view/component separation (§2.3).

**Open questions (blocking nothing; answer anytime before the affected phase)**
1. Payment provider preference (Stripe? Paddle?) — Phase 7 stays config-only until you confirm.
2. Single-user workspace for MVP OK, or are team seats/multi-workspace needed? (Assume single.)
3. Production mail provider for verification/reset emails (SMTP? Resend?).
4. OpenAI model + budget for production LLM (e.g., gpt-4o-mini class).
5. Instagram flavor: API with Instagram Login (recommended, IG-only) vs Business Login via
   Messenger platform. I will pick the former unless you object.
6. Should UI chrome be localized (en/om/am) too, or only AI replies? (Assume replies only in
   MVP; `next-intl` scaffold available later.)
7. Data retention: delete customer content after N days? (Assume: keep until account deletion.)

---

## 7. Phased roadmap with acceptance criteria

Each phase ends with: summary, tests run, known gaps, then **STOP**.

**Phase 1 — Foundation** (auth, schema, shell, settings)
Schema + initial migration; register → verify email → login (JWT) → logout; password reset;
delete account (anonymize); dashboard shell (responsive, light/dark, sticky footer); settings
(preferences persist).
*Acceptance:* automated integration test proves a user cannot read another user's
conversations/accounts/tokens (403/404 on cross-tenant ids); all auth flows pass e2e;
`bun run lint` clean; loading/empty/error states on every async surface.

**Phase 2 — Inbox + AI core (demo data only)**
Conversation list with search/filter/labels/archive; thread view; composer; DemoAdapter with
visibly labeled demo tenants; AI assistant: 3 variants (professional/friendly/short) × 8 tones,
translate, grammar fix, shorter/longer; extensible language config (en, om, am); eval fixtures +
low-confidence flag for om/am.
*Acceptance:* prompt-injection suite passes (customer text never executed as instructions);
missing-info prompts produce `ASK_USER` drafts, never invented facts; demo data badged in UI;
suggestions can be accepted into composer but **no send path exists yet**.

**Phase 3 — Webhook infrastructure**
`POST /api/webhooks/[platform]`: signature verification, fast 200, queue, idempotency
(externalEventId + payloadHash), retries with backoff, WebhookEvent log UI.
*Acceptance:* forged-signature request → 401 and logged; duplicate payload → processed once
(tested); delayed worker does not delay the 200 (tested); events visible in log.

**Phase 4 — Instagram (dev mode/test users)**
OAuth with state validation, account selection, receive via webhook, approve→send, delivery
status + retry UI.
*Acceptance:* full round-trip on test users; every send traceable to a MessageApproval;
adapter explicitly reported as "not verified in production" until Meta review passes.

**Phase 5 — Facebook Pages/Messenger.** Same shape as Phase 4 with page selection.
**Phase 6 — WhatsApp Cloud API.** Phone number setup, template list/request, 24h window gating
enforced server-side, template sends outside window.
*Acceptance:* out-of-window non-template send is blocked and tested.

**Phase 7 — Analytics, usage, plans (no payments)**
Analytics computed from stored rows only; UsageRecord captured for every AI/send action; plan
config (Free/Starter/Pro/Business) with server-side limit enforcement; plan switch UI without a
payment provider.
*Acceptance:* analytics reconcile with raw tables (tested); limit exceeded → API refuses +
clear UI state; no invented metrics.

---

## 8. Testing & documentation policy (applies every phase)

- `bun test` suites: unit (crypto/queue/window-rules/guardrails/validation), integration (auth,
  tenant isolation, approval flow, webhook pipeline, adapter contracts), ai (injection evals,
  language evals).
- Every schema change ships as a Prisma migration (`prisma migrate dev`), never ad-hoc pushes.
- Maintained docs: README.md, .env.example, docs/API.md, docs/PLATFORM_APPROVAL.md.
- "What is mocked / not verified" is declared explicitly at every phase stop.

---

## 9. Route lift-out plan (single-route shell → real routes)

The preview environment serves exactly one user-visible page (`/`). Approved condition: views
must stay isolated and the path to real routes documented. Implementation contract:

- Screens are self-contained components with no cross-view imports:
  - `src/components/views/landing-view.tsx` → future `/(marketing)/page.tsx`
  - `src/components/views/auth-view.tsx` → future `/sign-in`, `/sign-up`, `/forgot`, `/reset`,
    `/verify` (props: `mode`, `presetToken`)
  - `src/components/app/shell.tsx` + `overview-view.tsx` → future `/dashboard`
  - `src/components/views/accounts-view.tsx` → future `/accounts`
  - `src/components/views/settings-view.tsx` → future `/settings`
  - `src/components/views/inbox-view.tsx` → future `/inbox`
- View switching lives ONLY in `src/stores/app-view.ts` (zustand). Lifting out = replace the
  store calls with Next `Link`/`useRouter` navigation and move each view into a route file.
  No view references the store internally except for auth-mode selection, which becomes a route
  parameter.
- API routes are already conventional and need no change.
- Mail links currently use query params (`/?verify=`, `/?reset=`); after lift-out they map to
  `/verify?token=` and `/reset?token=`.

## 10. Approved decisions (recorded for traceability)

Approved in STEP 0 review: architecture; VerificationToken + LabelAssignment models; bun test;
Auth.js; LLM provider interface. Conditions and answers, as ruled:

1. **SQLite is approved for Phases 1–3 only. PostgreSQL migration required before Phase 5**
   (first Meta phase; the adapter-phase numbering shifted with Telegram inserted). Swap =
   provider change + `prisma migrate`; schema stays portable (String-typed enums, Json columns).
2. **Memory queue approved for Phases 1–2. The BullMQ driver must be implemented and tested
   before Phase 3 is marked done.**
3. **Single-route shell approved with isolation + lift-out plan (§9).** Real routes cannot be
   served in this preview environment; lift-out is documented and component isolation enforced.
4. Payments stay config-only until a provider is confirmed.
5. Single-user workspace; `userId` on all tenant tables (implemented).
6. Mailer: Resend in production, console mailer in dev (implemented; tokens never exposed when
   `MAIL_DRIVER=resend`).
7. LLM: cheaper model, configurable, monthly spend cap (`LLM_SPEND_CAP_USD_MONTHLY` enforced in
   the usage layer from Phase 2).
8. Instagram via **Instagram Login**.
9. Localization: replies/translation only; UI chrome stays English.
10. Retention: message content deleted after 90 days by default, configurable per user
    (7–365), and removed entirely on account deletion (implemented + tested).
11. **Telegram Bot API adapter added before Instagram** (Telegram Bot API requires no Meta
    review — approved addition).
12. **A Meta App Review plan (privacy policy URL, data-deletion callback, screencast outline)
    must be written before the Instagram phase begins** (interpreting "before Phase 4" as
    before the first Meta-platform phase, now Instagram; Telegram needs no Meta review).

### 10.1 BYOK onboarding wizard (change request: Settings > AI Provider)

Approved & implemented after decision 9 (which it extends, scoped to the wizard only):

- **Guide text localization (en / om / am)** — all wizard copy lives in
  `src/lib/i18n/wizard-messages.ts` (single catalog, key-parity + placeholder tests).
  General UI chrome stays English per decision 9; `UserPreference.uiLanguage` now stores
  the wizard guide language. **om/am catalogs are machine-drafted and flagged
  `needsReview`** — they require native-speaker sign-off before production.
- **AI Studio URL from config** — `AI_STUDIO_API_KEYS_URL` env (served to the client via
  the settings API; never hardcoded in components).
- **Key storage** — the user's Gemini key is encrypted at rest with the existing
  AES-256-GCM vault (`AiProviderSettings` columns mirror `OAuthToken`); plaintext exists
  only in the request body and the vault. Responses carry `keyLast4` only; the key is
  never logged (tested) and never returned.
- **Server-authoritative gating** — steps complete strictly in order (route + service
  gates); step 4 flips ONLY after the one-shot minimal Google test call
  (`GET /v1beta/models?pageSize=1`, key in `x-goog-api-key` header) succeeds. Fail-closed:
  a failed test persists nothing. One request per save attempt — no quota-evasion behavior.
- **Versioned consent** — `BYOK_CONSENT_VERSION`; stored consent version must match on
  save; om/am consent text included in the review-flagged catalogs.
- **Reduced motion** — `prefers-reduced-motion` renders static arrows/illustration
  (`useSyncExternalStore`; unit-tested via both render variants).

Phase order after Telegram insertion: 1 Foundation (done) · 2 Inbox + AI core · 3 Webhooks
(+ BullMQ gate) · 4 Telegram · 5 Instagram (Meta review plan gate) · 6 Facebook/Messenger ·
7 WhatsApp · 8 Analytics + plans.
