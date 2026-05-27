import { createAdminClient } from "@/lib/supabase/admin";

interface EnforceRateLimitInput {
  identifier: string;
  maxRequests: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string;
  count: number;
}

const memoryFallback = new Map<
  string,
  { count: number; resetAtEpochMs: number; windowMs: number }
>();

function nowMs() {
  return Date.now();
}

function memoryEnforce(input: EnforceRateLimitInput): RateLimitResult {
  const key = input.identifier;
  const windowMs = input.windowSeconds * 1000;
  const now = nowMs();
  const current = memoryFallback.get(key);

  if (!current || now >= current.resetAtEpochMs) {
    const resetAtEpochMs = now + windowMs;
    memoryFallback.set(key, { count: 1, resetAtEpochMs, windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, input.maxRequests - 1),
      resetAt: new Date(resetAtEpochMs).toISOString(),
      count: 1
    };
  }

  const nextCount = current.count + 1;
  current.count = nextCount;
  memoryFallback.set(key, current);
  const allowed = nextCount <= input.maxRequests;
  return {
    allowed,
    remaining: Math.max(0, input.maxRequests - nextCount),
    resetAt: new Date(current.resetAtEpochMs).toISOString(),
    count: nextCount
  };
}

function isMissingRpcError(
  code: string | null | undefined,
  message: string | null | undefined
): boolean {
  const normalizedMessage = message?.toLowerCase() ?? "";
  return (
    code === "42P01" ||
    code === "42883" ||
    code === "PGRST202" ||
    normalizedMessage.includes("schema cache") ||
    normalizedMessage.includes("enforce_api_rate_limit")
  );
}

export async function enforceRateLimit(
  input: EnforceRateLimitInput
): Promise<RateLimitResult> {
  const safeMax = Math.max(1, Math.floor(input.maxRequests));
  const safeWindow = Math.max(10, Math.floor(input.windowSeconds));
  const supabase = createAdminClient();

  const { data, error } = await supabase.rpc("enforce_api_rate_limit", {
    p_identifier: input.identifier,
    p_max_requests: safeMax,
    p_window_seconds: safeWindow
  });

  if (error) {
    if (isMissingRpcError(error.code, error.message)) {
      return memoryEnforce({
        identifier: input.identifier,
        maxRequests: safeMax,
        windowSeconds: safeWindow
      });
    }
    throw new Error(`Could not enforce rate limit: ${error.message}`);
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (!row) {
    return memoryEnforce({
      identifier: input.identifier,
      maxRequests: safeMax,
      windowSeconds: safeWindow
    });
  }

  return {
    allowed: Boolean(row.allowed),
    remaining:
      typeof row.remaining === "number"
        ? Math.max(0, row.remaining)
        : Math.max(0, safeMax - 1),
    resetAt:
      typeof row.reset_at === "string"
        ? row.reset_at
        : new Date(nowMs() + safeWindow * 1000).toISOString(),
    count: typeof row.count === "number" ? row.count : 1
  };
}
