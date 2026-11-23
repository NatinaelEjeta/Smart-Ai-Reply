# ReplyMate AI — Platform Approval & Compliance Matrix

Purpose: enumerate the official-API permissions, review processes, and policy rules required
per platform, and which ReplyMate features depend on them. Keep this file updated as Meta
policies change and as our integrations progress.

Compliance posture (product-wide):
- Official APIs and documented permissions only. No scraping. No unofficial endpoints.
- We do NOT support personal Instagram inboxes or personal Facebook profiles. Only IG
  Professional/Business accounts, Facebook Pages, and WhatsApp Business numbers are eligible.
  This is stated in onboarding, marketing copy, and the docs.
- No automatic sending. Every outbound message requires an explicit, recorded human approval
  (MessageApproval row). There is no code path that sends without one.

---

## 0. Cross-platform prerequisites

| Item | Detail | Needed for | Status |
|---|---|---|---|
| Meta Developer App | One app, products added per platform | All phases 4–6 | To create |
| HTTPS webhook endpoint | Valid TLS, GET verify (`hub.verify_token`, `hub.challenge`), POST with `X-Hub-Signature-256` HMAC-SHA256 check | Phases 3–6 | Planned (phase 3) |
| Data deletion callback | Required by Meta platform terms | App Review | Planned |
| Privacy policy URL | Required for App Review | App Review | To provide |
| Business Verification | Required for Advanced Access (production traffic) | Phases 4–6 | Owner action |
| App Review (Advanced Access) | Screencast + permission justifications | Phases 4–6 | Owner action |
| App roles / test users | Dev mode works for admins/developers/testers + platform test users | Phases 4–6 dev builds | Available |

Note: while in Dev Mode, integrations work only for app roles/test users. Production
availability for arbitrary customers requires Advanced Access per permission = App Review +
Business Verification. Until then every platform adapter is labeled "NOT VERIFIED IN PRODUCTION".

---

## 1. Instagram (Messaging via official Instagram API)

Eligibility: Instagram **Professional** (Business/Creator) accounts only. Personal accounts are
explicitly unsupported and the UI must say so.

| Permission | Purpose | Feature dependency | Access tier |
|---|---|---|---|
| `instagram_business_basic` | Profile metadata, media | Account connection, inbox display | Standard → Advanced |
| `instagram_business_manage_messages` | Read DMs, send replies | Inbox receive + approved send | Advanced (App Review) |
| `business_management` | Asset management where applicable | Account selection flow | Advanced |

Rules to encode in code/UI:
- 24-hour messaging window after the customer's last message (Human Agent extension exists but
  requires separate approval — track as a future option, do not claim by default).
- Webhooks subscribed for `messages` field on Instagram.
- Rate limits: Meta Graph API platform rate limits (per-account/per-app, returned via
  `X-App-Usage`/`X-Business-Use-Case-Usage` headers) — adapter must back off on 4xx rate signals.

## 2. Facebook Pages / Messenger

Eligibility: Facebook **Pages** only (personal profiles unsupported).

| Permission | Purpose | Feature dependency | Access tier |
|---|---|---|---|
| `pages_show_list` | List pages the user manages | Page selection | Standard → Advanced |
| `pages_read_engagement` | Read page-level metadata | Inbox context | Advanced |
| `pages_manage_metadata` | Subscribe page to app webhooks | Receive DMs | Advanced |
| `pages_messaging` | Send/receive Page messages | Inbox receive + approved send | Advanced (App Review) |

Rules:
- 24-hour standard messaging window; `HUMAN_AGENT` tag (7-day) only after separate approval —
  do not enable by default.
- Webhook fields: `messages`, `message_deliveries`, `message_reads`.
- Rate limits: Page-level messaging rate limits; honor usage headers.

## 3. WhatsApp Cloud API

Eligibility: WhatsApp Business Account (WABA) + verified phone number.

| Permission | Purpose | Feature dependency | Access tier |
|---|---|---|---|
| `whatsapp_business_messaging` | Send/receive messages, templates | Inbox + approved send + templates | Advanced |
| `whatsapp_business_management` | WABA/phone metadata, template management | Template list/request, phone setup | Advanced |

Rules:
- 24-hour customer service window; free-form replies only inside it.
- Outside the window: only pre-approved template messages (template category, placeholders).
- Quality rating + tiered daily throughput (starts ~250 conversations/24h, scales with quality).
  Rate limiting + queue backoff required.

---

## 4. Feature → review mapping (what blocks what)

| ReplyMate feature | Requires | Current plan |
|---|---|---|
| Demo inbox + AI suggestions | Nothing (labeled demo data) | Phase 2, no Meta dependency |
| Webhook infra | HTTPS URL, signature handling | Phase 3 |
| Instagram receive/send | Dev mode: test users. Prod: App Review (`instagram_business_manage_messages`) + Business Verification | Phase 4 dev-mode first |
| Messenger receive/send | Dev mode: testers. Prod: App Review (`pages_messaging`) + Business Verification | Phase 5 |
| WhatsApp send/templates | WABA + `whatsapp_business_messaging`; template approval by Meta per template | Phase 6 |
| Out-of-window messaging | Human Agent tag approval (IG/Messenger); template approval (WhatsApp) | Deferred; not claimed |

## 5. Non-goals (hard commitments)

- No personal Instagram/Facebook inbox access. No scraping. No unofficial APIs.
- No auto-send, no bulk unsolicited messaging, no automated first-contact — ReplyMate is
  human-approved replies to inbound conversations only.
- No claims of "unlimited" messaging; platform windows, rate limits, and quality ratings apply.

---

## 6. Google Gemini API (free tier) — LLM provider data terms (change request A)

ReplyMate can use the **official Google Gemini API** (`generativelanguage.googleapis.com`)
as its LLM provider. This section records what the operator confirms and what the code
enforces. It is a data-protection gate, not a quota workaround.

### 6.1 What the operator confirms (`AI_PROVIDER_TERMS_CONFIRMED=true`)

By setting this variable the deployment operator explicitly confirms all of the following:

1. **Prompt data processing.** Customer message content (stripped of quoted history and
   signatures) will be sent to Google's Gemini API when generating replies, translations,
   grammar fixes, and compose drafts.
2. **Free-tier data use.** On the free tier, Google may use prompts (and, unless disabled in
   the operator's Google AI Studio settings, responses) to improve its products. Paid-tier
   processing with stronger contractual limits is the production upgrade path.
3. **No sensitive-category data.** The operator commits that customer content sent to the
   provider does not include special categories of personal data beyond ordinary support
   conversations.
4. **Responsibility.** ReplyMate's operators, not Google, are responsible for obtaining any
   end-user consent required for this processing.

Without this confirmation the gateway hard-blocks the free-tier provider for **real
connected accounts** (`AI_TERMS_REQUIRED`). Demo (synthetic) data is unaffected, because it
contains no real customer content. The block surfaces in the UI as an explicit warning, and
`GET /api/ai/status` reports `termsConfirmed` + `realBlockReasons`.

### 6.2 Quota honesty (explicitly documented, not worked around)

- **Free-tier rate limits apply per Google Cloud project, not per API key.** Multiple keys
  minted inside one project do NOT increase the quota. `GEMINI_API_KEYS` (up to 4) exists for
  **key rotation and resilience** (e.g., a revoked or misconfigured key), never for quota
  evasion.
- ReplyMate does not create additional accounts/projects to escape limits, does not rotate
  keys mid-request to dodge a 429, and does not disguise request patterns. When a key hits a
  rate limit we back off exponentially and fail visibly ("AI busy — try again").
- `LLM_DAILY_CAP_PER_USER` and `LLM_DAILY_CAP_GLOBAL` add an application-side daily request
  cap so free-tier quotas are consumed predictably and never hammered.

### 6.3 Enforced in code (where)

| Control | Location |
|---|---|
| Terms gate for real accounts | `src/lib/llm/gateway.ts` (`evaluateAiContext`, `runAiRequest`) |
| Key chain ≤ 4 + per-project quota warning | `src/lib/llm/config.ts` (`parseGeminiChain`) |
| Exponential backoff, model→key fallback, deadline valve | `src/lib/llm/gemini-provider.ts` |
| No key values in logs (header auth + redaction) | `x-goog-api-key` header, `redactKeys()` |
| Daily caps + usage records | `src/lib/llm/caps.ts`, `UsageRecord` table |
| Busy state UI | `src/components/app/ai-busy-notice.tsx` |
