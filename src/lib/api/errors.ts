// API response conventions: { data } on success, { error: { code, message, details? } } on failure.
// Zod validation failures map to 400 with per-field issues; unknown errors are logged
// server-side and returned as a generic 500 (no internals leaked to clients).

import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const errors = {
  badRequest: (message = "Invalid request", details?: unknown) =>
    new ApiError(400, "BAD_REQUEST", message, details),
  unauthorized: (message = "Authentication required") =>
    new ApiError(401, "UNAUTHORIZED", message),
  forbidden: (message = "Not allowed") => new ApiError(403, "FORBIDDEN", message),
  notFound: (message = "Not found") => new ApiError(404, "NOT_FOUND", message),
  conflict: (code: string, message: string) => new ApiError(409, code, message),
  internal: (message = "Something went wrong") => new ApiError(500, "INTERNAL", message),
};

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check the highlighted fields",
          details: error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        },
      },
      { status: 400 }
    );
  }
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status }
    );
  }
  // Log server-side only; never leak internals or secrets to the client.
  console.error("[api] unhandled error:", error);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Something went wrong. Please try again." } },
    { status: 500 }
  );
}
