import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { LimitError } from "./limits";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data as object, { status });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return fail(first ? `${first.path.join(".")}: ${first.message}` : "Invalid input", 422);
    }
    if (err instanceof LimitError) return fail(err.message, 403);
    const message = err instanceof Error ? err.message : "Unexpected error";
    console.error("[api]", err);
    return fail(message, 500);
  }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : "unknown";
}
