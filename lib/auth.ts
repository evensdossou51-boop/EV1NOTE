import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-audit";
import { getRequestSecurityContext } from "@/lib/security-request";

interface AuthRateLimitOptions {
  key?: string;
  maxRequests?: number;
  windowSeconds?: number;
}

interface GetUserOptions {
  rateLimit?: AuthRateLimitOptions;
}

export async function getUserOrError(
  request?: NextRequest,
  options?: GetUserOptions
) {
  const supabase = await createClient();
  const context = request ? getRequestSecurityContext(request) : null;
  const {
    data: { user },
    error
  } = await supabase.auth.getUser();

  if (error || !user) {
    if (context) {
      try {
        const ipKey = context.ipAddress ?? "unknown-ip";
        const unauthorizedLimit = await enforceRateLimit({
          identifier: `unauthorized:${context.path}:${ipKey}`,
          maxRequests: 30,
          windowSeconds: 60
        });

        if (!unauthorizedLimit.allowed) {
          await logSecurityEvent({
            eventType: "api_unauthorized_rate_limited",
            severity: "warning",
            message: "Unauthorized API attempts exceeded rate limit.",
            metadata: {
              resetAt: unauthorizedLimit.resetAt,
              count: unauthorizedLimit.count
            },
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
            path: context.path,
            method: context.method
          });

          return {
            user: null,
            supabase,
            response: NextResponse.json(
              { error: "Too many unauthorized requests. Please try again shortly." },
              { status: 429 }
            )
          };
        }

        await logSecurityEvent({
          eventType: "api_unauthorized_access",
          severity: "warning",
          message: "Unauthorized API access attempt.",
          metadata: {},
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          path: context.path,
          method: context.method
        });
      } catch {
        // Keep auth flow alive even if security logging/rate-limit storage fails.
      }
    }

    return {
      user: null,
      supabase,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    };
  }

  if (context) {
    try {
      const key = options?.rateLimit?.key ?? context.path;
      const maxRequests = options?.rateLimit?.maxRequests ?? 120;
      const windowSeconds = options?.rateLimit?.windowSeconds ?? 60;
      const limit = await enforceRateLimit({
        identifier: `user:${user.id}:${key}`,
        maxRequests,
        windowSeconds
      });

      if (!limit.allowed) {
        await logSecurityEvent({
          userId: user.id,
          eventType: "api_rate_limit_exceeded",
          severity: "warning",
          message: "Authenticated API rate limit exceeded.",
          metadata: {
            key,
            resetAt: limit.resetAt,
            count: limit.count,
            maxRequests,
            windowSeconds
          },
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          path: context.path,
          method: context.method
        });

        return {
          user: null,
          supabase,
          response: NextResponse.json(
            {
              error:
                "Too many requests. Please wait a minute and try again."
            },
            { status: 429 }
          )
        };
      }
    } catch {
      // If rate-limit storage fails, continue request rather than blocking valid users.
    }
  }

  return { user, supabase, response: null };
}
