# ReplyMate AI — API Reference (Phase 1)

All endpoints return `{ data }` on success and `{ error: { code, message, details? } }`
on failure. Validation failures are `400 VALIDATION_ERROR` with per-field `details`.
Authentication uses the Auth.js JWT session cookie. All inputs are zod-validated.

## Public (no session)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api` (health) | — | `{ status, db, time }`; 503 if DB is down |
| POST | `/api/auth/register` | `{ email, name?, password }` | 201; returns `devVerificationToken` ONLY in dev mail mode. 409 `EMAIL_IN_USE` |
| POST | `/api/auth/verify-email` | `{ token }` | Consumes one-time token (24h TTL) |
| POST | `/api/auth/forgot-password` | `{ email }` | Generic `{ sent: true }`; `devResetToken` ONLY in dev mail mode |
| POST | `/api/auth/reset-password` | `{ token, password }` | Sets new password, revokes all sessions |
| POST | `/api/auth/login`* | `{ email, password }` | *Handled by Auth.js: `POST /api/auth/callback/credentials` |
| GET/POST | `/api/auth/[...nextauth]` | — | Auth.js session/csrf/signout endpoints |

## Session-required (401 without valid session)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/account/me` | — | User + preferences + plan |
| PATCH | `/api/settings` | `{ profile?: { name }, preferences?: { defaultTone?, defaultVariant?, defaultReplyLanguage?, timezone?, retentionDays? (7–365), aiAutoSuggest? } }` | Scoped to session user |
| GET | `/api/settings` | — | Same payload as `/api/account/me` |
| POST | `/api/account/change-password` | `{ currentPassword, newPassword }` | Revokes all sessions |
| POST | `/api/account/delete` | `{ password }` | Permanently deletes account + all tenant data |
| GET | `/api/integrations` | — | Connected accounts for session user only |

## Error codes

`UNAUTHORIZED` (401) · `FORBIDDEN` (403) · `NOT_FOUND` (404) · `BAD_REQUEST` (400) ·
`VALIDATION_ERROR` (400) · `EMAIL_IN_USE` (409) · `INTERNAL` (500) · `UNHEALTHY` (503)

## Security notes

- Passwords: scrypt (N=16384, r=8, p=1) with per-user salts.
- One-time tokens: 32 random bytes (base64url), stored as SHA-256 hashes, TTL-bound,
  single-consumption.
- Sessions: JWT cookie, 30-day max age; `tokenVersion` claim must match the DB value —
  password change/deletion revokes existing sessions immediately.
- Every tenant query filters by the session user id; see
  `tests/integration/tenant-isolation.test.ts`.
