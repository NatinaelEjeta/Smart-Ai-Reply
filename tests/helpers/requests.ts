// Test helper: build an authenticated NextRequest carrying a signed Auth.js JWT.

import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";

export const AUTH_COOKIE = "next-auth.session-token";
const SECRET = "test-secret-bun-tests-only-not-production";

export async function authedRequest(
  url: string,
  user: { id: string; tokenVersion?: number },
  init?: RequestInit
): Promise<NextRequest> {
  const token = await encode({
    secret: SECRET,
    token: {
      userId: user.id,
      tokenVersion: user.tokenVersion ?? 0,
      email: "test@example.com",
    },
    maxAge: 60 * 30,
  });
  return new NextRequest(url, {
    ...init,
    headers: { ...(init?.headers ?? {}), cookie: `${AUTH_COOKIE}=${token}` },
  });
}

export function plainRequest(url: string, init?: RequestInit): NextRequest {
  return new NextRequest(url, init);
}
