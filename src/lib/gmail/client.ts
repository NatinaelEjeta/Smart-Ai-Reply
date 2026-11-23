// Gmail helpers (official Gmail API over OAuth). Server-side only.
// - The long-lived REFRESH token is stored encrypted (AES-256-GCM) in
//   OAuthToken.accessTokenCiphertext for GMAIL accounts. Short-lived access
//   tokens are fetched on demand, kept in memory only, and never logged.
// - Email content is untrusted data. It is never treated as instructions.

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
import { AUTH_SECRET } from "@/lib/api/guard";
import { decryptSecret, encryptSecret } from "@/lib/crypto/encryption";
import { db } from "@/lib/db";

export const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
];

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:3000/api/integrations/gmail/callback";
  if (!clientId || !clientSecret) {
    throw new ApiError(
      503,
      "GMAIL_NOT_CONFIGURED",
      "Gmail is not set up on this server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env and restart."
    );
  }
  return { clientId, clientSecret, redirectUri };
}

// ---- signed OAuth state (binds the Google round trip to the signed-in user) ----

function sign(payload: string): string {
  return createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
}

export function signState(userId: string): string {
  const payload = `${userId}.${Date.now() + 10 * 60_000}.${randomBytes(8).toString("base64url")}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyState(state: string, userId: string): boolean {
  const i = state.lastIndexOf(".");
  if (i < 0) return false;
  const payload = state.slice(0, i);
  const a = Buffer.from(state.slice(i + 1));
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  const [uid, exp] = payload.split(".");
  return uid === userId && Number(exp) > Date.now();
}

// ---- per-user Google credentials (typed into the Connect dialog) ----

export interface GoogleCreds {
  clientId: string;
  clientSecret: string;
}

/** Encrypted, tamper-proof, 10-minute OAuth state. The secret never appears in a URL in readable form. */
export function packState(userId: string, creds: GoogleCreds | null): string {
  const enc = encryptSecret(JSON.stringify({ u: userId, e: Date.now() + 10 * 60_000, c: creds }));
  return Buffer.from(JSON.stringify(enc), "utf8").toString("base64url");
}

export function unpackState(state: string, userId: string): { creds: GoogleCreds | null } | null {
  try {
    const enc = JSON.parse(Buffer.from(state, "base64url").toString("utf8"));
    const data = JSON.parse(decryptSecret(enc));
    if (data.u !== userId || !(data.e > Date.now())) return null;
    return { creds: data.c ?? null };
  } catch {
    return null;
  }
}

export function redirectUriFor(req: Request): string {
  return process.env.GOOGLE_REDIRECT_URI ?? `${new URL(req.url).origin}/api/integrations/gmail/callback`;
}

/** Credentials from the dialog, or the .env values as a fallback. */
export function resolveCreds(creds: GoogleCreds | null): GoogleCreds {
  if (creds) return creds;
  const { clientId, clientSecret } = googleConfig();
  return { clientId, clientSecret };
}

export function packSecret(refresh: string, creds: GoogleCreds | null): string {
  return JSON.stringify({ r: refresh, c: creds });
}

export function readSecret(plain: string): { refresh: string; creds: GoogleCreds | null } {
  try {
    const o = JSON.parse(plain);
    if (o && typeof o.r === "string") return { refresh: o.r, creds: o.c ?? null };
  } catch {
    // not JSON: a plain refresh token
  }
  return { refresh: plain, creds: null };
}

// ---- access tokens ----

interface AccountWithToken {
  id: string;
  oauthToken: {
    accessTokenCiphertext: string;
    iv: string;
    authTag: string;
    keyVersion: number;
  } | null;
}

const tokenCache = new Map<string, { token: string; exp: number }>();

export async function getAccessToken(account: AccountWithToken): Promise<string> {
  const cached = tokenCache.get(account.id);
  if (cached && cached.exp > Date.now()) return cached.token;

  if (!account.oauthToken) {
    throw new ApiError(409, "ACCOUNT_NOT_ACTIVE", "This Gmail account has no saved login. Reconnect it.");
  }
  let stored: { refresh: string; creds: GoogleCreds | null };
  try {
    stored = readSecret(decryptSecret({
      ciphertext: account.oauthToken.accessTokenCiphertext,
      iv: account.oauthToken.iv,
      authTag: account.oauthToken.authTag,
      keyVersion: account.oauthToken.keyVersion,
    }));
  } catch {
    throw new ApiError(409, "GMAIL_TOKEN_UNREADABLE", "The saved Gmail login could not be read. Reconnect Gmail.");
  }

  const refresh = stored.refresh;
  const { clientId, clientSecret } = resolveCreds(stored.creds);

  let res: Response;
  try {
    res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refresh,
        grant_type: "refresh_token",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(502, "GMAIL_UNREACHABLE", "Could not reach Google. Try again.");
  }

  const data = (await res.json().catch(() => null)) as
    | { access_token?: string; expires_in?: number; error?: string }
    | null;

  if (!res.ok || !data?.access_token) {
    if (data?.error === "invalid_grant") {
      tokenCache.delete(account.id);
      await db.connectedAccount.update({ where: { id: account.id }, data: { status: "EXPIRED" } });
      throw new ApiError(409, "GMAIL_RECONNECT", "The Google login expired or was revoked. Reconnect Gmail.");
    }
    throw new ApiError(502, "GMAIL_TOKEN_ERROR", "Google could not refresh the Gmail login. Try again.");
  }

  tokenCache.set(account.id, {
    token: data.access_token,
    exp: Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000,
  });
  return data.access_token;
}

export async function gmailFetch<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError(502, "GMAIL_UNREACHABLE", "Could not reach Gmail. Try again.");
  }
  if (res.ok) return (await res.json()) as T;

  if (res.status === 401) {
    tokenCache.clear();
    throw new ApiError(409, "GMAIL_RECONNECT", "Gmail rejected the login. Reconnect Gmail.");
  }
  if (res.status === 403) {
    console.error("[gmail] google 403:", (await res.clone().text().catch(() => "")).slice(0, 400));
    throw new ApiError(
      403,
      "GMAIL_FORBIDDEN",
      "Google refused the request. Check that the Gmail API is enabled in your Google Cloud project and that you allowed both permissions (read and send)."
    );
  }
  if (res.status === 429) {
    throw new ApiError(429, "GMAIL_RATE_LIMIT", "Gmail is busy. Try again in a minute.");
  }
  throw new ApiError(502, "GMAIL_ERROR", "Gmail returned an error. Try again.");
}

// ---- message parsing ----

export interface GmailPart {
  mimeType?: string;
  headers?: Array<{ name: string; value: string }>;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

export interface GmailMsg {
  id: string;
  threadId: string;
  labelIds?: string[];
  internalDate?: string;
  snippet?: string;
  payload?: GmailPart;
}

export function header(payload: GmailPart | undefined, name: string): string | null {
  const h = payload?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h?.value ?? null;
}

export function parseAddress(raw: string): { name: string | null; email: string } | null {
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^<>\s]+@[^<>\s]+)>\s*$/);
  if (m) return { name: m[1].trim() || null, email: m[2].toLowerCase() };
  const bare = raw.trim().match(/^[^\s<>@,;]+@[^\s<>@,;]+$/);
  return bare ? { name: null, email: bare[0].toLowerCase() } : null;
}

/** Newsletters, bulk mail and automated senders: never auto-suggest replies to these. */
export function isAutomated(msg: GmailMsg): boolean {
  const p = msg.payload;
  if (header(p, "List-Unsubscribe") || header(p, "List-Id")) return true;
  if (/bulk|list|junk/i.test(header(p, "Precedence") ?? "")) return true;
  const auto = header(p, "Auto-Submitted");
  if (auto && auto.toLowerCase() !== "no") return true;
  return /(^|[^a-z])(no-?reply|do-?not-?reply|mailer-daemon|postmaster)/i.test(header(p, "From") ?? "");
}

function decodeB64(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

function findBody(part: GmailPart | undefined, mime: string): string | null {
  if (!part) return null;
  if (part.mimeType === mime && part.body?.data) return decodeB64(part.body.data);
  for (const child of part.parts ?? []) {
    const found = findBody(child, mime);
    if (found) return found;
  }
  return null;
}

function htmlToText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function stripQuoted(text: string): string {
  const out: string[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (/^>/.test(line)) break;
    if (/^On .{5,200} wrote:\s*$/.test(line)) break;
    if (/^-{2,}\s*Original Message\s*-{2,}/i.test(line)) break;
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function extractText(payload: GmailPart | undefined): string {
  const plain = findBody(payload, "text/plain");
  if (plain) return stripQuoted(plain);
  const html = findBody(payload, "text/html");
  return html ? stripQuoted(htmlToText(html)) : "";
}

// ---- building the outgoing reply ----

const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
const encodeHeader = (s: string) =>
  /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;

export function buildRawReply(input: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string | null;
  references?: string | null;
}): string {
  const bodyB64 = Buffer.from(input.body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64");
  const lines = [
    `To: ${oneLine(input.to)}`,
    `Subject: ${encodeHeader(oneLine(input.subject))}`,
    ...(input.inReplyTo ? [`In-Reply-To: ${oneLine(input.inReplyTo)}`] : []),
    ...(input.references ? [`References: ${oneLine(input.references)}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    (bodyB64.match(/.{1,76}/g) ?? []).join("\r\n"),
  ];
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}