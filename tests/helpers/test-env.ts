// Test environment: MUST be imported before anything that touches @/lib/db so
// DATABASE_URL points at the throwaway test database, not the dev database.

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "file:/home/z/my-project/db/test.db";
process.env.NEXTAUTH_SECRET = "test-secret-bun-tests-only-not-production";
process.env.TOKEN_ENCRYPTION_KEY =
  "3f9a1c77be0d4e2fa1b6c8d95e0f7a3b2c4d6e8f0a1b3c5d7e9f0a2b4c6d8e0f";
process.env.MAIL_DRIVER = "console";
process.env.MAIL_DRIVER ??= "console";

export {};
