import { NextResponse } from "next/server";

/**
 * Validates that state-changing browser requests originate from the same host (CSRF protection).
 */
export function verifySameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null; // Non-browser clients (e.g., webhooks use signature verification)

  const host = request.headers.get("host");
  if (!host) {
    return NextResponse.json({ error: "Missing host header" }, { status: 403 });
  }

  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      return NextResponse.json({ error: "Cross-origin request blocked" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid origin header" }, { status: 403 });
  }
  return null;
}
