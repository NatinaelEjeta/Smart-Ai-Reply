// Auth.js (next-auth v4) configuration — Credentials provider + JWT sessions.
// Approved deviation: Supabase Auth is unavailable in this runtime; Auth.js is used
// with first-party verification/reset token flows (src/lib/auth/service.ts).

import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authenticate } from "@/lib/auth/service";
import { loginSchema } from "@/lib/validation/schemas";
import { AUTH_SECRET } from "@/lib/api/guard";

export const sessionMaxAgeSeconds = 60 * 60 * 24 * 30; // 30 days

export const authOptions: NextAuthOptions = {
  // Single source of truth for the signing secret: the same env-derived value
  // the API guard uses to decode JWTs (process.env.NEXTAUTH_SECRET with a
  // dev-only fallback). Without this, next-auth's own fallback diverges from
  // the guard's and every protected API route 401s despite a valid session.
  secret: AUTH_SECRET,
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;
        // authenticate() returns null for unknown users, wrong passwords,
        // unverified emails, and deleted accounts (generic failure, no enumeration).
        return authenticate(parsed.data.email, parsed.data.password);
      },
    }),
  ],
  session: { strategy: "jwt", maxAge: sessionMaxAgeSeconds },
  pages: {},
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.tokenVersion = user.tokenVersion ?? 0;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.userId) {
        session.user.id = token.userId;
      }
      return session;
    },
  },
};
