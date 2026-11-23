// Health check: process + database availability. Used by tests and monitoring.

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({
      data: { status: "ok", db: "up", time: new Date().toISOString() },
    });
  } catch (error) {
    console.error("[health] database check failed:", error);
    return NextResponse.json(
      { error: { code: "UNHEALTHY", message: "Database unavailable" } },
      { status: 503 }
    );
  }
}
