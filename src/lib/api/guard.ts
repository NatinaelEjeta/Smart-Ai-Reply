// Route-level auth guard.
// Every protected API route is wrapped with withAuth(), which:
//  1. decodes the Auth.js JWT session cookie,
//  2. loads the user from the DB,
//  3. rejects deleted accounts and stale tokenVersions (password change / deletion revokes sessions),
//  4. injects the user into the handler.
// Cross-tenant safety: handlers only ever query with user.id — see integration tests.

import { getToken } from "next-auth/jwt";
import type { NextRequest, NextResponse } from "next/server";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { errors, handleApiError } from "@/lib/api/errors";

export const AUTH_SECRET = process.env.NEXTAUTH_SECRET ?? "dev-insecure-secret";

export interface AuthContext {
  user: User;
}

export async function requireAuth(req: NextRequest): Promise<User> {
  const token = await getToken({ req, secret: AUTH_SECRET });
  if (!token || typeof token.userId !== "string") {
    throw errors.unauthorized();
  }
  const user = await db.user.findUnique({ where: { id: token.userId } });
  if (!user || user.deletedAt) {
    throw errors.unauthorized();
  }
  // Session revocation: JWT carries the tokenVersion at sign-in time.
  if (user.tokenVersion !== token.tokenVersion) {
    throw errors.unauthorized("Session expired. Please sign in again.");
  }
  if (!user.emailVerifiedAt) {
    throw errors.unauthorized("Please verify your email first.");
  }
  return user;
}

type Handler<UserType, Ctx> = (
  req: NextRequest,
  auth: { user: UserType },
  ctx: Ctx
) => Promise<NextResponse> | NextResponse;

export function withAuth<Ctx = unknown>(
  handler: Handler<User, Ctx>
): (req: NextRequest, ctx: Ctx) => Promise<NextResponse> {
  return async (req: NextRequest, ctx: Ctx) => {
    try {
      const user = await requireAuth(req);
      return await handler(req, { user }, ctx);
    } catch (error) {
      return handleApiError(error);
    }
  };
}
