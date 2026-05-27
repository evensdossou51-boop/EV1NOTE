import type { NextRequest } from "next/server";

export interface RequestSecurityContext {
  path: string;
  method: string;
  ipAddress: string | null;
  userAgent: string | null;
}

function normalizeIp(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed;
}

export function getRequestSecurityContext(request: NextRequest): RequestSecurityContext {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const candidate =
    forwardedFor?.split(",")[0] ??
    request.headers.get("x-real-ip") ??
    request.headers.get("cf-connecting-ip") ??
    null;

  return {
    path: request.nextUrl.pathname,
    method: request.method.toUpperCase(),
    ipAddress: normalizeIp(candidate),
    userAgent: request.headers.get("user-agent")
  };
}

